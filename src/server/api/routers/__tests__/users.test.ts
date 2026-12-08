/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { usersRouter } from "../users";
import type { UserProfile } from "@/types/database.types";
import { calculateWinRate } from "@/utils/users";
import { CARD_ORIGIN } from "@/types/constants";

const TEST_USER_UUID = "550e8400-e29b-41d4-a716-446655440000";

const mockUser: UserProfile = {
  id: TEST_USER_UUID,
  email: "test@example.com",
  display_name: "Test User",
  avatar_url: "https://example.com/avatar.jpg",
  statistics: {
    wins: 10,
    losses: 5,
    total_games: 15,
    longest_win_streak: 3,
    longest_loss_streak: 2,
  },
  created_at: "2024-01-01T00:00:00Z",
  updated_at: "2024-01-01T00:00:00Z",
  owned_origins: null,
  excluded_card_ids: [],
};

const createMockContext = (overrides = {}) => ({
  session: {
    user: {
      id: TEST_USER_UUID,
      email: "test@example.com",
    },
  },
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn(() => ({
            data: mockUser,
            error: null,
          })),
        })),
      })),
    })),
  },
  ...overrides,
});

describe("usersRouter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getCurrentUser", () => {
    it("should return current user profile", async () => {
      const ctx = createMockContext() as any;
      const caller = usersRouter.createCaller(ctx);

      const result = await caller.getCurrentUser();

      expect(result).toEqual(mockUser);
      expect(ctx.supabase.from).toHaveBeenCalledWith("users");
    });

    it("should throw error if user not found", async () => {
      const ctx = createMockContext({
        supabase: {
          from: vi.fn(() => ({
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn(() => ({
                  data: null,
                  error: { message: "Not found" },
                })),
              })),
            })),
          })),
        },
      }) as any;
      const caller = usersRouter.createCaller(ctx);

      await expect(caller.getCurrentUser()).rejects.toThrow();
    });
  });

  describe("getUserById", () => {
    it("should return user by ID", async () => {
      const ctx = createMockContext() as any;
      const caller = usersRouter.createCaller(ctx);

      const result = await caller.getUserById({ userId: TEST_USER_UUID });

      expect(result).toBeDefined();
    });
  });

  describe("searchUsers", () => {
    it("should search users by query", async () => {
      const mockSearchResults = [
        {
          id: "user-1",
          display_name: "User One",
          avatar_url: "",
        },
        {
          id: "user-2",
          display_name: "User Two",
          avatar_url: "",
        },
      ];

      const ctx = createMockContext({
        supabase: {
          from: vi.fn(() => ({
            select: vi.fn(() => ({
              ilike: vi.fn(() => ({
                neq: vi.fn(() => ({
                  neq: vi.fn(() => ({
                    limit: vi.fn(() => ({
                      data: mockSearchResults,
                      error: null,
                    })),
                  })),
                })),
              })),
            })),
          })),
        },
      }) as any;
      const caller = usersRouter.createCaller(ctx);

      const result = await caller.searchUsers({ query: "user", limit: 10 });

      expect(result).toEqual(mockSearchResults);
      expect(result).toHaveLength(2);
    });
  });

  describe("updateProfile", () => {
    it("should update user profile", async () => {
      const updatedUser = {
        ...mockUser,
        display_name: "Updated Name",
      };

      const ctx = createMockContext({
        supabase: {
          from: vi.fn(() => ({
            update: vi.fn(() => ({
              eq: vi.fn(() => ({
                select: vi.fn(() => ({
                  single: vi.fn(() => ({
                    data: updatedUser,
                    error: null,
                  })),
                })),
              })),
            })),
          })),
        },
      }) as any;
      const caller = usersRouter.createCaller(ctx);

      const result = await caller.updateProfile({
        display_name: "Updated Name",
      });

      expect(result.display_name).toBe("Updated Name");
    });

    describe("owned_origins", () => {
      const createUpdateContext = () => {
        const eq = vi.fn(() => ({
          select: vi.fn(() => ({ single: vi.fn(() => ({ data: mockUser, error: null })) })),
        }));
        const update = vi.fn(() => ({ eq }));
        const ctx = createMockContext({ supabase: { from: vi.fn(() => ({ update })) } }) as any;
        return { ctx, update, eq };
      };

      it("saves the collection on the signed-in user's row, without duplicates", async () => {
        const { ctx, update, eq } = createUpdateContext();

        await usersRouter.createCaller(ctx).updateProfile({
          owned_origins: [CARD_ORIGIN.COR, CARD_ORIGIN.COR, CARD_ORIGIN.POS],
        });

        expect(update).toHaveBeenCalledWith({ owned_origins: [CARD_ORIGIN.COR, CARD_ORIGIN.POS] });
        expect(eq).toHaveBeenCalledWith("id", TEST_USER_UUID);
      });

      it("requires at least one origin", async () => {
        const { ctx, update } = createUpdateContext();

        await expect(
          usersRouter.createCaller(ctx).updateProfile({ owned_origins: [] })
        ).rejects.toMatchObject({ code: "BAD_REQUEST" });
        expect(update).not.toHaveBeenCalled();
      });

      it("rejects unknown origins", async () => {
        const { ctx } = createUpdateContext();

        await expect(
          usersRouter.createCaller(ctx).updateProfile({ owned_origins: ["NOPE"] as any })
        ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      });

      it("rejects anonymous callers", async () => {
        const { ctx, update } = createUpdateContext();

        await expect(
          usersRouter
            .createCaller({ ...ctx, session: null })
            .updateProfile({ owned_origins: [CARD_ORIGIN.COR] })
        ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
        expect(update).not.toHaveBeenCalled();
      });
    });
  });

  describe("updateStatistics", () => {
    it("should update user statistics", async () => {
      const ctx = createMockContext({
        supabase: {
          from: vi.fn(() => ({
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn(() => ({
                  data: { statistics: mockUser.statistics },
                  error: null,
                })),
              })),
            })),
            update: vi.fn(() => ({
              eq: vi.fn(() => ({
                select: vi.fn(() => ({
                  single: vi.fn(() => ({
                    data: mockUser,
                    error: null,
                  })),
                })),
              })),
            })),
          })),
        },
      }) as any;
      const caller = usersRouter.createCaller(ctx);

      const result = await caller.updateStatistics({
        wins: 15,
      });

      expect(result).toBeDefined();
    });
  });

  describe("incrementWin", () => {
    it("should increment win count and update statistics", async () => {
      const ctx = createMockContext({
        supabase: {
          from: vi.fn(() => ({
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn(() => ({
                  data: { statistics: mockUser.statistics },
                  error: null,
                })),
              })),
            })),
            update: vi.fn(() => ({
              eq: vi.fn(() => ({
                select: vi.fn(() => ({
                  single: vi.fn(() => ({
                    data: {
                      ...mockUser,
                      statistics: {
                        ...mockUser.statistics,
                        wins: 11,
                        total_games: 16,
                      },
                    },
                    error: null,
                  })),
                })),
              })),
            })),
          })),
        },
      }) as any;
      const caller = usersRouter.createCaller(ctx);

      const result = await caller.incrementWin();

      expect(result.statistics.wins).toBeGreaterThan(mockUser.statistics.wins);
    });
  });

  describe("incrementLoss", () => {
    it("should increment loss count and update statistics", async () => {
      const ctx = createMockContext({
        supabase: {
          from: vi.fn(() => ({
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn(() => ({
                  data: { statistics: mockUser.statistics },
                  error: null,
                })),
              })),
            })),
            update: vi.fn(() => ({
              eq: vi.fn(() => ({
                select: vi.fn(() => ({
                  single: vi.fn(() => ({
                    data: {
                      ...mockUser,
                      statistics: {
                        ...mockUser.statistics,
                        losses: 6,
                        total_games: 16,
                      },
                    },
                    error: null,
                  })),
                })),
              })),
            })),
          })),
        },
      }) as any;
      const caller = usersRouter.createCaller(ctx);

      const result = await caller.incrementLoss();

      expect(result.statistics.losses).toBeGreaterThan(
        mockUser.statistics.losses
      );
    });
  });

  describe("getLeaderboard", () => {
    it("should return leaderboard sorted by win rate", async () => {
      const mockLeaderboard = [
        {
          id: "user-1",
          display_name: "Top Player",
          avatar_url: "",
          statistics: {
            wins: 50,
            losses: 10,
            total_games: 60,
            longest_win_streak: 10,
            longest_loss_streak: 2,
          },
        },
        {
          id: "user-2",
          display_name: "Second Player",
          avatar_url: "",
          statistics: {
            wins: 30,
            losses: 20,
            total_games: 50,
            longest_win_streak: 5,
            longest_loss_streak: 3,
          },
        },
      ];

      const ctx = createMockContext({
        supabase: {
          from: vi.fn(() => ({
            select: vi.fn(() => ({
              neq: vi.fn(() => ({
                data: mockLeaderboard,
                error: null,
              })),
            })),
          })),
        },
      }) as any;
      const caller = usersRouter.createCaller(ctx);

      const result = await caller.getLeaderboard({ limit: 10, minGames: 5 });

      expect(result).toEqual(mockLeaderboard);
      expect(
        calculateWinRate(
          result[0]?.statistics.wins ?? 0,
          result[0]?.statistics.total_games ?? 0
        )
      ).toBeGreaterThan(
        calculateWinRate(
          result[1]?.statistics.wins ?? 0,
          result[1]?.statistics.total_games ?? 0
        )
      );
    });

    it("should filter users below minGames threshold", async () => {
      const mockLeaderboard = [
        {
          id: "user-1",
          display_name: "Qualified Player",
          avatar_url: "",
          statistics: {
            wins: 10,
            losses: 0,
            total_games: 10,
            longest_win_streak: 5,
            longest_loss_streak: 0,
          },
        },
        {
          id: "user-2",
          display_name: "New Player",
          avatar_url: "",
          statistics: {
            wins: 1,
            losses: 1,
            total_games: 2,
            longest_win_streak: 1,
            longest_loss_streak: 1,
          },
        },
      ];

      const ctx = createMockContext({
        supabase: {
          from: vi.fn(() => ({
            select: vi.fn(() => ({
              neq: vi.fn(() => ({
                data: mockLeaderboard,
                error: null,
              })),
            })),
          })),
        },
      }) as any;
      const caller = usersRouter.createCaller(ctx);

      const result = await caller.getLeaderboard({ limit: 10, minGames: 5 });

      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe("user-1");
    });
  });

});


describe("usersRouter ban lists", () => {
  const FRIEND_UUID = "6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b";
  const STRANGER_UUID = "7a2b3c4d-5e6f-4a1b-8c9d-0e1f2a3b4c5d";
  const CARD_UUID = "8b3c4d5e-6f7a-4b2c-9d0e-1f2a3b4c5d6e";

  const createBanListContext = (rows: Array<Pick<UserProfile, "id" | "display_name" | "excluded_card_ids">>) => {
    const friendshipsQuery = vi.fn(() => ({
      or: vi.fn(() => ({
        eq: vi.fn(() => ({
          data: [{ user_id: TEST_USER_UUID, friend_id: FRIEND_UUID, status: "accepted" }],
          error: null,
        })),
      })),
    }));
    const usersIn = vi.fn(() => ({ data: rows, error: null }));
    const from = vi.fn((table: string) =>
      table === "friendships"
        ? { select: friendshipsQuery }
        : { select: vi.fn(() => ({ in: usersIn })) }
    );
    return { ctx: createMockContext({ supabase: { from } }) as any, from, usersIn };
  };

  it("returns the caller's own list without checking friendships", async () => {
    const { ctx, from } = createBanListContext([
      { id: TEST_USER_UUID, display_name: "Me", excluded_card_ids: [CARD_UUID] },
    ]);

    const result = await usersRouter.createCaller(ctx).getBanLists({ user_ids: [TEST_USER_UUID] });

    expect(result).toEqual([{ user_id: TEST_USER_UUID, display_name: "Me", excluded_card_ids: [CARD_UUID] }]);
    expect(from).not.toHaveBeenCalledWith("friendships");
  });

  it("returns friends' lists in the requested order", async () => {
    const { ctx } = createBanListContext([
      { id: TEST_USER_UUID, display_name: "Me", excluded_card_ids: [] },
      { id: FRIEND_UUID, display_name: "Anya", excluded_card_ids: [CARD_UUID] },
    ]);

    const result = await usersRouter
      .createCaller(ctx)
      .getBanLists({ user_ids: [FRIEND_UUID, TEST_USER_UUID] });

    expect(result.map((list) => list.display_name)).toEqual(["Anya", "Me"]);
  });

  it("forbids reading someone who isn't a friend", async () => {
    const { ctx, usersIn } = createBanListContext([]);

    await expect(
      usersRouter.createCaller(ctx).getBanLists({ user_ids: [FRIEND_UUID, STRANGER_UUID] })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(usersIn).not.toHaveBeenCalled();
  });

  it("rejects anonymous callers", async () => {
    const { ctx } = createBanListContext([]);

    await expect(
      usersRouter.createCaller({ ...ctx, session: null }).getBanLists({ user_ids: [TEST_USER_UUID] })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("saves the caller's own ban list without duplicates and rejects non-uuid ids", async () => {
    const eq = vi.fn(() => ({
      select: vi.fn(() => ({ single: vi.fn(() => ({ data: mockUser, error: null })) })),
    }));
    const update = vi.fn(() => ({ eq }));
    const ctx = createMockContext({ supabase: { from: vi.fn(() => ({ update })) } }) as any;
    const caller = usersRouter.createCaller(ctx);

    await caller.updateProfile({ excluded_card_ids: [CARD_UUID, CARD_UUID] });

    expect(update).toHaveBeenCalledWith({ excluded_card_ids: [CARD_UUID] });
    expect(eq).toHaveBeenCalledWith("id", TEST_USER_UUID);
    await expect(caller.updateProfile({ excluded_card_ids: ["not-a-uuid"] })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });
});
