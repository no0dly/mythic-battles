import { api } from "@/trpc/client";
import type { Card } from "@/types/database.types";
import { groupDraftableUnitsByOrigin } from "@/utils/collections";

const selectUnits = (cards: Card[]) => ({
  unitsByOrigin: groupDraftableUnitsByOrigin(cards),
  cardsById: new Map(cards.map((card) => [card.id, card])),
});

/** Draftable units grouped by expansion, for the ban list pickers. */
export const useDraftableUnits = () => {
  const { data, isLoading, isError } = api.cards.list.useQuery(undefined, {
    select: selectUnits,
  });

  return {
    unitsByOrigin: data?.unitsByOrigin,
    cardsById: data?.cardsById,
    isLoading,
    isError,
  };
};
