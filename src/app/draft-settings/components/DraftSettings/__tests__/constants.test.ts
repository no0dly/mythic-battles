import { describe, expect, it } from "vitest";
import { BAN_MODE, DRAFT_POOL_ERROR, GAME_MODE } from "@/types/constants";
import {
  getDraftCreationErrorMessage,
  getDraftSettingsSchema,
  rulebookDraftSequenceForMode,
} from "../constants";

const t = (key: string) => `t:${key}`;

describe("getDraftCreationErrorMessage", () => {
  it("translates the not-enough-units error", () => {
    expect(
      getDraftCreationErrorMessage(t, "errorCreatingSession", DRAFT_POOL_ERROR.NOT_ENOUGH_UNITS)
    ).toBe("t:collectionNotEnoughUnits");
  });

  it("keeps other errors with the fallback prefix", () => {
    expect(getDraftCreationErrorMessage(t, "errorCreatingGame", "Session not found")).toBe(
      "t:errorCreatingGame: Session not found"
    );
  });
});

describe("getDraftSettingsSchema rulebook_draft_sequence", () => {
  const base = {
    opponentId: "friend-1",
    opponentIds: [],
    user_allowed_points: 18,
    draft_size: 40,
    gods_amount: 4,
    titans_amount: 2,
    troop_attachment_amount: 4,
    origins: ["all" as const],
    maps: ["all"],
    ban_mode: BAN_MODE.NONE,
    excluded_card_ids: [],
    rulebook_draft_sequence: true,
  };

  it("accepts the flag for 1v1", () => {
    const parsed = getDraftSettingsSchema(t).parse({
      ...base,
      mode: GAME_MODE.ONE_VS_ONE,
    });
    expect(parsed.rulebook_draft_sequence).toBe(true);
  });

  it("still parses the flag when mode is multiplayer (UI clears it on switch)", () => {
    const parsed = getDraftSettingsSchema(t).parse({
      ...base,
      mode: GAME_MODE.FFA3,
      opponentId: "",
      opponentIds: ["a", "b"],
      rulebook_draft_sequence: false,
    });
    expect(parsed.rulebook_draft_sequence).toBe(false);
  });

  it("clears the flag when leaving 1v1", () => {
    expect(rulebookDraftSequenceForMode(GAME_MODE.ONE_VS_ONE, true)).toBe(true);
    expect(rulebookDraftSequenceForMode(GAME_MODE.FFA3, true)).toBe(false);
    expect(rulebookDraftSequenceForMode(GAME_MODE.TEAM_2V2, true)).toBe(false);
  });
});
