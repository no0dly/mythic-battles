import { z } from "zod";
import { router, publicProcedure, protectedProcedure } from "../trpc";
import { TRPCError } from "@trpc/server";
import type { Draft, Card, GameMap, DraftHistory, DraftPick, DraftSettings, CardOrigin, DraftResetRequest, DraftReadyCheck, GameInvitation } from "@/types/database.types";
import { zExcludedCardIds, zUuid } from "../schemas";
import {
  DRAFT_STATUS,
  DEFAULT_DRAFT_SETTINGS,
  GAME_STATUS,
  SESSION_STATUS,
  CARD_TYPES,
  CARD_ORIGIN,
  ALL_VALUE,
  DRAFT_RESET_REQUEST_STATUS,
  DRAFT_READY_CHECK_STATUS,
  DRAFT_POOL_ERROR,
  DRAFT_PICK_ERROR,
} from "@/types/constants";
import {
  generateDraftPool,
  selectRandomMap,
  selectRandomMapSide,
} from "./drafts/index";
import type { AppRouter } from "../root";
import { DraftPoolConfig } from "@/types/draft-settings.types";
import { computeNextTurn } from "@/utils/drafts/helpers";
import { canPickRulebookOpeningCard } from "@/utils/drafts/rulebookDraftSequence";
import {
  getDraftMode,
  getModePlayerCount,
  isDraftParticipant,
  isMultiplayerMode,
} from "@/utils/drafts/turnOrder";
import { SOLO_PRACTICE_PLAYER_ID, GAME_MODE } from "@/types/constants";
import { zGameMode, zPlayerTeams } from "../schemas";
import { participantFilter, withLegacyColumnFallback } from "../participants";
import { createDraftSeating, multiplayerSeatingColumns } from "./drafts/seating";

const RULEBOOK_PICK_REASON_TO_ERROR = {
  rulebookMustPickDivinity: DRAFT_PICK_ERROR.RULEBOOK_MUST_PICK_DIVINITY,
  rulebookMustPickNonDivinity: DRAFT_PICK_ERROR.RULEBOOK_MUST_PICK_NON_DIVINITY,
  rulebookMustLeaveNonDivinityPick:
    DRAFT_PICK_ERROR.RULEBOOK_MUST_LEAVE_NON_DIVINITY_PICK,
  rulebookArtOfWarLocked: DRAFT_PICK_ERROR.RULEBOOK_ART_OF_WAR_LOCKED,
} as const;

export const draftsRouter = router({
  // Generate draft pool (returns pool without creating draft record)
  generatePool: protectedProcedure
    .input(
      z.object({
        draft_size: z
          .number()
          .int()
          .positive()
          .default(DEFAULT_DRAFT_SETTINGS.draft_size),
        gods_amount: z
          .number()
          .int()
          .nonnegative()
          .default(DEFAULT_DRAFT_SETTINGS.gods_amount),
        titans_amount: z
          .number()
          .int()
          .nonnegative()
          .default(DEFAULT_DRAFT_SETTINGS.titans_amount),
        troop_attachment_amount: z
          .number()
          .int()
          .nonnegative()
          .default(DEFAULT_DRAFT_SETTINGS.troop_attachment_amount),
        origins: z
          .array(z.union([z.enum(Object.values(CARD_ORIGIN) as [CardOrigin, ...CardOrigin[]]), z.literal(ALL_VALUE)]))
          .default(DEFAULT_DRAFT_SETTINGS.origins),
        excluded_card_ids: zExcludedCardIds.default([]),
        player1_id: zUuid.optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      // Fetch all cards from Supabase
      const { data: cards, error: cardsError } = await ctx.supabase
        .from("cards")
        .select("*");

      if (cardsError) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to fetch cards from database",
          cause: cardsError,
        });
      }

      if (!cards || cards.length === 0) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "No cards found in database",
        });
      }

      const config: DraftPoolConfig = {
        draft_size: input.draft_size,
        gods_amount: input.gods_amount,
        titans_amount: input.titans_amount,
        troop_attachment_amount: input.troop_attachment_amount,
        origins: input.origins,
        maps: DEFAULT_DRAFT_SETTINGS.maps,
        excluded_card_ids: input.excluded_card_ids,
      };

      // Generate draft pool
      let poolResult;
      try {
        poolResult = generateDraftPool(cards as Card[], config);
        if (!poolResult || !poolResult.cardIds || poolResult.cardIds.length === 0) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to generate draft pool",
          });
        }
      } catch (error: unknown) {
        const errorMessage =
          error instanceof Error ? error.message : "Failed to generate draft pool";

        // Check if it's a user input error (bad request) vs system error
        const isBadRequest = errorMessage.includes(DRAFT_POOL_ERROR.NOT_ENOUGH_UNITS) ||
          errorMessage.includes("exceeded maximum iterations");

        throw new TRPCError({
          code: isBadRequest ? "BAD_REQUEST" : "INTERNAL_SERVER_ERROR",
          message: errorMessage,
          cause: error,
        });
      }

      return poolResult;
    }),

  // Create draft record in database
  createDraft: protectedProcedure
    .input(
      z.object({
        game_id: zUuid,
        draft_pool: z.array(z.string()),
        player1_id: zUuid,
        player2_id: zUuid,
        mode: zGameMode.default(GAME_MODE.ONE_VS_ONE),
        player_ids: z.array(zUuid).optional(),
        player_teams: zPlayerTeams.nullish(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Verify game exists
      const { data: game, error: gameError } = await ctx.supabase
        .from("games")
        .select("id")
        .eq("id", input.game_id)
        .single();

      if (gameError || !game) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Game not found",
        });
      }

      // Get current user ID for player1 if not provided
      const userId = ctx.session.user.id;
      const player1Id = input.player1_id || userId;
      const player2Id = input.player2_id || player1Id;

      const isMultiplayer = isMultiplayerMode(input.mode);
      const playerIds = isMultiplayer && input.player_ids
        ? input.player_ids
        : [player1Id, player2Id];

      if (isMultiplayer && playerIds.length !== getModePlayerCount(input.mode)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Player count does not match the game mode",
        });
      }

      const seating = createDraftSeating(playerIds, input.mode, input.player_teams);

      // Create draft record with generated pool
      const draftInsert = {
        game_id: input.game_id,
        player1_id: player1Id,
        player2_id: player2Id,
        initial_roll: seating.initial_roll,
        draft_status: DRAFT_STATUS.DRAFT,
        draft_pool: input.draft_pool,
        draft_history: [],
        current_turn_user_id: seating.current_turn_user_id,
        ...(isMultiplayer && {
          mode: input.mode,
          player_ids: playerIds,
          player_teams: input.player_teams ?? null,
          ...multiplayerSeatingColumns(seating),
        }),
      };

      const { data: draft, error: draftError } = await ctx.supabase
        .from("drafts")
        .insert(draftInsert as never)
        .select()
        .single();

      if (draftError || !draft) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create draft record",
          cause: draftError,
        });
      }

      const createdDraft = draft as Draft;

      // Update game with draft_id
      const { error: updateGameError } = await ctx.supabase
        .from("games")
        .update({ draft_id: createdDraft.id } as never)
        .eq("id", input.game_id);

      if (updateGameError) {
        // Rollback: delete the draft if game update fails
        await ctx.supabase.from("drafts").delete().eq("id", createdDraft.id);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update game with draft_id",
          cause: updateGameError,
        });
      }

      return createdDraft;
    }),

  // Generate pool and create draft in one call
  generateAndCreateDraft: protectedProcedure
    .input(
      z.object({
        game_id: zUuid,
        draft_size: z
          .number()
          .int()
          .positive()
          .default(DEFAULT_DRAFT_SETTINGS.draft_size),
        gods_amount: z
          .number()
          .int()
          .nonnegative()
          .default(DEFAULT_DRAFT_SETTINGS.gods_amount),
        titans_amount: z
          .number()
          .int()
          .nonnegative()
          .default(DEFAULT_DRAFT_SETTINGS.titans_amount),
        troop_attachment_amount: z
          .number()
          .int()
          .nonnegative()
          .default(DEFAULT_DRAFT_SETTINGS.troop_attachment_amount),
        origins: z
          .array(z.union([z.enum(Object.values(CARD_ORIGIN) as [CardOrigin, ...CardOrigin[]]), z.literal(ALL_VALUE)]))
          .default(DEFAULT_DRAFT_SETTINGS.origins),
        maps: z
          .array(z.union([z.string(), z.literal(ALL_VALUE)]))
          .default(DEFAULT_DRAFT_SETTINGS.maps),
        excluded_card_ids: zExcludedCardIds.default([]),
        player1_id: zUuid.optional(),
        player2_id: zUuid.optional(),
        mode: zGameMode.default(GAME_MODE.ONE_VS_ONE),
        player_ids: z.array(zUuid).optional(),
        player_teams: zPlayerTeams.nullish(),
      })
    )
    .mutation(async ({ ctx, input }): Promise<Draft> => {
      // Use dynamic import to avoid circular dependency
      const { appRouter } = await import("../root");
      const caller = appRouter.createCaller(ctx) as ReturnType<AppRouter["createCaller"]>;

      // Step 1: Generate draft pool
      const poolResult = await caller.drafts.generatePool({
        draft_size: input.draft_size,
        gods_amount: input.gods_amount,
        titans_amount: input.titans_amount,
        troop_attachment_amount: input.troop_attachment_amount,
        origins: input.origins,
        excluded_card_ids: input.excluded_card_ids,
      });

      // Step 2: Create draft record with the generated pool
      // Include art_of_war cards in the draft pool (they can be picked multiple times)
      const userId = ctx.session.user.id;
      const player1Id = input.player1_id || userId;
      const player2Id = input.player2_id || player1Id;

      // Fetch all art_of_war cards to include in draft pool
      const { data: artOfWarCards } = await ctx.supabase
        .from("cards")
        .select("id")
        .eq("unit_type", CARD_TYPES.ART_OF_WAR);

      const artOfWarCardIds = ((artOfWarCards || []) as Array<{ id: string }>).map((card) => card.id);

      const allCardIds = [
        ...poolResult.cardIds,
        ...artOfWarCardIds,
      ];

      const draft: Draft = await caller.drafts.createDraft({
        game_id: input.game_id,
        draft_pool: allCardIds,
        player1_id: player1Id,
        player2_id: player2Id,
        mode: input.mode,
        player_ids: input.player_ids,
        player_teams: input.player_teams,
      });

      // Step 3: Select a random map and attach it to the game
      const { data: allMaps } = await ctx.supabase.from("maps").select("*");

      const selectedMap = selectRandomMap((allMaps ?? []) as GameMap[], {
        origins: input.origins,
        maps: input.maps,
      });

      if (selectedMap) {
        const mapSide = selectRandomMapSide();
        await Promise.all([
          ctx.supabase
            .from("games")
            .update({ map_id: selectedMap.id } as never)
            .eq("id", input.game_id),
          ctx.supabase
            .from("drafts")
            .update({ map_id: selectedMap.id, map_side: mapSide } as never)
            .eq("id", draft.id),
        ]);
      }

      return draft;
    }),

  // Get draft by ID
  getById: publicProcedure
    .input(
      z.object({
        id: zUuid,
      })
    )
    .query(async ({ ctx, input }) => {
      const { data: draft, error } = await ctx.supabase
        .from("drafts")
        .select("*")
        .eq("id", input.id)
        .single();

      if (error || !draft) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Draft not found",
        });
      }

      const draftData = draft as Draft;

      // Получить игру
      const { data: game } = await ctx.supabase
        .from("games")
        .select("*")
        .eq("id", draftData.game_id)
        .single();

      // Получить последнее приглашение (по updated_at, чтобы видеть актуальный статус)
      // Сначала пытаемся найти pending приглашение, если нет - берем последнее по updated_at
      const { data: pendingInvitation } = await ctx.supabase
        .from("game_invitations")
        .select("*")
        .eq("game_id", draftData.game_id)
        .eq("status", "pending")
        .maybeSingle();

      let invitation = pendingInvitation;

      // Если pending приглашения нет, получаем последнее обновленное
      if (!invitation) {
        const { data: latestInvitation } = await ctx.supabase
          .from("game_invitations")
          .select("*")
          .eq("game_id", draftData.game_id)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        invitation = latestInvitation;
      }

      let invitations: GameInvitation[] | undefined;
      if (isMultiplayerMode(getDraftMode(draftData))) {
        const { data: allInvitations } = await ctx.supabase
          .from("game_invitations")
          .select("*")
          .eq("game_id", draftData.game_id)
          .order("updated_at", { ascending: false });

        const latestByInvitee = new Map<string, GameInvitation>();
        for (const inv of (allInvitations ?? []) as GameInvitation[]) {
          if (!latestByInvitee.has(inv.invitee_id)) {
            latestByInvitee.set(inv.invitee_id, inv);
          }
        }
        invitations = [...latestByInvitee.values()];
      }

      // Fetch pending reset request
      const { data: resetRequest } = await ctx.supabase
        .from("draft_reset_requests")
        .select("*")
        .eq("draft_id", draftData.id)
        .eq("status", DRAFT_RESET_REQUEST_STATUS.PENDING)
        .maybeSingle();

      // Fetch pending ready check
      const { data: readyCheck } = await ctx.supabase
        .from("draft_ready_checks")
        .select("*")
        .eq("draft_id", draftData.id)
        .eq("status", DRAFT_READY_CHECK_STATUS.PENDING)
        .maybeSingle();

      return {
        ...draftData,
        game: game || undefined,
        invitation: invitation || undefined,
        invitations,
        resetRequest: (resetRequest as unknown as DraftResetRequest) || undefined,
        readyCheck: (readyCheck as unknown as DraftReadyCheck) || undefined,
      } as Draft & {
        game?: import("@/types/database.types").Game;
        invitation?: GameInvitation;
        invitations?: GameInvitation[];
        resetRequest?: DraftResetRequest;
        readyCheck?: DraftReadyCheck;
      };
    }),

  // Get drafts by array of IDs
  getByIds: publicProcedure
    .input(
      z.object({
        ids: z.array(zUuid).min(1),
      })
    )
    .query(async ({ ctx, input }) => {
      const { data: drafts, error } = await ctx.supabase
        .from("drafts")
        .select("*")
        .in("id", input.ids);

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to fetch drafts",
        });
      }

      return (drafts ?? []) as Draft[];
    }),

  // Update draft
  update: protectedProcedure
    .input(
      z.object({
        id: zUuid,
        draft_total_cost: z.number().optional(),
        initial_roll: z.any().optional(),
        first_turn_user_id: zUuid.optional(),
        draft_status: z.enum(Object.values(DRAFT_STATUS)).optional(),
        draft_history: z.any().optional(),
        current_turn_user_id: zUuid.optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...updateData } = input;

      // Verify user has permission to update this draft
      const { data: draft, error: fetchError } = await ctx.supabase
        .from("drafts")
        .select("*")
        .eq("id", id)
        .single();

      if (fetchError || !draft) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Draft not found",
        });
      }

      const draftData = draft as Pick<Draft, "player1_id" | "player2_id" | "player_ids">;
      const userId = ctx.session.user.id;
      if (!isDraftParticipant(draftData, userId)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You don't have permission to update this draft",
        });
      }

      const { data: updatedDraft, error: updateError } = await ctx.supabase
        .from("drafts")
        .update(updateData as never)
        .eq("id", id)
        .select()
        .single();

      if (updateError || !updatedDraft) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update draft",
        });
      }

      return updatedDraft as Draft;
    }),

  // Pick a card in the draft
  pickCard: protectedProcedure
    .input(
      z.object({
        draft_id: zUuid,
        card_id: zUuid,
        bringsWith: z.object({
          card_id: zUuid,
          cost: z.number().int().nonnegative(),
        }).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;

      // Verify draft exists and user is a participant
      const { data: draft, error: draftError } = await ctx.supabase
        .from("drafts")
        .select("*")
        .eq("id", input.draft_id)
        .single();

      if (draftError) {
        // Log the error for debugging
        console.error("Draft fetch error:", {
          error: draftError,
          draft_id: input.draft_id,
          user_id: userId,
          error_code: draftError.code,
          error_message: draftError.message,
        });

        // Check if it's an RLS/permission error
        if (draftError.code === "PGRST116" || draftError.message?.includes("permission") || draftError.message?.includes("policy")) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have permission to access this draft. This may be due to missing RLS policies.",
            cause: draftError,
          });
        }

        throw new TRPCError({
          code: "NOT_FOUND",
          message: `Draft not found: ${draftError.message}`,
          cause: draftError,
        });
      }

      if (!draft) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Draft not found",
        });
      }

      const draftData = draft as Pick<
        Draft,
        | "player1_id"
        | "player2_id"
        | "current_turn_user_id"
        | "draft_pool"
        | "game_id"
        | "mode"
        | "player_ids"
        | "turn_order"
        | "turn_index"
      > & { draft_history: unknown };

      // Verify user is a participant
      if (!isDraftParticipant(draftData, userId)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You are not a participant in this draft",
        });
      }

      // Verify card is in draft pool
      if (!draftData.draft_pool.includes(input.card_id)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Card is not available in the draft pool",
        });
      }

      // Get card to check cost, type, and companion relationship
      const { data: card, error: cardError } = await ctx.supabase
        .from("cards")
        .select("cost, unit_type, extra")
        .eq("id", input.card_id)
        .single();

      if (cardError || !card) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Card not found",
        });
      }

      const cardData = card as { cost: number; unit_type: string; extra: { brings?: string; dependOn?: string } | null };

      // Get game to retrieve draft_settings with user_allowed_points
      const { data: game, error: gameError } = await ctx.supabase
        .from("games")
        .select("draft_settings")
        .eq("id", draftData.game_id)
        .single<{ draft_settings: DraftSettings | null }>();

      if (gameError || !game) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Game not found",
        });
      }

      const draftSettings = game.draft_settings;
      if (!draftSettings || typeof draftSettings.user_allowed_points !== "number") {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Invalid draft settings: user_allowed_points not found",
        });
      }

      if (input.bringsWith && draftSettings.excluded_card_ids?.includes(input.bringsWith.card_id)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: DRAFT_PICK_ERROR.BROUGHT_UNIT_BANNED,
        });
      }

      const playerAllowedPoints = draftSettings.user_allowed_points;
      const pickingPlayerId = draftData.current_turn_user_id;

      const isPractice = draftData.player2_id === SOLO_PRACTICE_PLAYER_ID;
      const canPick =
        isPractice
          ? draftData.player1_id === userId
          : draftData.current_turn_user_id === userId;

      if (!canPick) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "It's not your turn",
        });
      }

      // Parse draft history
      const { parseDraftHistory } = await import("@/utils/drafts/helpers");
      const draftHistory = parseDraftHistory(draftData.draft_history);
      const picks = draftHistory?.picks || [];

      // Calculate spent points for the army currently picking
      const userPicks = picks.filter((pick) => pick.player_id === pickingPlayerId);
      const picksWithOverride = userPicks.filter((p) => p.cost_override !== undefined);
      const picksNeedingLookup = userPicks.filter((p) => p.cost_override === undefined);

      let spentPoints = picksWithOverride.reduce((sum, p) => sum + p.cost_override!, 0);

      if (picksNeedingLookup.length > 0) {
        const { data: pickedCards, error: pickedCardsError } = await ctx.supabase
          .from("cards")
          .select("cost")
          .in("id", picksNeedingLookup.map((p) => p.card_id));

        if (pickedCardsError) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to fetch picked cards",
          });
        }

        spentPoints += (pickedCards as { cost: number }[] || []).reduce((sum, c) => sum + c.cost, 0);
      }
      const remainingPoints = playerAllowedPoints - spentPoints;
      const rulebookDraftSequence =
        getDraftMode(draftData) === GAME_MODE.ONE_VS_ONE &&
        !!draftSettings.rulebook_draft_sequence;

      // Verify user has enough points
      if (cardData.cost > remainingPoints) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Not enough points to pick this card",
        });
      }

      // Check if card was already picked (art_of_war cards can be picked multiple times)
      if (cardData.unit_type !== CARD_TYPES.ART_OF_WAR) {
        const alreadyPicked = picks.some((pick) => pick.card_id === input.card_id);
        if (alreadyPicked) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Card has already been picked",
          });
        }
      }

      if (rulebookDraftSequence) {
        const { data: poolCards, error: poolCardsError } = await ctx.supabase
          .from("cards")
          .select("id, unit_type, cost")
          .in("id", draftData.draft_pool);

        if (poolCardsError || !poolCards) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to fetch draft pool cards for rulebook validation",
            cause: poolCardsError,
          });
        }

        const remainingForOpeningCheck = input.bringsWith
          ? remainingPoints - input.bringsWith.cost
          : remainingPoints;
        const excludeFromFollowUp = [
          ...(input.bringsWith ? [input.bringsWith.card_id] : []),
          ...(typeof cardData.extra?.brings === "string"
            ? [cardData.extra.brings]
            : []),
        ];
        const openingCheck = canPickRulebookOpeningCard(
          {
            id: input.card_id,
            unit_type: cardData.unit_type,
            cost: cardData.cost,
          } as Pick<Card, "id" | "unit_type" | "cost">,
          picks,
          poolCards as Pick<Card, "id" | "unit_type" | "cost">[],
          remainingForOpeningCheck,
          { excludeFromFollowUp }
        );

        if (!openingCheck.canPick && openingCheck.reason) {
          const message =
            RULEBOOK_PICK_REASON_TO_ERROR[
              openingCheck.reason as keyof typeof RULEBOOK_PICK_REASON_TO_ERROR
            ] ?? openingCheck.reason;
          throw new TRPCError({
            code: "BAD_REQUEST",
            message,
          });
        }
      }

      // Get next pick number
      const nextPickNumber = picks.length + 1;

      // Add pick to draft history
      const newPick = {
        card_id: input.card_id,
        player_id: pickingPlayerId,
        pick_number: nextPickNumber,
        timestamp: new Date().toISOString(),
      };

      const updatedPicks: DraftPick[] = [...picks, newPick];

      // Auto-add companion pick if this card brings a companion
      const companionId = cardData.extra?.brings;
      if (companionId) {
        updatedPicks.push({
          card_id: companionId,
          player_id: pickingPlayerId,
          pick_number: updatedPicks.length + 1,
          timestamp: new Date().toISOString(),
          auto: true,
        });
      }

      // Add optional bringsWith pick if user opted in
      if (input.bringsWith) {
        const { card_id: bwCardId, cost: bwCost } = input.bringsWith;

        const alreadyPicked = picks.some(
          (p) => p.card_id === bwCardId && p.player_id === pickingPlayerId
        );
        if (alreadyPicked) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Brought unit has already been picked",
          });
        }

        const remainingAfterParent = remainingPoints - cardData.cost;
        if (bwCost > remainingAfterParent) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Not enough points to add the brought unit",
          });
        }

        updatedPicks.push({
          card_id: bwCardId,
          player_id: pickingPlayerId,
          pick_number: updatedPicks.length + 1,
          timestamp: new Date().toISOString(),
          cost_override: bwCost,
        });
      }

      const updatedHistory: DraftHistory = {
        picks: updatedPicks,
        ...(draftHistory?.initial_roll && { initial_roll: draftHistory.initial_roll }),
      };

      const picksNeedingCostLookup = updatedPicks.filter(
        (p) => p.cost_override === undefined
      );
      const cardCostById = new Map<string, number>();
      cardCostById.set(input.card_id, cardData.cost);

      if (picksNeedingCostLookup.length > 0) {
        const { data: costCards, error: costCardsError } = await ctx.supabase
          .from("cards")
          .select("id, cost")
          .in("id", [...new Set(picksNeedingCostLookup.map((p) => p.card_id))]);

        if (costCardsError) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to fetch picked cards for turn calculation",
          });
        }

        for (const costCard of (costCards ?? []) as { id: string; cost: number }[]) {
          cardCostById.set(costCard.id, costCard.cost);
        }
      }

      const nextTurn = computeNextTurn(
        draftData,
        updatedPicks,
        playerAllowedPoints,
        cardCostById,
        { rulebookDraftSequence }
      );
      const isMultiplayer = isMultiplayerMode(getDraftMode(draftData));

      // Ensure companion and bringsWith cards are in the draft pool
      let updatedPool = draftData.draft_pool;
      if (companionId && !updatedPool.includes(companionId)) {
        updatedPool = [...updatedPool, companionId];
      }
      if (input.bringsWith && !updatedPool.includes(input.bringsWith.card_id)) {
        updatedPool = [...updatedPool, input.bringsWith.card_id];
      }

      // Update draft
      const { data: updatedDraft, error: updateError } = await ctx.supabase
        .from("drafts")
        .update({
          draft_history: updatedHistory,
          current_turn_user_id: nextTurn.userId,
          draft_pool: updatedPool,
          ...(isMultiplayer && { turn_index: nextTurn.turnIndex }),
        } as never)
        .eq("id", input.draft_id)
        .select()
        .single();

      if (updateError || !updatedDraft) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update draft",
          cause: updateError,
        });
      }

      return updatedDraft as Draft;
    }),

  // Finish draft (mark as finished)
  finishDraft: protectedProcedure
    .input(
      z.object({
        draft_id: zUuid,
      })
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;

      // Verify draft exists and user is a participant
      const { data: draft, error: draftError } = await ctx.supabase
        .from("drafts")
        .select("*")
        .eq("id", input.draft_id)
        .single();

      if (draftError || !draft) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Draft not found",
        });
      }

      const draftData = draft as {
        player1_id: string;
        player2_id: string;
        player_ids?: string[];
        draft_status: string;
        game_id: string | null;
      };

      // Verify user is a participant
      if (!isDraftParticipant(draftData, userId)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You are not a participant in this draft",
        });
      }

      // Verify draft is in draft status
      if (draftData.draft_status !== DRAFT_STATUS.DRAFT) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Draft is not in draft status",
        });
      }

      if (!draftData.game_id) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Draft is not linked to a game",
        });
      }

      // Expire any pending reset request before finishing
      await ctx.supabase
        .from("draft_reset_requests")
        .update({
          status: DRAFT_RESET_REQUEST_STATUS.EXPIRED,
          responded_at: new Date().toISOString(),
        } as never)
        .eq("draft_id", input.draft_id)
        .eq("status", DRAFT_RESET_REQUEST_STATUS.PENDING);

      // Expire any pending ready check before finishing
      await ctx.supabase
        .from("draft_ready_checks")
        .update({ status: DRAFT_READY_CHECK_STATUS.EXPIRED } as never)
        .eq("draft_id", input.draft_id)
        .eq("status", DRAFT_READY_CHECK_STATUS.PENDING);

      // Update draft status to finished
      const { data: updatedDraft, error: updateError } = await ctx.supabase
        .from("drafts")
        .update({ draft_status: DRAFT_STATUS.FINISHED } as never)
        .eq("id", input.draft_id)
        .select()
        .single();

      if (updateError || !updatedDraft) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to finish draft",
          cause: updateError,
        });
      }

      // Update game status to in progress to reflect the finished draft
      const { data: updatedGame, error: gameUpdateError } = await ctx.supabase
        .from("games")
        .update({ status: GAME_STATUS.IN_PROGRESS } as never)
        .eq("id", draftData.game_id)
        .select("id, session_id")
        .single();

      if (gameUpdateError || !updatedGame) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to start game after finishing draft",
          cause: gameUpdateError,
        });
      }

      const gameData = updatedGame as {
        id: string;
        session_id: string | null;
      };

      if (!gameData.session_id) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Game is not linked to a session",
        });
      }

      // Update session status to in progress as the game begins
      const { error: sessionUpdateError } = await ctx.supabase
        .from("sessions")
        .update({ status: SESSION_STATUS.IN_PROGRESS } as never)
        .eq("id", gameData.session_id)
        .select("id")
        .single();

      if (sessionUpdateError) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to start session after finishing draft",
          cause: sessionUpdateError,
        });
      }

      return updatedDraft as Draft;
    }),

  // Get active draft for current user
  getActiveDraft: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id;

    const { data: draft, error } = await withLegacyColumnFallback((legacy) =>
      ctx.supabase
        .from("drafts")
        .select("*")
        .or(participantFilter(userId, legacy))
        .eq("draft_status", DRAFT_STATUS.DRAFT)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
    );

    if (error) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to fetch active draft",
        cause: error,
      });
    }

    return draft as Draft | null;
  }),

  // Получить все активные драфты для текущего пользователя
  // Исключаем драфты, где есть pending приглашение (показываем только после принятия)
  getActiveDrafts: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id;

    const { data: drafts, error } = await withLegacyColumnFallback((legacy) =>
      ctx.supabase
        .from("drafts")
        .select("*")
        .or(participantFilter(userId, legacy))
        .eq("draft_status", DRAFT_STATUS.DRAFT)
        .order("created_at", { ascending: false })
    );

    if (error) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to fetch active drafts",
        cause: error,
      });
    }

    const draftsData = (drafts ?? []) as Draft[];

    if (draftsData.length === 0) {
      return [] as Draft[];
    }

    // Получить все pending приглашения для игр этих драфтов
    const gameIds = draftsData.map((d) => d.game_id);
    const { data: pendingInvitations } = await ctx.supabase
      .from("game_invitations")
      .select("game_id")
      .in("game_id", gameIds)
      .eq("status", "pending");

    const pendingInvitationsData =
      (pendingInvitations ?? []) as Array<{ game_id: string }>;

    const gamesWithPendingInvitations = new Set(
      pendingInvitationsData.map((inv) => inv.game_id)
    );

    // Фильтруем драфты: исключаем те, где есть pending приглашение
    const filteredDrafts = draftsData.filter(
      (draft) => !gamesWithPendingInvitations.has(draft.game_id)
    ) as Draft[];

    return filteredDrafts;
  }),
});

