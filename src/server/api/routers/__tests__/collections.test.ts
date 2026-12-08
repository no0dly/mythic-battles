/* eslint-disable @typescript-eslint/no-explicit-any -- the Supabase client is mocked loosely */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { collectionsRouter } from "../collections";
import { CARD_ORIGIN } from "@/types/constants";

const USER_ID = "550e8400-e29b-41d4-a716-446655440000";

const savedRow = {
  user_id: USER_ID,
  owned_origins: [CARD_ORIGIN.COR],
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

function createContext(result: { data: unknown; error: unknown } = { data: savedRow, error: null }) {
  const eq = vi.fn(() => ({ maybeSingle: vi.fn(async () => result) }));
  const select = vi.fn(() => ({ eq, single: vi.fn(async () => result) }));
  const upsert = vi.fn(() => ({ select }));
  const from = vi.fn(() => ({ select, upsert }));

  return {
    ctx: { session: { user: { id: USER_ID } }, supabase: { from } } as any,
    from,
    eq,
    upsert,
  };
}

describe("collectionsRouter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("get", () => {
    it("reads only the signed-in user's collection", async () => {
      const { ctx, from, eq } = createContext();

      const result = await collectionsRouter.createCaller(ctx).get();

      expect(from).toHaveBeenCalledWith("user_collections");
      expect(eq).toHaveBeenCalledWith("user_id", USER_ID);
      expect(result).toEqual(savedRow);
    });

    it("returns null when the user never saved a collection", async () => {
      const { ctx } = createContext({ data: null, error: null });

      await expect(collectionsRouter.createCaller(ctx).get()).resolves.toBeNull();
    });

    it("fails when Supabase returns an error", async () => {
      const { ctx } = createContext({ data: null, error: { message: "boom" } });

      await expect(collectionsRouter.createCaller(ctx).get()).rejects.toMatchObject({
        code: "INTERNAL_SERVER_ERROR",
      });
    });

    it("rejects anonymous callers", async () => {
      const { ctx } = createContext();

      await expect(
        collectionsRouter.createCaller({ ...ctx, session: null }).get()
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });
  });

  describe("update", () => {
    it("saves the collection for the signed-in user only, without duplicates", async () => {
      const { ctx, upsert } = createContext();

      await collectionsRouter.createCaller(ctx).update({
        owned_origins: [CARD_ORIGIN.COR, CARD_ORIGIN.COR, CARD_ORIGIN.POS],
      });

      expect(upsert).toHaveBeenCalledWith(
        { user_id: USER_ID, owned_origins: [CARD_ORIGIN.COR, CARD_ORIGIN.POS] },
        { onConflict: "user_id" }
      );
    });

    it("ignores a user id smuggled into the input", async () => {
      const { ctx, upsert } = createContext();

      await collectionsRouter.createCaller(ctx).update({
        owned_origins: [CARD_ORIGIN.COR],
        user_id: "11111111-1111-1111-1111-111111111111",
      } as any);

      expect(upsert).toHaveBeenCalledWith(
        expect.objectContaining({ user_id: USER_ID }),
        expect.anything()
      );
    });

    it("requires at least one origin", async () => {
      const { ctx, upsert } = createContext();

      await expect(
        collectionsRouter.createCaller(ctx).update({ owned_origins: [] })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(upsert).not.toHaveBeenCalled();
    });

    it("rejects unknown origins", async () => {
      const { ctx } = createContext();

      await expect(
        collectionsRouter.createCaller(ctx).update({ owned_origins: ["NOPE"] as any })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });

    it("rejects anonymous callers", async () => {
      const { ctx, upsert } = createContext();

      await expect(
        collectionsRouter
          .createCaller({ ...ctx, session: null })
          .update({ owned_origins: [CARD_ORIGIN.COR] })
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      expect(upsert).not.toHaveBeenCalled();
    });
  });
});
