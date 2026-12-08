import { describe, expect, it } from "vitest";
import { ALL_CARD_ORIGINS, ALL_VALUE, CARD_ORIGIN } from "@/types/constants";
import type { UserCollection } from "@/types/database.types";
import {
  fitSelectionToOrigins,
  getAvailableOrigins,
  getOwnedOrigins,
  isSameSelection,
} from "../origins";

const OWNED = [CARD_ORIGIN.COR, CARD_ORIGIN.POS];

const collection = (owned_origins: UserCollection["owned_origins"]): UserCollection => ({
  user_id: "user-1",
  owned_origins,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
});

describe("getOwnedOrigins", () => {
  it("treats a user without a collection as owning every expansion", () => {
    expect(getOwnedOrigins(null)).toEqual(ALL_CARD_ORIGINS);
    expect(getOwnedOrigins(undefined)).toEqual(ALL_CARD_ORIGINS);
  });

  it("returns the saved origins in display order", () => {
    expect(getOwnedOrigins(collection([CARD_ORIGIN.POS, CARD_ORIGIN.COR]))).toEqual([
      CARD_ORIGIN.COR,
      CARD_ORIGIN.POS,
    ]);
  });
});

describe("getAvailableOrigins", () => {
  it("lists only owned origins by default", () => {
    expect(getAvailableOrigins(OWNED, false)).toEqual(OWNED);
  });

  it("lists every origin when show all is on", () => {
    expect(getAvailableOrigins(OWNED, true)).toEqual(ALL_CARD_ORIGINS);
  });

  it("lists every origin for a user who owns everything, whatever the toggle", () => {
    expect(getAvailableOrigins(ALL_CARD_ORIGINS, false)).toEqual(ALL_CARD_ORIGINS);
  });
});

describe("fitSelectionToOrigins", () => {
  it("keeps 'all' when every origin is available", () => {
    expect(fitSelectionToOrigins([ALL_VALUE], ALL_CARD_ORIGINS)).toEqual([ALL_VALUE]);
  });

  it("sends explicit origins instead of 'all' when some are unavailable", () => {
    expect(fitSelectionToOrigins([ALL_VALUE], OWNED)).toEqual(OWNED);
  });

  it("drops origins that are no longer available", () => {
    expect(fitSelectionToOrigins([CARD_ORIGIN.COR, CARD_ORIGIN.ASG], OWNED)).toEqual([
      CARD_ORIGIN.COR,
    ]);
  });

  it("falls back to every available origin when nothing is left", () => {
    expect(fitSelectionToOrigins([CARD_ORIGIN.ASG], OWNED)).toEqual(OWNED);
  });

  it("keeps an explicit selection when show all is turned on", () => {
    expect(fitSelectionToOrigins(OWNED, ALL_CARD_ORIGINS)).toEqual(OWNED);
  });
});

describe("isSameSelection", () => {
  it("ignores order", () => {
    expect(isSameSelection([CARD_ORIGIN.COR, CARD_ORIGIN.POS], [CARD_ORIGIN.POS, CARD_ORIGIN.COR])).toBe(true);
  });

  it("detects a different selection", () => {
    expect(isSameSelection([CARD_ORIGIN.COR], [CARD_ORIGIN.COR, CARD_ORIGIN.POS])).toBe(false);
  });
});
