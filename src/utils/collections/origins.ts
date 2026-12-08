import { ALL_CARD_ORIGINS, ALL_VALUE } from "@/types/constants";
import type { CardOrigin } from "@/types/database.types";

export type OriginSelection = (CardOrigin | typeof ALL_VALUE)[];

/** A user without a saved collection owns every expansion. */
export function getOwnedOrigins(savedOrigins: CardOrigin[] | null | undefined): CardOrigin[] {
  if (!savedOrigins) return ALL_CARD_ORIGINS;
  const owned = ALL_CARD_ORIGINS.filter((origin) => savedOrigins.includes(origin));
  return owned.length > 0 ? owned : ALL_CARD_ORIGINS;
}

export function getAvailableOrigins(owned: CardOrigin[], showAll: boolean): CardOrigin[] {
  return showAll || owned.length === ALL_CARD_ORIGINS.length ? ALL_CARD_ORIGINS : owned;
}

/**
 * Fits a selection to the available origins. "All" means every available origin, and it is sent
 * as explicit origins when some are unavailable, because the server reads "all" as every origin.
 */
export function fitSelectionToOrigins(
  selection: OriginSelection,
  available: CardOrigin[]
): OriginSelection {
  const everyAvailable: OriginSelection =
    available.length === ALL_CARD_ORIGINS.length ? [ALL_VALUE] : [...available];

  if (selection.includes(ALL_VALUE)) return everyAvailable;

  const kept = selection.filter((origin) => available.includes(origin as CardOrigin));
  return kept.length > 0 ? kept : everyAvailable;
}

export function isSameSelection(a: OriginSelection, b: OriginSelection): boolean {
  return a.length === b.length && a.every((origin) => b.includes(origin));
}
