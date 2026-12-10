import { describe, it, expect } from "vitest";
import {
  computeNextTurnUserId,
  createOptimisticDraftUpdate,
  getPlayerCards,
  groupPicksByCardId,
} from "../helpers";
import type { Card, Draft, DraftPick } from "@/types/database.types";
import { createCardIdMap } from "@/utils/cards/createCardIdMap";
import { CARD_TYPES, DRAFT_STATUS } from "@/types/constants";

const makeCard = (id: string, cost = 1): Card => ({
  id,
  unit_name: `Card ${id}`,
  unit_type: CARD_TYPES.MONSTER,
  cost,
  amount_of_card_activations: 1,
  strategic_value: 1,
  talents: [],
  class: [],
  origin: null,
  extra: null,
  image_url: "",
  created_at: "2024-01-01T00:00:00Z",
  updated_at: "2024-01-01T00:00:00Z",
});

const makeDraft = (overrides: Partial<Draft> = {}): Draft => ({
  id: "draft-1",
  game_id: "game-1",
  player1_id: "player-1",
  player2_id: "player-2",
  current_turn_user_id: "player-1",
  draft_pool: [],
  draft_history: null,
  draft_status: DRAFT_STATUS.DRAFT,
  initial_roll: null,
  map_id: null,
  map_side: null,
  created_at: "2024-01-01T00:00:00Z",
  updated_at: "2024-01-01T00:00:00Z",
  ...overrides,
});

describe("createOptimisticDraftUpdate", () => {
  it("adds a new pick to draft history", () => {
    const result = createOptimisticDraftUpdate({
      draft: makeDraft(),
      cardId: "card-1",
      playerId: "player-1",
    });

    expect(result.draft_history.picks).toHaveLength(1);
    expect(result.draft_history.picks[0]).toMatchObject({
      card_id: "card-1",
      player_id: "player-1",
      pick_number: 1,
    });
  });

  it("alternates turn to opponent after pick", () => {
    const result = createOptimisticDraftUpdate({
      draft: makeDraft({ current_turn_user_id: "player-1" }),
      cardId: "card-1",
      playerId: "player-1",
      playerAllowedPoints: 18,
      cardCostById: new Map([["card-1", 1]]),
    });

    expect(result.current_turn_user_id).toBe("player-2");
  });

  it("keeps turn when opponent has spent all allowed points", () => {
    const result = createOptimisticDraftUpdate({
      draft: makeDraft({
        current_turn_user_id: "player-1",
        draft_history: {
          picks: [
            {
              card_id: "opp-1",
              player_id: "player-2",
              pick_number: 1,
              timestamp: "2024-01-01T00:00:00Z",
            },
          ],
        },
      }),
      cardId: "card-1",
      playerId: "player-1",
      playerAllowedPoints: 18,
      cardCostById: new Map([
        ["card-1", 1],
        ["opp-1", 18],
      ]),
    });

    expect(result.current_turn_user_id).toBe("player-1");
  });

  it("auto-adds companion pick when companionCardId is provided", () => {
    const result = createOptimisticDraftUpdate({
      draft: makeDraft(),
      cardId: "parent-card",
      companionCardId: "companion-card",
      playerId: "player-1",
    });

    expect(result.draft_history.picks).toHaveLength(2);
    expect(result.draft_history.picks[1]).toMatchObject({
      card_id: "companion-card",
      player_id: "player-1",
      pick_number: 2,
      auto: true,
    });
  });

  it("does not add companion when companionCardId is not provided", () => {
    const result = createOptimisticDraftUpdate({
      draft: makeDraft(),
      cardId: "card-1",
      playerId: "player-1",
    });

    expect(result.draft_history.picks).toHaveLength(1);
    expect(result.draft_history.picks[0].auto).toBeUndefined();
  });

  it("appends to existing picks with correct pick numbers", () => {
    const draft = makeDraft({
      draft_history: {
        picks: [
          { card_id: "card-0", player_id: "player-2", pick_number: 1, timestamp: "2024-01-01T00:00:00Z" },
        ],
      },
    });

    const result = createOptimisticDraftUpdate({
      draft,
      cardId: "card-1",
      playerId: "player-1",
    });

    expect(result.draft_history.picks).toHaveLength(2);
    expect(result.draft_history.picks[1].pick_number).toBe(2);
  });

  it("adds a bringsWith pick with cost_override when provided", () => {
    const result = createOptimisticDraftUpdate({
      draft: makeDraft(),
      cardId: "parent-card",
      bringsWithCardId: "bw-card",
      bringsWithCost: 2,
      playerId: "player-1",
    });

    expect(result.draft_history.picks).toHaveLength(2);
    expect(result.draft_history.picks[1]).toMatchObject({
      card_id: "bw-card",
      player_id: "player-1",
      pick_number: 2,
      cost_override: 2,
    });
    expect(result.draft_history.picks[1].auto).toBeUndefined();
  });

  it("assigns sequential pick numbers when companion and bringsWith are both present", () => {
    const result = createOptimisticDraftUpdate({
      draft: makeDraft(),
      cardId: "parent-card",
      companionCardId: "companion-card",
      bringsWithCardId: "bw-card",
      bringsWithCost: 1,
      playerId: "player-1",
    });

    expect(result.draft_history.picks).toHaveLength(3);
    expect(result.draft_history.picks[0].pick_number).toBe(1);
    expect(result.draft_history.picks[1].pick_number).toBe(2);
    expect(result.draft_history.picks[2].pick_number).toBe(3);
    expect(result.draft_history.picks[1].auto).toBe(true);
    expect(result.draft_history.picks[2].cost_override).toBe(1);
  });

  it("does not add bringsWith pick when bringsWithCardId is omitted", () => {
    const result = createOptimisticDraftUpdate({
      draft: makeDraft(),
      cardId: "parent-card",
      playerId: "player-1",
    });

    expect(result.draft_history.picks).toHaveLength(1);
    expect(result.draft_history.picks[0].cost_override).toBeUndefined();
  });
});

describe("computeNextTurnUserId", () => {
  it("passes turn to opponent when opponent has budget left", () => {
    const next = computeNextTurnUserId(
      makeDraft({ current_turn_user_id: "player-1" }),
      [],
      18,
      new Map()
    );
    expect(next).toBe("player-2");
  });

  it("keeps turn when opponent is at point cap", () => {
    const next = computeNextTurnUserId(
      makeDraft({ current_turn_user_id: "player-1" }),
      [
        {
          card_id: "opp-1",
          player_id: "player-2",
          pick_number: 1,
          timestamp: "2024-01-01T00:00:00Z",
        },
      ],
      18,
      new Map([["opp-1", 18]])
    );
    expect(next).toBe("player-1");
  });

  it("holds the second player after rulebook opening divinity", () => {
    const next = computeNextTurnUserId(
      makeDraft({ current_turn_user_id: "player-2" }),
      [
        {
          card_id: "lead-god",
          player_id: "player-1",
          pick_number: 1,
          timestamp: "2024-01-01T00:00:00Z",
        },
        {
          card_id: "second-god",
          player_id: "player-2",
          pick_number: 2,
          timestamp: "2024-01-01T00:00:01Z",
        },
        {
          card_id: "brought",
          player_id: "player-2",
          pick_number: 3,
          timestamp: "2024-01-01T00:00:01Z",
          cost_override: 1,
        },
      ],
      18,
      new Map([
        ["lead-god", 6],
        ["second-god", 6],
        ["brought", 1],
      ]),
      { rulebookDraftSequence: true }
    );
    expect(next).toBe("player-2");
  });

  it("returns to the lead after rulebook second non-divinity", () => {
    const next = computeNextTurnUserId(
      makeDraft({ current_turn_user_id: "player-2" }),
      [
        {
          card_id: "lead-god",
          player_id: "player-1",
          pick_number: 1,
          timestamp: "2024-01-01T00:00:00Z",
        },
        {
          card_id: "second-god",
          player_id: "player-2",
          pick_number: 2,
          timestamp: "2024-01-01T00:00:01Z",
        },
        {
          card_id: "second-hero",
          player_id: "player-2",
          pick_number: 3,
          timestamp: "2024-01-01T00:00:02Z",
        },
      ],
      18,
      new Map([
        ["lead-god", 6],
        ["second-god", 6],
        ["second-hero", 4],
      ]),
      { rulebookDraftSequence: true }
    );
    expect(next).toBe("player-1");
  });
});

describe("getPlayerCards", () => {
  it("returns cards picked by the specified player", () => {
    const card = makeCard("card-1");
    const cardMap = createCardIdMap([card]);
    const draft = makeDraft({
      draft_history: {
        picks: [
          { card_id: "card-1", player_id: "player-1", pick_number: 1, timestamp: "2024-01-01T00:00:00Z" },
        ],
      },
    });

    const result = getPlayerCards(draft, cardMap, "player-1");
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("card-1");
  });

  it("does not return cards picked by the opponent", () => {
    const card = makeCard("card-1");
    const cardMap = createCardIdMap([card]);
    const draft = makeDraft({
      draft_history: {
        picks: [
          { card_id: "card-1", player_id: "player-2", pick_number: 1, timestamp: "2024-01-01T00:00:00Z" },
        ],
      },
    });

    const result = getPlayerCards(draft, cardMap, "player-1");
    expect(result).toHaveLength(0);
  });

  it("includes auto-picked companion cards in player cards", () => {
    const parentCard = makeCard("parent-card");
    const companionCard = makeCard("companion-card", 0);
    const cardMap = createCardIdMap([parentCard, companionCard]);
    const draft = makeDraft({
      draft_history: {
        picks: [
          { card_id: "parent-card", player_id: "player-1", pick_number: 1, timestamp: "2024-01-01T00:00:00Z" },
          { card_id: "companion-card", player_id: "player-1", pick_number: 2, timestamp: "2024-01-01T00:00:00Z", auto: true },
        ],
      },
    });

    const result = getPlayerCards(draft, cardMap, "player-1");
    expect(result).toHaveLength(2);
    expect(result.map((c) => c.id)).toContain("companion-card");
  });

  it("returns empty array for null draft", () => {
    const cardMap = createCardIdMap([makeCard("card-1")]);
    expect(getPlayerCards(null, cardMap, "player-1")).toHaveLength(0);
  });

  it("returns empty array for null cardMap", () => {
    const draft = makeDraft({
      draft_history: {
        picks: [{ card_id: "card-1", player_id: "player-1", pick_number: 1, timestamp: "2024-01-01T00:00:00Z" }],
      },
    });
    expect(getPlayerCards(draft, undefined, "player-1")).toHaveLength(0);
  });
});

describe("groupPicksByCardId", () => {
  const makePick = (
    cardId: string,
    pickNumber: number,
    extras: Partial<DraftPick> = {}
  ): DraftPick => ({
    card_id: cardId,
    player_id: "player-1",
    pick_number: pickNumber,
    timestamp: "2024-01-01T00:00:00Z",
    ...extras,
  });

  it("groups multiple picks of the same card together", () => {
    const grouped = groupPicksByCardId([
      makePick("aow-1", 1),
      makePick("hero-1", 2),
      makePick("aow-1", 3),
    ]);

    expect(grouped.get("aow-1")).toHaveLength(2);
    expect(grouped.get("hero-1")).toHaveLength(1);
    expect(grouped.get("aow-1")?.map((pick) => pick.pick_number)).toEqual([
      1, 3,
    ]);
  });

  it("returns an empty map for no picks", () => {
    expect(groupPicksByCardId([])).toEqual(new Map());
  });
});
