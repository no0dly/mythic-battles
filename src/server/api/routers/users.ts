import { z } from "zod";
import { router, protectedProcedure, publicProcedure } from "@/server/api/trpc";
import { TRPCError } from "@trpc/server";
import type { Friendship, UserProfile, Statistics, Json, UserSubset } from "@/types/database.types";
import { zCardOrigin, zExcludedCardIds, zUuid } from "../schemas";
import type { PlayerBanList } from "@/utils/collections";
import { getFriendIdFromFriendship } from "@/utils/friendships";
import {
  compareStatisticsByRank,
  updateStatsAfterGame,
  SEARCH_DEFAULTS,
} from "@/utils/users";
import { FRIENDSHIP_STATUS, GAME_MODE_PLAYER_COUNT, SOLO_PRACTICE_PLAYER_ID } from "@/types/constants";

const MAX_DRAFT_PLAYERS = Math.max(...Object.values(GAME_MODE_PLAYER_COUNT));

// Type for user subset returned by getUsersByIds


export const usersRouter = router({
  // Get current user profile
  getCurrentUser: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id;

    const { data, error } = await ctx.supabase
      .from("users")
      .select("*")
      .eq("id", userId)
      .single();

    if (error || !data) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "User profile not found",
      });
    }

    return data as UserProfile;
  }),

  // Get user by ID (public, for viewing profiles)
  getUserById: publicProcedure
    .input(
      z.object({
        userId: zUuid,
      })
    )
    .query(async ({ ctx, input }) => {
      const { data, error } = await ctx.supabase
        .from("users")
        .select("id, email, display_name, avatar_url, statistics, created_at")
        .eq("id", input.userId)
        .single();

      if (error || !data) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "User not found",
        });
      }

      return data;
    }),

  // Get multiple users by IDs
  getUsersByIds: publicProcedure
    .input(
      z.object({
        userIds: z.array(zUuid).min(1),
      })
    )
    .query(async ({ ctx, input }) => {
      const { data, error } = await ctx.supabase
        .from("users")
        .select("id, email, display_name, avatar_url")
        .in("id", input.userIds);

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to fetch users",
        });
      }

      return (data ?? []) as UserSubset[];
    }),

  // Search users by display name (public profile fields only)
  searchUsers: publicProcedure
    .input(
      z.object({
        query: z.string().min(SEARCH_DEFAULTS.MIN_QUERY_LENGTH),
        limit: z.number().min(1).max(50).default(10),
      })
    )
    .query(async ({ ctx, input }) => {
      let query = ctx.supabase
        .from("users")
        .select("id, display_name, avatar_url")
        .ilike("display_name", `%${input.query}%`)
        .neq("id", SOLO_PRACTICE_PLAYER_ID);

      if (ctx.session?.user.id) {
        query = query.neq("id", ctx.session.user.id);
      }

      const { data, error } = await query.limit(input.limit);

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to search users",
        });
      }

      type PublicUserSearchResult = Pick<
        UserProfile,
        "id" | "display_name" | "avatar_url"
      >;
      return (data ?? []) as PublicUserSearchResult[];
    }),

  // Update current user profile
  updateProfile: protectedProcedure
    .input(
      z.object({
        display_name: z.string().min(1).max(50).optional(),
        avatar_url: z.string().url().optional().or(z.literal("")),
        owned_origins: z.array(zCardOrigin).min(1).optional(),
        excluded_card_ids: zExcludedCardIds.optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;

      const updateData: Partial<UserProfile> = {};
      if (input.excluded_card_ids !== undefined) {
        updateData.excluded_card_ids = input.excluded_card_ids;
      }
      if (input.display_name !== undefined) {
        updateData.display_name = input.display_name;
      }
      if (input.avatar_url !== undefined) {
        updateData.avatar_url = input.avatar_url;
      }
      if (input.owned_origins !== undefined) {
        updateData.owned_origins = [...new Set(input.owned_origins)];
      }

      const { data, error } = await ctx.supabase
        .from("users")
        // @ts-expect-error - Supabase SSR client typing issue with Database generic
        .update(updateData)
        .eq("id", userId)
        .select()
        .single();

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update profile",
        });
      }

      return data as UserProfile;
    }),

  // Saved ban lists of draft participants, in the requested order. Only the caller's own list
  // and those of accepted friends can be read.
  getBanLists: protectedProcedure
    .input(
      z.object({
        user_ids: z.array(zUuid).min(1).max(MAX_DRAFT_PLAYERS),
      })
    )
    .query(async ({ ctx, input }): Promise<PlayerBanList[]> => {
      const userId = ctx.session.user.id;
      const requested = [...new Set(input.user_ids)];
      const others = requested.filter((id) => id !== userId);

      if (others.length > 0) {
        const { data: friendships, error: friendshipsError } = await ctx.supabase
          .from("friendships")
          .select("*")
          .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
          .eq("status", FRIENDSHIP_STATUS.ACCEPTED);

        if (friendshipsError) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to fetch friends",
          });
        }

        const friendIds = new Set(
          ((friendships ?? []) as Friendship[]).map((friendship) =>
            getFriendIdFromFriendship(friendship, userId)
          )
        );
        if (others.some((id) => !friendIds.has(id))) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You can only read the ban lists of your friends",
          });
        }
      }

      const { data, error } = await ctx.supabase
        .from("users")
        .select("id, display_name, excluded_card_ids")
        .in("id", requested);

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to fetch ban lists",
        });
      }

      const rows = (data ?? []) as Pick<UserProfile, "id" | "display_name" | "excluded_card_ids">[];
      const byId = new Map(rows.map((row) => [row.id, row]));
      return requested.flatMap((id) => {
        const row = byId.get(id);
        return row
          ? [{ user_id: row.id, display_name: row.display_name, excluded_card_ids: row.excluded_card_ids ?? [] }]
          : [];
      });
    }),

  // Update user statistics
  updateStatistics: protectedProcedure
    .input(
      z.object({
        wins: z.number().int().nonnegative().optional(),
        losses: z.number().int().nonnegative().optional(),
        total_games: z.number().int().nonnegative().optional(),
        longest_win_streak: z.number().int().nonnegative().optional(),
        longest_loss_streak: z.number().int().nonnegative().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;

      // Get current statistics
      const { data: currentData, error: fetchError } = await ctx.supabase
        .from("users")
        .select("statistics")
        .eq("id", userId)
        .single();

      if (fetchError || !currentData) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "User not found",
        });
      }

      // @ts-expect-error - Supabase SSR client typing issue with Database generic
      const currentStats = currentData.statistics as Statistics;
      const updatedStats: Statistics = {
        ...currentStats,
        ...input,
      };

      const { data, error } = await ctx.supabase
        .from("users")
        // @ts-expect-error - Supabase SSR client typing issue with Database generic
        .update({ statistics: updatedStats as Json })
        .eq("id", userId)
        .select()
        .single();

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update statistics",
        });
      }

      return data as UserProfile;
    }),

  // Increment win
  incrementWin: protectedProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.session.user.id;

    const { data: currentData, error: fetchError } = await ctx.supabase
      .from("users")
      .select("statistics")
      .eq("id", userId)
      .single();

    if (fetchError || !currentData) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "User not found",
      });
    }

    // @ts-expect-error - Supabase SSR client typing issue with Database generic
    const stats = currentData.statistics as Statistics;
    const updatedStats = updateStatsAfterGame(stats, true);

    const { data, error } = await ctx.supabase
      .from("users")
      // @ts-expect-error - Supabase SSR client typing issue with Database generic
      .update({ statistics: updatedStats as Json })
      .eq("id", userId)
      .select()
      .single();

    if (error) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to increment win",
      });
    }

    return data as UserProfile;
  }),

  // Increment loss
  incrementLoss: protectedProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.session.user.id;

    const { data: currentData, error: fetchError } = await ctx.supabase
      .from("users")
      .select("statistics")
      .eq("id", userId)
      .single();

    if (fetchError || !currentData) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "User not found",
      });
    }

    // @ts-expect-error - Supabase SSR client typing issue with Database generic
    const stats = currentData.statistics as Statistics;
    const updatedStats = updateStatsAfterGame(stats, false);

    const { data, error } = await ctx.supabase
      .from("users")
      // @ts-expect-error - Supabase SSR client typing issue with Database generic
      .update({ statistics: updatedStats as Json })
      .eq("id", userId)
      .select()
      .single();

    if (error) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to increment loss",
      });
    }

    return data as UserProfile;
  }),

  // Get leaderboard (top users by win rate)
  getLeaderboard: publicProcedure
    .input(
      z.object({
        limit: z.number().min(1).max(100).default(10),
        minGames: z.number().min(0).default(5),
      })
    )
    .query(async ({ ctx, input }) => {
      const { data, error } = await ctx.supabase
        .from("users")
        .select("id, display_name, avatar_url, statistics")
        .neq("id", SOLO_PRACTICE_PLAYER_ID);

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to fetch leaderboard",
        });
      }

      type LeaderboardUser = Pick<
        UserProfile,
        "id" | "display_name" | "avatar_url" | "statistics"
      >;

      const users = ((data ?? []) as LeaderboardUser[]).filter((user) => {
        const totalGames = user.statistics?.total_games ?? 0;
        return totalGames >= input.minGames;
      });

      return users
        .sort((a, b) => compareStatisticsByRank(a.statistics, b.statistics))
        .slice(0, input.limit);
    }),
});

