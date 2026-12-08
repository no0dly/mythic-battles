/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from "vitest";
import { sessionsRouter } from "../sessions";
import { BAN_MODE } from "@/types/constants";

const CREATOR_ID = "00000000-0000-0000-0000-000000000011";
const OPPONENT_ID = "00000000-0000-0000-0000-000000000022";
const SESSION_ID = "20000000-0000-0000-0000-000000000000";
const BANNED_ID = "30000000-0000-0000-0000-000000000001";

describe("sessionsRouter.createWithDraft", () => {
  it("saves the ban list and its mode in the first game's draft settings", async () => {
    let insertedGame: any;
    const from = vi.fn((table: string) => {
      switch (table) {
        case "users":
          return {
            select: vi.fn(() => ({ in: vi.fn(async () => ({ data: [{ id: OPPONENT_ID }], error: null })) })),
          };
        case "sessions":
          return {
            insert: vi.fn(() => ({
              select: vi.fn(() => ({
                single: vi.fn(async () => ({ data: { id: SESSION_ID }, error: null })),
              })),
            })),
          };
        case "games":
          return {
            insert: vi.fn((payload: unknown) => {
              insertedGame = payload;
              return {
                select: vi.fn(() => ({
                  single: vi.fn(async () => ({ data: null, error: { message: "stop here" } })),
                })),
              };
            }),
          };
        default:
          throw new Error(`Unexpected table ${table}`);
      }
    });
    const caller = sessionsRouter.createCaller({
      session: { user: { id: CREATOR_ID } },
      supabase: { from },
      headers: new Headers(),
    } as any);

    await expect(
      caller.createWithDraft({
        opponentId: OPPONENT_ID,
        excluded_card_ids: [BANNED_ID],
        ban_mode: BAN_MODE.MINE,
      })
    ).rejects.toMatchObject({ message: "Failed to create game" });

    expect(insertedGame.draft_settings).toMatchObject({
      excluded_card_ids: [BANNED_ID],
      ban_mode: BAN_MODE.MINE,
    });
  });
});
