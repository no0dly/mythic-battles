import { describe, expect, it } from "vitest";
import { BAN_MODE, CARD_ORIGIN, CARD_TYPES } from "@/types/constants";
import type { Card } from "@/types/database.types";
import {
  buildBanList,
  groupDraftableUnitsByOrigin,
  isDraftableUnit,
  type PlayerBanList,
} from "../banList";

const card = (id: string, overrides: Partial<Card> = {}): Card => ({
  id,
  unit_name: id,
  unit_type: CARD_TYPES.MONSTER,
  cost: 2,
  amount_of_card_activations: 1,
  strategic_value: 1,
  talents: [],
  class: [],
  origin: CARD_ORIGIN.POS,
  image_url: "",
  extra: null,
  created_at: "",
  updated_at: "",
  ...overrides,
});

const anya: PlayerBanList = { user_id: "a", display_name: "Anya", excluded_card_ids: ["medusa", "hydra"] };
const boris: PlayerBanList = { user_id: "b", display_name: "Boris", excluded_card_ids: ["medusa", "minotaur"] };

describe("isDraftableUnit", () => {
  it("excludes free cards, Art of War and companions", () => {
    expect(isDraftableUnit(card("unit"))).toBe(true);
    expect(isDraftableUnit(card("free", { cost: 0 }))).toBe(false);
    expect(isDraftableUnit(card("aow", { unit_type: CARD_TYPES.ART_OF_WAR }))).toBe(false);
    expect(isDraftableUnit(card("companion", { extra: { dependOn: "unit" } }))).toBe(false);
  });
});

describe("groupDraftableUnitsByOrigin", () => {
  it("groups draftable units and skips cards without an origin", () => {
    const grouped = groupDraftableUnitsByOrigin([
      card("pos-1"),
      card("cor-1", { origin: CARD_ORIGIN.COR }),
      card("no-origin", { origin: null }),
      card("free", { cost: 0 }),
    ]);

    expect(grouped.get(CARD_ORIGIN.POS)?.map((unit) => unit.id)).toEqual(["pos-1"]);
    expect(grouped.get(CARD_ORIGIN.COR)?.map((unit) => unit.id)).toEqual(["cor-1"]);
    expect(grouped.size).toBe(2);
  });
});

describe("buildBanList", () => {
  it("uses only the creator's list in mine mode", () => {
    expect(buildBanList(BAN_MODE.MINE, [anya, boris])).toEqual({
      excludedCardIds: ["medusa", "hydra"],
      sources: { medusa: ["Anya"], hydra: ["Anya"] },
    });
  });

  it("unions every list in combined mode and records whose list each unit came from", () => {
    expect(buildBanList(BAN_MODE.COMBINED, [anya, boris])).toEqual({
      excludedCardIds: ["medusa", "hydra", "minotaur"],
      sources: { medusa: ["Anya", "Boris"], hydra: ["Anya"], minotaur: ["Boris"] },
    });
  });

  it("is empty in none mode", () => {
    expect(buildBanList(BAN_MODE.NONE, [anya, boris])).toEqual({ excludedCardIds: [], sources: {} });
  });
});
