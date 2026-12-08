import { describe, expect, it } from "vitest";
import { DRAFT_POOL_ERROR } from "@/types/constants";
import { getDraftCreationErrorMessage } from "../constants";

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
