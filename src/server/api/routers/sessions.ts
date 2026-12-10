import { z } from "zod";
import { router, publicProcedure, protectedProcedure } from "../trpc";
import { TRPCError } from "@trpc/server";
import type { Session, Game, Draft, CardOrigin } from "@/types/database.types";
import { zUuid } from "../schemas";
import {
  SESSION_STATUS,
  GAME_STATUS,
  DEFAULT_DRAFT_SETTINGS,
  CARD_ORIGIN,
  ALL_VALUE,
  SOLO_PRACTICE_PLAYER_ID,
  GAME_MODE,
  BAN_MODE,
} from "@/types/constants";
import {
  fetchPlayersMap,
  enrichSessionWithPlayers,
  collectSessionPlayerIds,
} from "./sessions/helpers";
import { resolveSessionPlayers, initialPlayerScores } from "./sessions/players";
import { participantFilter, withLegacyColumnFallback } from "../participants";
import { zBanMode, zExcludedCardIds, zGameMode } from "../schemas";
import { isMultiplayerMode } from "@/utils/drafts/turnOrder";
import type { SessionWithPlayers } from "./sessions/types";
import type { AppRouter } from "../root";


export const sessionsRouter = router({
  // Get all sessions with player names
  list: publicProcedure.query(async ({ ctx }) => {
    const { data: sessions, error } = await ctx.supabase
      .from("sessions")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to fetch sessions",
      });
    }

    if (!sessions || sessions.length === 0) {
      return [];
    }

    const sessionsList = sessions as Session[];

    // Fetch player information
    const { nameMap, emailMap, avatarMap } = await fetchPlayersMap(
      ctx.supabase,
      collectSessionPlayerIds(sessionsList)
    );

    // Combine sessions with player information
    const sessionsWithPlayers: SessionWithPlayers[] = sessionsList.map((session) =>
      enrichSessionWithPlayers(session, nameMap, emailMap, avatarMap)
    );

    return sessionsWithPlayers;
  }),

  // Get session by ID with player names
  getById: publicProcedure
    .input(
      z.object({
        id: zUuid,
      })
    )
    .query(async ({ ctx, input }) => {
      const { data: session, error } = await ctx.supabase
        .from("sessions")
        .select("*")
        .eq("id", input.id)
        .single();

      if (error || !session) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Session not found",
        });
      }

      // Type assertion needed because Supabase's type inference doesn't work well with Database generic
      const sessionData = session as Session;

      // Fetch player information
      const { nameMap, emailMap, avatarMap } = await fetchPlayersMap(
        ctx.supabase,
        collectSessionPlayerIds([sessionData])
      );

      // Enrich session with player information
      const sessionWithPlayers = enrichSessionWithPlayers(
        sessionData,
        nameMap,
        emailMap,
        avatarMap
      );

      return sessionWithPlayers;
    }),

  // Get sessions by list of IDs with player names
  getUserSessions: protectedProcedure
    .query(async ({ ctx }) => {
      const { data: sessions, error } = await withLegacyColumnFallback((legacy) =>
        ctx.supabase
          .from("sessions")
          .select("*")
          .or(participantFilter(ctx.session.user.id, legacy))
      );

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to fetch sessions",
        });
      }

      if (!sessions || sessions.length === 0) {
        return [];
      }

      const sessionsList = sessions as Session[];

      // Fetch player information
      const { nameMap, emailMap, avatarMap } = await fetchPlayersMap(
        ctx.supabase,
        collectSessionPlayerIds(sessionsList)
      );

      const practiceSessionIds = sessionsList
        .filter((s) => s.player2_id === SOLO_PRACTICE_PLAYER_ID)
        .map((s) => s.id);

      const finishedGamesCountBySession = new Map<string, number>();

      if (practiceSessionIds.length > 0) {
        const { data: finishedGames, error: finishedGamesError } = await ctx.supabase
          .from("games")
          .select("session_id")
          .in("session_id", practiceSessionIds)
          .eq("status", GAME_STATUS.FINISHED);

        if (finishedGamesError) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to fetch finished games for practice sessions",
          });
        }

        for (const row of (finishedGames ?? []) as { session_id: string }[]) {
          finishedGamesCountBySession.set(
            row.session_id,
            (finishedGamesCountBySession.get(row.session_id) ?? 0) + 1
          );
        }
      }

      const sessionsWithPlayers: SessionWithPlayers[] = sessionsList.map((session) => {
        const enriched = enrichSessionWithPlayers(session, nameMap, emailMap, avatarMap);
        if (session.player2_id === SOLO_PRACTICE_PLAYER_ID) {
          return {
            ...enriched,
            finished_games_count: finishedGamesCountBySession.get(session.id) ?? 0,
          };
        }
        return enriched;
      });

      return sessionsWithPlayers;
    }),

  // Create a new session with game and draft
  createWithDraft: protectedProcedure
    .input(
      z.object({
        mode: zGameMode.default(GAME_MODE.ONE_VS_ONE),
        /** 1v1 opponent; multiplayer modes use opponentIds */
        opponentId: zUuid.optional(),
        opponentIds: z.array(zUuid).optional(),
        /** 2v2 only: which of the opponentIds plays on the creator's team */
        teammateId: zUuid.optional(),
        user_allowed_points: z.number().min(1).default(DEFAULT_DRAFT_SETTINGS.user_allowed_points),
        draft_size: z.number().min(1).default(DEFAULT_DRAFT_SETTINGS.draft_size),
        gods_amount: z.number().min(2).default(DEFAULT_DRAFT_SETTINGS.gods_amount),
        titans_amount: z.number().min(0).default(DEFAULT_DRAFT_SETTINGS.titans_amount),
        troop_attachment_amount: z.number().min(0).default(DEFAULT_DRAFT_SETTINGS.troop_attachment_amount),
        origins: z
          .array(z.union([z.enum(Object.values(CARD_ORIGIN) as [CardOrigin, ...CardOrigin[]]), z.literal(ALL_VALUE)]))
          .default(DEFAULT_DRAFT_SETTINGS.origins),
        maps: z
          .array(z.union([z.string(), z.literal(ALL_VALUE)]))
          .default(DEFAULT_DRAFT_SETTINGS.maps),
        excluded_card_ids: zExcludedCardIds.default([]),
        ban_mode: zBanMode.default(BAN_MODE.NONE),
        rulebook_draft_sequence: z.boolean().default(false),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const {
        mode,
        user_allowed_points,
        draft_size,
        gods_amount,
        titans_amount,
        troop_attachment_amount,
        origins,
        maps,
        excluded_card_ids,
        ban_mode,
        rulebook_draft_sequence,
      } = input;
      const isMultiplayer = isMultiplayerMode(mode);
      const requestedOpponents = input.opponentIds ?? (input.opponentId ? [input.opponentId] : []);

      const players = resolveSessionPlayers({
        mode,
        creatorId: userId,
        opponentIds: requestedOpponents,
        teammateId: input.teammateId,
      });
      const { isPractice } = players;
      const opponentIds = players.playerIds.slice(1);

      // Track created records for rollback
      let createdSession: Session | null = null;
      let createdGame: Game | null = null;

      try {
        // Verify opponents exist
        const { data: opponents, error: opponentError } = await ctx.supabase
          .from("users")
          .select("id")
          .in("id", opponentIds);

        if (opponentError || (opponents ?? []).length !== opponentIds.length) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Opponent not found",
            cause: opponentError,
          });
        }

        // Create session
        const { data: session, error: sessionError } = await ctx.supabase
          .from("sessions")
          .insert({
            player1_id: players.player1Id,
            player2_id: players.player2Id,
            player1_session_score: 0,
            player2_session_score: 0,
            status: isPractice ? SESSION_STATUS.DRAFT : SESSION_STATUS.INVITE_TO_DRAFT,
            error_message: null,
            game_list: null,
            ...(isMultiplayer && {
              mode,
              player_ids: players.playerIds,
              player_teams: players.teams,
              player_scores: initialPlayerScores(players.playerIds),
            }),
          } as never)
          .select()
          .single();

        if (sessionError || !session) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to create session",
            cause: sessionError,
          });
        }

        createdSession = session as Session;

        // Create game
        const { data: game, error: gameError } = await ctx.supabase
          .from("games")
          .insert({
            session_id: createdSession.id,
            game_number: 1,
            status: isPractice ? GAME_STATUS.DRAFT : GAME_STATUS.INVITE_TO_DRAFT,
            created_by: userId,
            winner_id: null,
            draft_id: null,
            finished_at: null,
            draft_settings: {
              user_allowed_points,
              draft_size,
              gods_amount,
              titans_amount,
              troop_attachment_amount,
              origins,
              maps,
              excluded_card_ids,
              ban_mode,
              rulebook_draft_sequence:
                mode === GAME_MODE.ONE_VS_ONE && rulebook_draft_sequence,
            },
          } as never)
          .select()
          .single();

        if (gameError || !game) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to create game",
            cause: gameError,
          });
        }

        createdGame = game as Game;

        // Generate draft pool and create draft record in one call
        // Use dynamic import to avoid circular dependency
        const { appRouter } = await import("../root");
        const caller = appRouter.createCaller(ctx) as ReturnType<AppRouter["createCaller"]>;

        const draft: Draft = await caller.drafts.generateAndCreateDraft({
          game_id: createdGame.id,
          draft_size,
          gods_amount,
          titans_amount,
          troop_attachment_amount,
          origins,
          maps,
          excluded_card_ids,
          player1_id: players.player1Id,
          player2_id: players.player2Id,
          mode,
          player_ids: players.playerIds,
          player_teams: players.teams,
        });

        // Update session with game_list
        const { error: updateSessionError } = await ctx.supabase
          .from("sessions")
          .update({ game_list: [createdGame.id] } as never)
          .eq("id", createdSession.id);

        if (updateSessionError) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to update session with game_list",
            cause: updateSessionError,
          });
        }

        return {
          session: createdSession,
          game: createdGame,
          draft: { id: draft.id },
        };
      } catch (error) {
        if (createdGame) {
          // console.log("deleting game:", createdGame.id);
          // await ctx.supabase.from("games").delete().eq("id", createdGame.id);
          // TODO: figure out how to delete the game right now its not removing it
        }
        if (createdSession) {
          // console.log("deleting session:", createdSession.id);
          // await ctx.supabase.from("sessions").delete().eq("id", createdSession.id);
          // TODO: figure out how to delete the session right now its not removing it
        }

        throw error;
      }
    }),

  // Finish a session (set status to finished)
  finishSession: protectedProcedure
    .input(
      z.object({
        sessionId: zUuid,
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { data: session, error: sessionError } = await ctx.supabase
        .from("sessions")
        .update({
          status: SESSION_STATUS.FINISHED,
          finished_at: new Date().toISOString(),
        } as never)
        .eq("id", input.sessionId)
        .select("id")
        .single();

      if (sessionError || !session) {
        throw new TRPCError({
          code:
            sessionError?.code === "PGRST116"
              ? "NOT_FOUND"
              : "INTERNAL_SERVER_ERROR",
          message: "Failed to finish session",
          cause: sessionError,
        });
      }

      return { success: true };
    }),
});

