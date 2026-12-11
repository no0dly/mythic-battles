/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { draftsRouter } from "../drafts";
import {
  ALL_VALUE,
  CARD_ORIGIN,
  CARD_TYPES,
  DRAFT_PICK_ERROR,
  DRAFT_STATUS,
  GAME_STATUS,
  SESSION_STATUS,
} from "@/types/constants";
import type { Card, Draft } from "@/types/database.types";

const TEST_USER_ID = "00000000-0000-0000-0000-000000000001";
const OTHER_USER_ID = "00000000-0000-0000-0000-000000000002";
const TEST_DRAFT_ID = "10000000-0000-0000-0000-000000000000";
const TEST_GAME_ID = "20000000-0000-0000-0000-000000000000";
const TEST_SESSION_ID = "30000000-0000-0000-0000-000000000000";

const createDraftRecord = (overrides: Partial<Draft> = {}): Draft => ({
  id: TEST_DRAFT_ID,
  game_id: TEST_GAME_ID,
  player1_id: TEST_USER_ID,
  player2_id: OTHER_USER_ID,
  initial_roll: null,
  draft_status: DRAFT_STATUS.DRAFT,
  draft_history: null,
  current_turn_user_id: TEST_USER_ID,
  created_at: "2024-01-01T00:00:00.000Z",
  updated_at: "2024-01-01T00:00:00.000Z",
  draft_pool: [],
  map_id: null,
  map_side: null,
  ...overrides,
});

type SingleResult<T> = { data: T | null; error: unknown };

const createUpdateChain = <T>(
  result: SingleResult<T>,
  onUpdate?: (payload: unknown) => void,
) => {
  const single = vi.fn(() => result);
  const select = vi.fn(() => ({ single }));
  const eq = vi.fn(() => ({ select }));
  const update = vi.fn((payload: unknown) => {
    onUpdate?.(payload);
    return { eq };
  });

  return { update, eq, select, single };
};

const createSelectChain = <T>(result: SingleResult<T>) => {
  const single = vi.fn(() => result);
  const eq = vi.fn(() => ({ single }));
  const select = vi.fn(() => ({ eq }));
  return { select, eq, single };
};

const createFinishDraftContext = (
  overrides?: Partial<{
    draftFetchResult: SingleResult<{
      player1_id: string;
      player2_id: string;
      draft_status: string;
      game_id: string | null;
    }>;
    updatedDraft: Draft;
    updatedGame: { id: string; session_id: string | null };
    sessionResult: SingleResult<{ id: string }>;
  }>,
) => {
  const draftFetchResult =
    overrides?.draftFetchResult ??
    ({
      data: {
        player1_id: TEST_USER_ID,
        player2_id: OTHER_USER_ID,
        draft_status: DRAFT_STATUS.DRAFT,
        game_id: TEST_GAME_ID,
      },
      error: null,
    } satisfies SingleResult<{
      player1_id: string;
      player2_id: string;
      draft_status: string;
      game_id: string;
    }>);

  const updatedDraft =
    overrides?.updatedDraft ??
    createDraftRecord({ draft_status: DRAFT_STATUS.FINISHED });
  const updatedGame =
    overrides?.updatedGame ?? { id: TEST_GAME_ID, session_id: TEST_SESSION_ID };
  const sessionResult =
    overrides?.sessionResult ??
    ({
      data: { id: TEST_SESSION_ID },
      error: null,
    } satisfies SingleResult<{ id: string }>);

  const draftSelectChain = createSelectChain(draftFetchResult);
  let lastDraftUpdatePayload: unknown;
  const draftUpdateChain = createUpdateChain(
    { data: updatedDraft, error: null },
    (payload) => {
      lastDraftUpdatePayload = payload;
    },
  );

  let lastGameUpdatePayload: unknown;
  const gameUpdateChain = createUpdateChain(
    { data: updatedGame, error: null },
    (payload) => {
      lastGameUpdatePayload = payload;
    },
  );

  let lastSessionUpdatePayload: unknown;
  const sessionUpdateChain = createUpdateChain(sessionResult, (payload) => {
    lastSessionUpdatePayload = payload;
  });

  const resetRequestUpdateChain = (() => {
    const eq2 = vi.fn(() => ({}));
    const eq1 = vi.fn(() => ({ eq: eq2 }));
    const update = vi.fn(() => ({ eq: eq1 }));
    return { update };
  })();

  let draftsCallCount = 0;
  const from = vi.fn((table: string) => {
    switch (table) {
      case "drafts": {
        draftsCallCount++;
        if (draftsCallCount === 1) {
          return { select: draftSelectChain.select };
        }
        return { update: draftUpdateChain.update };
      }
      case "games":
        return { update: gameUpdateChain.update };
      case "sessions":
        return { update: sessionUpdateChain.update };
      case "draft_reset_requests":
        return resetRequestUpdateChain;
      case "draft_ready_checks":
        return resetRequestUpdateChain; // same shape: update().eq().eq()
      default:
        throw new Error(`Unexpected table ${table}`);
    }
  });

  const ctx = {
    supabase: { from },
    session: {
      user: { id: TEST_USER_ID },
    },
  };

  return {
    ctx,
    spies: {
      draftSelectEq: draftSelectChain.eq,
      draftUpdatePayload: () => lastDraftUpdatePayload,
      gameUpdatePayload: () => lastGameUpdatePayload,
      sessionUpdatePayload: () => lastSessionUpdatePayload,
      gameUpdateEq: gameUpdateChain.eq,
      sessionUpdateEq: sessionUpdateChain.eq,
    },
  };
};

const makeCard = (
  id: string,
  type: string,
  cost: number,
  origin: string | null = null,
): Card => ({
  id,
  unit_name: `Card ${id}`,
  unit_type: type as Card["unit_type"],
  cost,
  amount_of_card_activations: 1,
  strategic_value: 1,
  talents: [],
  class: [],
  origin: origin as Card["origin"],
  extra: null,
  image_url: "",
  created_at: "2024-01-01T00:00:00.000Z",
  updated_at: "2024-01-01T00:00:00.000Z",
});

const createGeneratePoolContext = (cards: Card[]) => {
  const from = vi.fn((table: string) => {
    if (table === "cards") {
      return { select: vi.fn(() => ({ data: cards, error: null })) };
    }
    throw new Error(`Unexpected table: ${table}`);
  });

  return {
    ctx: {
      supabase: { from },
      session: { user: { id: TEST_USER_ID } },
    },
  };
};

describe("draftsRouter.generatePool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns only cards matching the specified origin", async () => {
    const asgMonster = makeCard("asg-1", CARD_TYPES.MONSTER, 1, CARD_ORIGIN.ASG);
    const chtMonster = makeCard("cht-1", CARD_TYPES.MONSTER, 1, CARD_ORIGIN.CHT);
    const { ctx } = createGeneratePoolContext([asgMonster, chtMonster]);
    const caller = draftsRouter.createCaller(ctx as any);

    const result = await caller.generatePool({
      draft_size: 1,
      gods_amount: 0,
      titans_amount: 0,
      troop_attachment_amount: 0,
      origins: [CARD_ORIGIN.ASG],
    });

    expect(result.cardIds).toContain(asgMonster.id);
    expect(result.cardIds).not.toContain(chtMonster.id);
  });

  it("returns cards from all origins when ALL_VALUE is provided", async () => {
    const asgMonster = makeCard("asg-1", CARD_TYPES.MONSTER, 1, CARD_ORIGIN.ASG);
    const chtMonster = makeCard("cht-1", CARD_TYPES.MONSTER, 1, CARD_ORIGIN.CHT);
    const { ctx } = createGeneratePoolContext([asgMonster, chtMonster]);
    const caller = draftsRouter.createCaller(ctx as any);

    const result = await caller.generatePool({
      draft_size: 2,
      gods_amount: 0,
      titans_amount: 0,
      troop_attachment_amount: 0,
      origins: [ALL_VALUE],
    });

    expect(result.cardIds).toContain(asgMonster.id);
    expect(result.cardIds).toContain(chtMonster.id);
  });

  it("uses DEFAULT_DRAFT_SETTINGS.origins when origins is not provided", async () => {
    const asgMonster = makeCard("asg-1", CARD_TYPES.MONSTER, 1, CARD_ORIGIN.ASG);
    const chtMonster = makeCard("cht-1", CARD_TYPES.MONSTER, 1, CARD_ORIGIN.CHT);
    const { ctx } = createGeneratePoolContext([asgMonster, chtMonster]);
    const caller = draftsRouter.createCaller(ctx as any);

    // No origins provided → defaults to [ALL_VALUE] → both cards are candidates
    const result = await caller.generatePool({
      draft_size: 2,
      gods_amount: 0,
      titans_amount: 0,
      troop_attachment_amount: 0,
    });

    expect(result.cardIds).toContain(asgMonster.id);
    expect(result.cardIds).toContain(chtMonster.id);
  });

  it("throws when no cards remain after origin filtering", async () => {
    const asgMonster = makeCard("asg-1", CARD_TYPES.MONSTER, 1, CARD_ORIGIN.ASG);
    const { ctx } = createGeneratePoolContext([asgMonster]);
    const caller = draftsRouter.createCaller(ctx as any);

    await expect(
      caller.generatePool({
        draft_size: 1,
        gods_amount: 0,
        titans_amount: 0,
        troop_attachment_amount: 0,
        origins: [CARD_ORIGIN.CHT],
      }),
    ).rejects.toThrow();
  });
});

describe("draftsRouter.finishDraft", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updates draft, game, and session statuses", async () => {
    const { ctx, spies } = createFinishDraftContext();
    const caller = draftsRouter.createCaller(ctx as any);

    const result = await caller.finishDraft({ draft_id: TEST_DRAFT_ID });

    expect(result.draft_status).toBe(DRAFT_STATUS.FINISHED);
    expect(spies.draftUpdatePayload()).toEqual({
      draft_status: DRAFT_STATUS.FINISHED,
    });
    expect(spies.gameUpdatePayload()).toEqual({
      status: GAME_STATUS.IN_PROGRESS,
    });
    expect(spies.sessionUpdatePayload()).toEqual({
      status: SESSION_STATUS.IN_PROGRESS,
    });
    expect(spies.gameUpdateEq).toHaveBeenCalledWith("id", TEST_GAME_ID);
    expect(spies.sessionUpdateEq).toHaveBeenCalledWith("id", TEST_SESSION_ID);
  });

  it("throws when session status update fails", async () => {
    const { ctx } = createFinishDraftContext({
      sessionResult: { data: null, error: { message: "update failed" } },
    });
    const caller = draftsRouter.createCaller(ctx as any);

    await expect(
      caller.finishDraft({ draft_id: TEST_DRAFT_ID }),
    ).rejects.toThrow("Failed to start session after finishing draft");
  });

  it("expires any pending reset request before finishing", async () => {
    const { ctx } = createFinishDraftContext();
    const caller = draftsRouter.createCaller(ctx as any);

    await caller.finishDraft({ draft_id: TEST_DRAFT_ID });

    expect(ctx.supabase.from).toHaveBeenCalledWith("draft_reset_requests");
  });
});


describe("draftsRouter.pickCard", () => {
  beforeEach(() => vi.clearAllMocks());

  const PARENT_ID = "40000000-0000-0000-0000-000000000001";
  const BROUGHT_ID = "40000000-0000-0000-0000-000000000002";

  it("rejects bringing a unit banned in this draft", async () => {
    const from = vi.fn((table: string) => {
      switch (table) {
        case "drafts":
          return createSelectChain({ data: createDraftRecord({ draft_pool: [PARENT_ID] }), error: null });
        case "cards":
          return createSelectChain({
            data: { cost: 3, unit_type: CARD_TYPES.HERO, extra: { bringsWith: { id: BROUGHT_ID, cost: 1 } } },
            error: null,
          });
        case "games":
          return createSelectChain({
            data: { draft_settings: { user_allowed_points: 15, excluded_card_ids: [BROUGHT_ID] } },
            error: null,
          });
        default:
          throw new Error(`Unexpected table: ${table}`);
      }
    });
    const caller = draftsRouter.createCaller({
      supabase: { from },
      session: { user: { id: TEST_USER_ID } },
    } as any);

    await expect(
      caller.pickCard({
        draft_id: TEST_DRAFT_ID,
        card_id: PARENT_ID,
        bringsWith: { card_id: BROUGHT_ID, cost: 1 },
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", message: DRAFT_PICK_ERROR.BROUGHT_UNIT_BANNED });
  });

  it("rejects a non-divinity on the rulebook opening lead pick", async () => {
    const HERO_ID = "40000000-0000-0000-0000-000000000010";
    const GOD_ID = "40000000-0000-0000-0000-000000000011";
    const cardsSelect = vi.fn(() => ({
      eq: vi.fn(() => ({
        single: vi.fn(() => ({
          data: { cost: 4, unit_type: CARD_TYPES.HERO, extra: null },
          error: null,
        })),
      })),
      in: vi.fn(() => ({
        data: [
          { id: HERO_ID, unit_type: CARD_TYPES.HERO, cost: 4 },
          { id: GOD_ID, unit_type: CARD_TYPES.GOD, cost: 6 },
        ],
        error: null,
      })),
    }));

    const from = vi.fn((table: string) => {
      switch (table) {
        case "drafts":
          return createSelectChain({
            data: createDraftRecord({ draft_pool: [HERO_ID, GOD_ID] }),
            error: null,
          });
        case "cards":
          return { select: cardsSelect };
        case "games":
          return createSelectChain({
            data: {
              draft_settings: {
                user_allowed_points: 18,
                rulebook_draft_sequence: true,
              },
            },
            error: null,
          });
        default:
          throw new Error(`Unexpected table: ${table}`);
      }
    });
    const caller = draftsRouter.createCaller({
      supabase: { from },
      session: { user: { id: TEST_USER_ID } },
    } as any);

    await expect(
      caller.pickCard({
        draft_id: TEST_DRAFT_ID,
        card_id: HERO_ID,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: DRAFT_PICK_ERROR.RULEBOOK_MUST_PICK_DIVINITY,
    });
  });

  it("rejects a second divinity when bringsWith is the only leftover unit", async () => {
    const LEAD_GOD = "40000000-0000-0000-0000-000000000030";
    const SECOND_GOD = "40000000-0000-0000-0000-000000000031";
    const ONLY_HERO = "40000000-0000-0000-0000-000000000032";

    const cardsSelect = vi.fn(() => ({
      eq: vi.fn(() => ({
        single: vi.fn(() => ({
          data: {
            cost: 6,
            unit_type: CARD_TYPES.GOD,
            extra: { bringsWith: { id: ONLY_HERO, cost: 1 } },
          },
          error: null,
        })),
      })),
      in: vi.fn(() => ({
        data: [
          { id: LEAD_GOD, unit_type: CARD_TYPES.GOD, cost: 6 },
          { id: SECOND_GOD, unit_type: CARD_TYPES.GOD, cost: 6 },
          { id: ONLY_HERO, unit_type: CARD_TYPES.HERO, cost: 1 },
        ],
        error: null,
      })),
    }));

    const from = vi.fn((table: string) => {
      switch (table) {
        case "drafts":
          return createSelectChain({
            data: createDraftRecord({
              draft_pool: [LEAD_GOD, SECOND_GOD, ONLY_HERO],
              current_turn_user_id: OTHER_USER_ID,
              draft_history: {
                picks: [
                  {
                    card_id: LEAD_GOD,
                    player_id: TEST_USER_ID,
                    pick_number: 1,
                    timestamp: "2024-01-01T00:00:00.000Z",
                  },
                ],
              },
            }),
            error: null,
          });
        case "cards":
          return { select: cardsSelect };
        case "games":
          return createSelectChain({
            data: {
              draft_settings: {
                user_allowed_points: 18,
                rulebook_draft_sequence: true,
              },
            },
            error: null,
          });
        default:
          throw new Error(`Unexpected table: ${table}`);
      }
    });

    const caller = draftsRouter.createCaller({
      supabase: { from },
      session: { user: { id: OTHER_USER_ID } },
    } as any);

    await expect(
      caller.pickCard({
        draft_id: TEST_DRAFT_ID,
        card_id: SECOND_GOD,
        bringsWith: { card_id: ONLY_HERO, cost: 1 },
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: DRAFT_PICK_ERROR.RULEBOOK_MUST_LEAVE_NON_DIVINITY_PICK,
    });
  });

  it("keeps the second player after their rulebook opening divinity", async () => {
    const LEAD_GOD = "40000000-0000-0000-0000-000000000020";
    const SECOND_GOD = "40000000-0000-0000-0000-000000000021";
    const HERO_ID = "40000000-0000-0000-0000-000000000022";
    // Capture mock update payload for assertion below.
    let updatePayload: unknown = null;

    const cardsSelect = vi.fn(() => ({
      eq: vi.fn(() => ({
        single: vi.fn(() => ({
          data: { cost: 6, unit_type: CARD_TYPES.GOD, extra: null },
          error: null,
        })),
      })),
      in: vi.fn(() => ({
        data: [
          { id: LEAD_GOD, unit_type: CARD_TYPES.GOD, cost: 6 },
          { id: SECOND_GOD, unit_type: CARD_TYPES.GOD, cost: 6 },
          { id: HERO_ID, unit_type: CARD_TYPES.HERO, cost: 4 },
        ],
        error: null,
      })),
    }));

    const from = vi.fn((table: string) => {
      switch (table) {
        case "drafts":
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn(() => ({
                  data: createDraftRecord({
                    draft_pool: [LEAD_GOD, SECOND_GOD, HERO_ID],
                    current_turn_user_id: OTHER_USER_ID,
                    draft_history: {
                      picks: [
                        {
                          card_id: LEAD_GOD,
                          player_id: TEST_USER_ID,
                          pick_number: 1,
                          timestamp: "2024-01-01T00:00:00.000Z",
                        },
                      ],
                    },
                  }),
                  error: null,
                })),
              })),
            })),
            update: vi.fn((payload: unknown) => {
              updatePayload = payload;
              return {
                eq: vi.fn(() => ({
                  select: vi.fn(() => ({
                    single: vi.fn(() => ({
                      data: createDraftRecord({
                        current_turn_user_id: OTHER_USER_ID,
                      }),
                      error: null,
                    })),
                  })),
                })),
              };
            }),
          };
        case "cards":
          return { select: cardsSelect };
        case "games":
          return createSelectChain({
            data: {
              draft_settings: {
                user_allowed_points: 18,
                rulebook_draft_sequence: true,
              },
            },
            error: null,
          });
        default:
          throw new Error(`Unexpected table: ${table}`);
      }
    });

    const caller = draftsRouter.createCaller({
      supabase: { from },
      session: { user: { id: OTHER_USER_ID } },
    } as any);

    await caller.pickCard({
      draft_id: TEST_DRAFT_ID,
      card_id: SECOND_GOD,
    });

    expect(
      (updatePayload as { current_turn_user_id?: string } | null)
        ?.current_turn_user_id,
    ).toBe(OTHER_USER_ID);
  });

  it("rejects Art of War while a 1-cost unit remains in a rulebook draft", async () => {
    const LEAD_GOD = "40000000-0000-0000-0000-000000000030";
    const SECOND_GOD = "40000000-0000-0000-0000-000000000031";
    const HERO_ID = "40000000-0000-0000-0000-000000000032";
    const CHEAP_HERO = "40000000-0000-0000-0000-000000000033";
    const AOW_ID = "40000000-0000-0000-0000-000000000034";
    const poolCards = [
      { id: LEAD_GOD, unit_type: CARD_TYPES.GOD, cost: 6 },
      { id: SECOND_GOD, unit_type: CARD_TYPES.GOD, cost: 6 },
      { id: HERO_ID, unit_type: CARD_TYPES.HERO, cost: 4 },
      { id: CHEAP_HERO, unit_type: CARD_TYPES.HERO, cost: 1 },
      { id: AOW_ID, unit_type: CARD_TYPES.ART_OF_WAR, cost: 1 },
    ];

    const cardsSelect = vi.fn(() => ({
      eq: vi.fn(() => ({
        single: vi.fn(() => ({
          data: { cost: 1, unit_type: CARD_TYPES.ART_OF_WAR, extra: null },
          error: null,
        })),
      })),
      in: vi.fn((_column: string, ids: string[]) => ({
        data: poolCards.filter((card) => ids.includes(card.id)),
        error: null,
      })),
    }));

    const from = vi.fn((table: string) => {
      switch (table) {
        case "drafts":
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn(() => ({
                  data: createDraftRecord({
                    draft_pool: [LEAD_GOD, SECOND_GOD, HERO_ID, CHEAP_HERO, AOW_ID],
                    current_turn_user_id: TEST_USER_ID,
                    draft_history: {
                      picks: [
                        {
                          card_id: LEAD_GOD,
                          player_id: TEST_USER_ID,
                          pick_number: 1,
                          timestamp: "2024-01-01T00:00:00.000Z",
                        },
                        {
                          card_id: SECOND_GOD,
                          player_id: OTHER_USER_ID,
                          pick_number: 2,
                          timestamp: "2024-01-01T00:00:01.000Z",
                        },
                        {
                          card_id: HERO_ID,
                          player_id: OTHER_USER_ID,
                          pick_number: 3,
                          timestamp: "2024-01-01T00:00:02.000Z",
                        },
                      ],
                    },
                  }),
                  error: null,
                })),
              })),
            })),
          };
        case "cards":
          return { select: cardsSelect };
        case "games":
          return createSelectChain({
            data: {
              draft_settings: {
                user_allowed_points: 18,
                rulebook_draft_sequence: true,
              },
            },
            error: null,
          });
        default:
          throw new Error(`Unexpected table: ${table}`);
      }
    });

    const caller = draftsRouter.createCaller({
      supabase: { from },
      session: { user: { id: TEST_USER_ID } },
    } as any);

    await expect(
      caller.pickCard({
        draft_id: TEST_DRAFT_ID,
        card_id: AOW_ID,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: DRAFT_PICK_ERROR.RULEBOOK_ART_OF_WAR_LOCKED,
    });
  });
});
