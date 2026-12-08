import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { CARD_ORIGIN, CARD_TYPES } from "@/types/constants";
import type { Card } from "@/types/database.types";
import { useDraftableUnits } from "../useDraftableUnits";

let mockResult: { data: unknown; isLoading: boolean; isError: boolean };

vi.mock("@/trpc/client", () => ({
  api: {
    cards: {
      list: {
        useQuery: (_input: unknown, opts: { select: (data: unknown) => unknown }) => ({
          ...mockResult,
          data: mockResult.data === undefined ? undefined : opts.select(mockResult.data),
        }),
      },
    },
  },
}));

const card = (overrides: Partial<Card>): Card => ({
  id: "card",
  unit_name: "Card",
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

describe("useDraftableUnits", () => {
  it("returns nothing while the cards load", () => {
    mockResult = { data: undefined, isLoading: true, isError: false };

    expect(renderHook(() => useDraftableUnits()).result.current).toEqual({
      unitsByOrigin: undefined,
      cardsById: undefined,
      isLoading: true,
      isError: false,
    });
  });

  it("groups only draftable units by expansion and indexes every card by id", () => {
    const medusa = card({ id: "medusa", unit_name: "Medusa" });
    const companion = card({ id: "companion", cost: 0, extra: { dependOn: "medusa" } });
    const artOfWar = card({ id: "aow", unit_type: CARD_TYPES.ART_OF_WAR });
    mockResult = { data: [medusa, companion, artOfWar], isLoading: false, isError: false };

    const { unitsByOrigin, cardsById } = renderHook(() => useDraftableUnits()).result.current;

    expect(unitsByOrigin?.get(CARD_ORIGIN.POS)).toEqual([medusa]);
    expect(cardsById?.get("companion")).toBe(companion);
  });
});
