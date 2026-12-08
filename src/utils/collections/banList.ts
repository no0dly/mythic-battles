import { BAN_MODE, CARD_TYPES } from "@/types/constants";
import type { BanMode, Card, CardOrigin } from "@/types/database.types";

export type PlayerBanList = {
  user_id: string;
  display_name: string;
  excluded_card_ids: string[];
};

export type BanListResult = {
  excludedCardIds: string[];
  /** card id -> display names of the players whose saved list bans it */
  sources: Record<string, string[]>;
};

/**
 * Units a draft pool can contain: the generator's filter. Companion cards (`dependOn`)
 * only join a draft with their parent, so banning the parent bans them too.
 */
export function isDraftableUnit(card: Pick<Card, "cost" | "unit_type" | "extra">): boolean {
  return card.cost > 0 && card.unit_type !== CARD_TYPES.ART_OF_WAR && !card.extra?.dependOn;
}

export function groupDraftableUnitsByOrigin(cards: Card[]): Map<CardOrigin, Card[]> {
  const byOrigin = new Map<CardOrigin, Card[]>();
  for (const card of cards) {
    if (!card.origin || !isDraftableUnit(card)) continue;
    const units = byOrigin.get(card.origin) ?? [];
    units.push(card);
    byOrigin.set(card.origin, units);
  }
  return byOrigin;
}

/**
 * The ban list a draft starts from. `mine` uses the creator's list, `combined` the union of every
 * participant's list, and `none` nothing. `lists` holds the creator first.
 */
export function buildBanList(mode: BanMode, lists: PlayerBanList[]): BanListResult {
  const used = mode === BAN_MODE.NONE ? [] : mode === BAN_MODE.MINE ? lists.slice(0, 1) : lists;
  const sources: Record<string, string[]> = {};
  for (const list of used) {
    for (const id of list.excluded_card_ids) {
      (sources[id] ??= []).push(list.display_name);
    }
  }
  return { excludedCardIds: Object.keys(sources), sources };
}
