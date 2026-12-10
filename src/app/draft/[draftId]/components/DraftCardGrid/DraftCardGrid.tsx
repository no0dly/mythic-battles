"use client";

import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { DraftCardItem } from "../DraftCardItem";
import { DraftCardFilter } from "../DraftCardFilter";
import {
  getFilteredData,
  getUniqueCosts,
} from "@/app/wiki/components/CardGallery/utils";
import { useSelectedTypes, useSelectedCosts } from "@/stores/cardFilters";
import type { Card, Draft, UserSubset } from "@/types/database.types";
import useGetPickedCardsIDs from "./hooks/useGetPickedCardsIDs";
import { api } from "@/trpc/client";
import { canPickCard } from "@/utils/drafts/cardPickRestrictions";
import { canPickRulebookOpeningCard } from "@/utils/drafts/rulebookDraftSequence";
import { getPlayerCards, parseDraftHistory } from "@/utils/drafts/helpers";
import { isPracticeDraft } from "@/utils/drafts/helpers";
import { DEFAULT_DRAFT_SETTINGS, CARD_TYPES } from "@/types/constants";
import { createCardIdMap } from "@/utils/cards/createCardIdMap";


interface DraftCardGridProps {
  cards: Card[];
  draft: Draft;
  user: UserSubset;
}

export function DraftCardGrid({ cards, draft, user }: DraftCardGridProps) {
  const { t } = useTranslation();
  const selectedTypes = useSelectedTypes();
  const selectedCosts = useSelectedCosts();
  const pickedCardIds = useGetPickedCardsIDs(draft);

  // Get game settings to get allowed points
  const { data: gameSettings } = api.games.getGameSettings.useQuery(
    { game_id: draft.game_id },
    { enabled: !!draft.game_id }
  );

  const allowedPoints =
    gameSettings?.user_allowed_points ??
    DEFAULT_DRAFT_SETTINGS.user_allowed_points;

  const uniqueCosts = useMemo(() => getUniqueCosts(cards || []), [cards]);

  const cardMap = useMemo(() => createCardIdMap(cards), [cards]);

  const activePickPlayerId = draft.current_turn_user_id;

  const userRemainingPoints = useMemo(() => {
    const picks = parseDraftHistory(draft.draft_history)?.picks ?? [];
    const userSpent = picks
      .filter((p) => p.player_id === activePickPlayerId)
      .reduce((sum, pick) => {
        if (pick.cost_override !== undefined) return sum + pick.cost_override;
        return sum + (cardMap.get(pick.card_id)?.cost ?? 0);
      }, 0);
    return allowedPoints - userSpent;
  }, [draft.draft_history, activePickPlayerId, cardMap, allowedPoints]);

  const filteredCards = useMemo(
    () =>
      getFilteredData(cards, "", selectedTypes, selectedCosts).sort(
        (a, b) => {
          const aIsAoW = a.unit_type === CARD_TYPES.ART_OF_WAR;
          const bIsAoW = b.unit_type === CARD_TYPES.ART_OF_WAR;
          if (aIsAoW !== bIsAoW) return aIsAoW ? 1 : -1;
          return (
            a.unit_type.localeCompare(b.unit_type) ||
            a.unit_name.localeCompare(b.unit_name)
          );
        },
      ),
    [cards, selectedTypes, selectedCosts]
  );

  const isCurrentUserTurn = useMemo(() => {
    if (isPracticeDraft(draft)) {
      return draft.player1_id === user.id;
    }
    return draft.current_turn_user_id === user.id;
  }, [draft, user.id]);

  const playerCards = useMemo(
    () => getPlayerCards(draft, cardMap, activePickPlayerId),
    [draft, cardMap, activePickPlayerId]
  );

  const picks = useMemo(
    () => parseDraftHistory(draft.draft_history)?.picks ?? [],
    [draft.draft_history]
  );

  const isCardPicked = useCallback(
    (cardId: string, cardType?: string) => {
      // Art of war cards can be picked multiple times, so never mark them as "picked"
      if (cardType === CARD_TYPES.ART_OF_WAR) {
        return false;
      }
      return pickedCardIds.has(cardId);
    },
    [pickedCardIds]
  );

  if (cards.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-muted-foreground">{t("noCardsAvailable")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col lg:h-full lg:overflow-hidden">
      <div className="sticky top-0 z-10 bg-background pb-2">
        <DraftCardFilter uniqueCosts={uniqueCosts} />

        {filteredCards && (
          <p className="text-sm text-muted-foreground py-2">
            {t("showingCards", {
              count: filteredCards.length,
              total: cards.length,
            })}
          </p>
        )}
      </div>

      <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:touch-scroll-y">
        {filteredCards.length === 0 ? (
          <div className="flex items-center justify-center h-full py-8">
            <p className="text-muted-foreground">
              {t("noCardsFoundMatchingYourFilters")}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {filteredCards.map((card) => {
              const isPicked = isCardPicked(card.id, card.unit_type);

              const rulebookRestrictions = gameSettings?.rulebook_draft_sequence
                ? canPickRulebookOpeningCard(
                    card,
                    picks,
                    cards,
                    userRemainingPoints,
                    {
                      excludeFromFollowUp:
                        typeof card.extra?.brings === "string"
                          ? [card.extra.brings]
                          : undefined,
                    }
                  )
                : { canPick: true as const };
              const armyRestrictions = canPickCard(
                card,
                playerCards,
                userRemainingPoints,
                cards
              );
              const restrictions = !rulebookRestrictions.canPick
                ? rulebookRestrictions
                : armyRestrictions;

              return (
                <DraftCardItem
                  key={card.id}
                  card={card}
                  isPicked={isPicked}
                  isCurrentUserTurn={isCurrentUserTurn}
                  canPickCard={restrictions.canPick}
                  restrictionReason={restrictions.reason}
                  remainingPoints={userRemainingPoints}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
