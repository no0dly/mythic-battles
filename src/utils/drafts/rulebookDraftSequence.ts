import type { Card, DraftPick } from "@/types/database.types";
import type { CardPickRestrictions } from "./cardPickRestrictions";

/** Local literals keep this module free of `@/types/constants` value imports. */
const GOD = "god";
const TITAN = "titan";
const ART_OF_WAR = "art_of_war";
const HERO = "hero";
const MONSTER = "monster";
const TROOP = "troop";
/** Matches UNIT_TYPES — helpers (AoW, troop_attachment) are excluded. */
const UNIT_TYPES = new Set([HERO, MONSTER, GOD, TITAN, TROOP]);

const isDivinity = (unitType: string): boolean =>
  unitType === GOD || unitType === TITAN;

const isUnitType = (unitType: string): boolean => UNIT_TYPES.has(unitType);

export const RULEBOOK_OPENING_STEP = {
  LEAD_DIVINITY: "lead_divinity",
  SECOND_DIVINITY: "second_divinity",
  SECOND_NON_DIVINITY: "second_non_divinity",
  COMPLETE: "complete",
} as const;

export type RulebookOpeningStep =
  (typeof RULEBOOK_OPENING_STEP)[keyof typeof RULEBOOK_OPENING_STEP];

/** Main pickCard selection — excludes auto companions and bringsWith overrides. */
export const isPrimaryDraftPick = (pick: DraftPick): boolean =>
  !pick.auto && pick.cost_override === undefined;

export const countPrimaryPicks = (picks: DraftPick[]): number =>
  picks.filter(isPrimaryDraftPick).length;

export const getRulebookOpeningStep = (picks: DraftPick[]): RulebookOpeningStep => {
  const primaryCount = countPrimaryPicks(picks);
  if (primaryCount === 0) return RULEBOOK_OPENING_STEP.LEAD_DIVINITY;
  if (primaryCount === 1) return RULEBOOK_OPENING_STEP.SECOND_DIVINITY;
  if (primaryCount === 2) return RULEBOOK_OPENING_STEP.SECOND_NON_DIVINITY;
  return RULEBOOK_OPENING_STEP.COMPLETE;
};

export const getRulebookLeadPlayerId = (
  draft: {
    player1_id: string;
    player2_id: string;
    current_turn_user_id: string;
  },
  picks: DraftPick[]
): string => {
  const firstPrimary = picks.find(isPrimaryDraftPick);
  return firstPrimary?.player_id ?? draft.current_turn_user_id;
};

export const getRulebookSecondPlayerId = (
  draft: { player1_id: string; player2_id: string },
  leadPlayerId: string
): string =>
  leadPlayerId === draft.player1_id ? draft.player2_id : draft.player1_id;

/**
 * After P2's opening divinity, keep their turn until the required non-divinity
 * primary pick exists. Every other rulebook step matches normal alternating.
 */
export const shouldHoldTurnForRulebookOpening = (picks: DraftPick[]): boolean =>
  getRulebookOpeningStep(picks) === RULEBOOK_OPENING_STEP.SECOND_NON_DIVINITY;

const pickedCardIdSet = (picks: DraftPick[]): Set<string> =>
  new Set(picks.map((pick) => pick.card_id));

/**
 * True while any unpicked pool card that is a unit (UNIT_TYPES) still costs 1 RP.
 * Troop attachments and Art of War itself do not keep AoW locked.
 */
export const hasUnpickedOneCostUnits = (
  availableCards: Pick<Card, "id" | "unit_type" | "cost">[],
  picks: DraftPick[]
): boolean => {
  const pickedIds = pickedCardIdSet(picks);
  return availableCards.some(
    (candidate) =>
      !pickedIds.has(candidate.id) &&
      isUnitType(candidate.unit_type) &&
      candidate.cost === 1
  );
};

export const isRulebookArtOfWarUnlocked = (
  availableCards: Pick<Card, "id" | "unit_type" | "cost">[],
  picks: DraftPick[]
): boolean => !hasUnpickedOneCostUnits(availableCards, picks);

export const rulebookArtOfWarStatusHintKey = (
  availableCards: Pick<Card, "id" | "unit_type" | "cost">[],
  picks: DraftPick[]
): string | null => {
  if (!isRulebookArtOfWarUnlocked(availableCards, picks)) {
    return "rulebookArtOfWarLockedHint";
  }
  if (getRulebookOpeningStep(picks) !== RULEBOOK_OPENING_STEP.COMPLETE) {
    return null;
  }
  return "rulebookArtOfWarUnlockedHint";
};

const hasAffordableNonDivinity = (
  availableCards: Pick<Card, "id" | "unit_type" | "cost">[],
  pickedIds: Set<string>,
  remainingAfterDivinity: number,
  excludeCardIds: ReadonlySet<string>
): boolean =>
  availableCards.some((candidate) => {
    if (excludeCardIds.has(candidate.id)) return false;
    if (pickedIds.has(candidate.id) && candidate.unit_type !== ART_OF_WAR) {
      return false;
    }
    if (isDivinity(candidate.unit_type)) return false;
    return candidate.cost <= remainingAfterDivinity;
  });

export type RulebookOpeningPickOptions = {
  /**
   * Cards consumed with this divinity pick (e.g. bringsWith) that must not
   * count as the later required non-divinity primary pick.
   */
  excludeFromFollowUp?: string[];
};

/**
 * Opening-phase restrictions when rulebook draft sequence is on.
 * Returns canPick: true with no reason once the opening is complete.
 */
export const canPickRulebookOpeningCard = (
  card: Pick<Card, "id" | "unit_type" | "cost">,
  picks: DraftPick[],
  availableCards: Pick<Card, "id" | "unit_type" | "cost">[],
  remainingPoints: number,
  options?: RulebookOpeningPickOptions
): CardPickRestrictions => {
  if (
    card.unit_type === ART_OF_WAR &&
    !isRulebookArtOfWarUnlocked(availableCards, picks)
  ) {
    return { canPick: false, reason: "rulebookArtOfWarLocked" };
  }

  const step = getRulebookOpeningStep(picks);

  if (step === RULEBOOK_OPENING_STEP.COMPLETE) {
    return { canPick: true };
  }

  if (
    step === RULEBOOK_OPENING_STEP.LEAD_DIVINITY ||
    step === RULEBOOK_OPENING_STEP.SECOND_DIVINITY
  ) {
    if (!isDivinity(card.unit_type)) {
      return { canPick: false, reason: "rulebookMustPickDivinity" };
    }

    if (step === RULEBOOK_OPENING_STEP.SECOND_DIVINITY) {
      const remainingAfter = remainingPoints - card.cost;
      const excludeCardIds = new Set<string>([
        card.id,
        ...(options?.excludeFromFollowUp ?? []),
      ]);
      if (
        !hasAffordableNonDivinity(
          availableCards,
          pickedCardIdSet(picks),
          remainingAfter,
          excludeCardIds
        )
      ) {
        return { canPick: false, reason: "rulebookMustLeaveNonDivinityPick" };
      }
    }

    return { canPick: true };
  }

  if (isDivinity(card.unit_type)) {
    return { canPick: false, reason: "rulebookMustPickNonDivinity" };
  }

  return { canPick: true };
};

export const rulebookOpeningStepHintKey = (
  step: RulebookOpeningStep
): string | null => {
  switch (step) {
    case RULEBOOK_OPENING_STEP.LEAD_DIVINITY:
    case RULEBOOK_OPENING_STEP.SECOND_DIVINITY:
      return "rulebookOpeningPickDivinity";
    case RULEBOOK_OPENING_STEP.SECOND_NON_DIVINITY:
      return "rulebookOpeningPickNonDivinity";
    default:
      return null;
  }
};
