import { describe, expect, it } from "vitest";
import type { Card, DraftPick } from "@/types/database.types";
import { CARD_TYPES } from "@/types/constants";
import {
  RULEBOOK_OPENING_STEP,
  canPickRulebookOpeningCard,
  hasUnpickedOneCostUnits,
  isRulebookArtOfWarUnlocked,
  rulebookArtOfWarStatusHintKey,
  countPrimaryPicks,
  getRulebookLeadPlayerId,
  getRulebookOpeningStep,
  isPrimaryDraftPick,
  shouldHoldTurnForRulebookOpening,
} from "../rulebookDraftSequence";

const pick = (
  overrides: Partial<DraftPick> & Pick<DraftPick, "card_id" | "player_id" | "pick_number">
): DraftPick => ({
  timestamp: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

const card = (
  overrides: Partial<Card> & Pick<Card, "id" | "unit_type" | "cost">
): Card =>
  ({
    unit_name: "Test",
    amount_of_card_activations: 0,
    strategic_value: 1,
    talents: [],
    class: null,
    image_url: null,
    origin: null,
    extra: null,
    created_at: null,
    updated_at: null,
    ...overrides,
  }) as Card;

describe("isPrimaryDraftPick", () => {
  it("treats a normal pick as primary", () => {
    expect(
      isPrimaryDraftPick(pick({ card_id: "c1", player_id: "p1", pick_number: 1 }))
    ).toBe(true);
  });

  it("excludes auto companions and bringsWith overrides", () => {
    expect(
      isPrimaryDraftPick(
        pick({ card_id: "c2", player_id: "p1", pick_number: 2, auto: true })
      )
    ).toBe(false);
    expect(
      isPrimaryDraftPick(
        pick({
          card_id: "c3",
          player_id: "p1",
          pick_number: 3,
          cost_override: 1,
        })
      )
    ).toBe(false);
  });
});

describe("getRulebookOpeningStep", () => {
  it("advances only on primary picks", () => {
    const leadDivinity = pick({
      card_id: "g1",
      player_id: "lead",
      pick_number: 1,
    });
    const secondDivinity = pick({
      card_id: "g2",
      player_id: "second",
      pick_number: 2,
    });
    const companion = pick({
      card_id: "ta1",
      player_id: "second",
      pick_number: 3,
      auto: true,
    });
    const bringsWith = pick({
      card_id: "bw1",
      player_id: "second",
      pick_number: 4,
      cost_override: 1,
    });
    const secondUnit = pick({
      card_id: "h1",
      player_id: "second",
      pick_number: 5,
    });

    expect(getRulebookOpeningStep([])).toBe(RULEBOOK_OPENING_STEP.LEAD_DIVINITY);
    expect(getRulebookOpeningStep([leadDivinity])).toBe(
      RULEBOOK_OPENING_STEP.SECOND_DIVINITY
    );
    expect(
      getRulebookOpeningStep([leadDivinity, secondDivinity, companion, bringsWith])
    ).toBe(RULEBOOK_OPENING_STEP.SECOND_NON_DIVINITY);
    expect(
      countPrimaryPicks([leadDivinity, secondDivinity, companion, bringsWith])
    ).toBe(2);
    expect(
      getRulebookOpeningStep([
        leadDivinity,
        secondDivinity,
        companion,
        bringsWith,
        secondUnit,
      ])
    ).toBe(RULEBOOK_OPENING_STEP.COMPLETE);
  });
});

describe("shouldHoldTurnForRulebookOpening", () => {
  it("holds after second divinity even when companion/bringsWith were added", () => {
    const picks = [
      pick({ card_id: "g1", player_id: "lead", pick_number: 1 }),
      pick({ card_id: "g2", player_id: "second", pick_number: 2 }),
      pick({ card_id: "ta1", player_id: "second", pick_number: 3, auto: true }),
      pick({
        card_id: "bw1",
        player_id: "second",
        pick_number: 4,
        cost_override: 1,
      }),
    ];
    expect(shouldHoldTurnForRulebookOpening(picks)).toBe(true);
  });

  it("releases after the required non-divinity primary pick", () => {
    const picks = [
      pick({ card_id: "g1", player_id: "lead", pick_number: 1 }),
      pick({ card_id: "g2", player_id: "second", pick_number: 2 }),
      pick({ card_id: "h1", player_id: "second", pick_number: 3 }),
    ];
    expect(shouldHoldTurnForRulebookOpening(picks)).toBe(false);
  });
});

describe("getRulebookLeadPlayerId", () => {
  it("uses the first primary pick when present", () => {
    expect(
      getRulebookLeadPlayerId(
        {
          player1_id: "p1",
          player2_id: "p2",
          current_turn_user_id: "p2",
        },
        [pick({ card_id: "g1", player_id: "p1", pick_number: 1 })]
      )
    ).toBe("p1");
  });

  it("falls back to current turn before any primary pick", () => {
    expect(
      getRulebookLeadPlayerId(
        {
          player1_id: "p1",
          player2_id: "p2",
          current_turn_user_id: "p2",
        },
        []
      )
    ).toBe("p2");
  });
});

describe("canPickRulebookOpeningCard", () => {
  const god = card({ id: "g1", unit_type: CARD_TYPES.GOD, cost: 6 });
  const titan = card({ id: "t1", unit_type: CARD_TYPES.TITAN, cost: 8 });
  const hero = card({ id: "h1", unit_type: CARD_TYPES.HERO, cost: 4 });
  const cheapHero = card({ id: "h2", unit_type: CARD_TYPES.HERO, cost: 1 });
  const pool = [god, titan, hero, cheapHero];

  it("requires a divinity for the lead opening pick", () => {
    const result = canPickRulebookOpeningCard(hero, [], pool, 18);
    expect(result.canPick).toBe(false);
    expect(result.reason).toBe("rulebookMustPickDivinity");
    expect(canPickRulebookOpeningCard(god, [], pool, 18).canPick).toBe(true);
  });

  it("requires a divinity for the second opening pick", () => {
    const picks = [pick({ card_id: "g1", player_id: "lead", pick_number: 1 })];
    expect(canPickRulebookOpeningCard(hero, picks, pool, 18).canPick).toBe(false);
    expect(canPickRulebookOpeningCard(titan, picks, pool, 18).canPick).toBe(true);
  });

  it("blocks a second divinity that leaves no affordable non-divinity", () => {
    const expensiveGod = card({ id: "g3", unit_type: CARD_TYPES.GOD, cost: 17 });
    const picks = [pick({ card_id: "g1", player_id: "lead", pick_number: 1 })];
    const result = canPickRulebookOpeningCard(
      expensiveGod,
      picks,
      [expensiveGod, hero],
      18
    );
    expect(result.canPick).toBe(false);
    expect(result.reason).toBe("rulebookMustLeaveNonDivinityPick");
  });

  it("does not treat bringsWith as the required follow-up non-divinity", () => {
    const picks = [pick({ card_id: "g1", player_id: "lead", pick_number: 1 })];
    const result = canPickRulebookOpeningCard(
      titan,
      picks,
      [titan, hero],
      18,
      { excludeFromFollowUp: [hero.id] }
    );
    expect(result.canPick).toBe(false);
    expect(result.reason).toBe("rulebookMustLeaveNonDivinityPick");
    expect(
      canPickRulebookOpeningCard(titan, picks, [titan, hero, cheapHero], 18, {
        excludeFromFollowUp: [hero.id],
      }).canPick
    ).toBe(true);
  });

  it("requires a non-divinity for the third opening pick", () => {
    const picks = [
      pick({ card_id: "g1", player_id: "lead", pick_number: 1 }),
      pick({ card_id: "t1", player_id: "second", pick_number: 2 }),
      pick({
        card_id: "bw1",
        player_id: "second",
        pick_number: 3,
        cost_override: 1,
      }),
    ];
    expect(canPickRulebookOpeningCard(god, picks, pool, 10).canPick).toBe(false);
    expect(canPickRulebookOpeningCard(god, picks, pool, 10).reason).toBe(
      "rulebookMustPickNonDivinity"
    );
    expect(canPickRulebookOpeningCard(hero, picks, pool, 10).canPick).toBe(true);
  });

  it("imposes no opening restriction after the opening completes", () => {
    const picks = [
      pick({ card_id: "g1", player_id: "lead", pick_number: 1 }),
      pick({ card_id: "t1", player_id: "second", pick_number: 2 }),
      pick({ card_id: "h1", player_id: "second", pick_number: 3 }),
    ];
    expect(canPickRulebookOpeningCard(hero, picks, pool, 8).canPick).toBe(true);
  });

  it("locks Art of War while any unpicked 1-cost unit remains", () => {
    const aow = card({ id: "aow1", unit_type: CARD_TYPES.ART_OF_WAR, cost: 1 });
    const picks = [
      pick({ card_id: "g1", player_id: "lead", pick_number: 1 }),
      pick({ card_id: "t1", player_id: "second", pick_number: 2 }),
      pick({ card_id: "h1", player_id: "second", pick_number: 3 }),
    ];
    const poolWithAow = [...pool, aow];
    expect(hasUnpickedOneCostUnits(poolWithAow, picks)).toBe(true);
    expect(isRulebookArtOfWarUnlocked(poolWithAow, picks)).toBe(false);
    expect(rulebookArtOfWarStatusHintKey(poolWithAow, picks)).toBe(
      "rulebookArtOfWarLockedHint"
    );
    const result = canPickRulebookOpeningCard(aow, picks, poolWithAow, 8);
    expect(result.canPick).toBe(false);
    expect(result.reason).toBe("rulebookArtOfWarLocked");
  });

  it("does not let a cost-1 troop attachment keep Art of War locked", () => {
    const aow = card({ id: "aow1", unit_type: CARD_TYPES.ART_OF_WAR, cost: 1 });
    const attachment = card({
      id: "att1",
      unit_type: CARD_TYPES.TROOP_ATTACHMENT,
      cost: 1,
    });
    const picks = [
      pick({ card_id: "g1", player_id: "lead", pick_number: 1 }),
      pick({ card_id: "t1", player_id: "second", pick_number: 2 }),
      pick({ card_id: "h1", player_id: "second", pick_number: 3 }),
      pick({ card_id: "h2", player_id: "lead", pick_number: 4 }),
    ];
    const poolWithHelper = [god, titan, hero, cheapHero, aow, attachment];
    expect(hasUnpickedOneCostUnits(poolWithHelper, picks)).toBe(false);
    expect(isRulebookArtOfWarUnlocked(poolWithHelper, picks)).toBe(true);
    expect(rulebookArtOfWarStatusHintKey(poolWithHelper, picks)).toBe(
      "rulebookArtOfWarUnlockedHint"
    );
    expect(canPickRulebookOpeningCard(aow, picks, poolWithHelper, 8).canPick).toBe(
      true
    );
  });

  it("unlocks Art of War after every 1-cost unit is picked", () => {
    const aow = card({ id: "aow1", unit_type: CARD_TYPES.ART_OF_WAR, cost: 1 });
    const troop = card({ id: "tr1", unit_type: CARD_TYPES.TROOP, cost: 1 });
    const picks = [
      pick({ card_id: "g1", player_id: "lead", pick_number: 1 }),
      pick({ card_id: "t1", player_id: "second", pick_number: 2 }),
      pick({ card_id: "h1", player_id: "second", pick_number: 3 }),
      pick({ card_id: "h2", player_id: "lead", pick_number: 4 }),
      pick({ card_id: "tr1", player_id: "second", pick_number: 5 }),
    ];
    const fullPool = [god, titan, hero, cheapHero, troop, aow];
    expect(canPickRulebookOpeningCard(aow, picks, fullPool, 5).canPick).toBe(true);
  });
});
