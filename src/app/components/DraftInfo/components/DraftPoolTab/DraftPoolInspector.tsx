"use client";

import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Card, DraftPick, UserSubset } from "@/types/database.types";
import { formatDisplayName } from "@/utils/users";
import { CardPreviewPanel } from "../CardPreviewPanel";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { playerAccentStyles } from "./constants";

interface DraftPoolInspectorProps {
  card: Card;
  picks: DraftPick[];
  player1Id: string;
  player1: UserSubset | undefined;
  player2: UserSubset | undefined;
  onClose: () => void;
}

export function DraftPoolInspector({
  card,
  picks,
  player1Id,
  player1,
  player2,
  onClose,
}: DraftPoolInspectorProps) {
  const { t } = useTranslation();

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogContent
        className="top-4 flex max-h-[calc(100svh-2rem)] w-full max-w-2xl translate-y-0 flex-col gap-0 overflow-y-auto overscroll-y-contain border bg-white p-0 touch-scroll-y dark:bg-white sm:top-[50%] sm:translate-y-[-50%]"
        showCloseButton={false}
        aria-describedby={undefined}
      >
        <DialogTitle className="sr-only">{card.unit_name}</DialogTitle>

        <header className="sticky top-0 z-10 flex shrink-0 items-start justify-between gap-3 border-b border-gray-200 bg-white/95 p-3 backdrop-blur-sm">
          <div className="min-w-0 flex-1 space-y-2">
            {picks.length === 0 ? (
              <p className="rounded-lg border border-dashed border-gray-300 bg-gray-50 px-3 py-2 text-sm font-medium text-gray-600">
                {t("unpicked")}
              </p>
            ) : (
              picks.map((pick) => {
                const isPlayer1 = pick.player_id === player1Id;
                const user = isPlayer1 ? player1 : player2;
                const name = user
                  ? formatDisplayName(user.display_name, user.email)
                  : t(isPlayer1 ? "player1" : "player2");

                return (
                  <div
                    key={`${pick.pick_number}-${pick.card_id}`}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-sm",
                      playerAccentStyles(isPlayer1).meta,
                    )}
                  >
                    <p className="font-semibold">
                      {t("pickNumber", { number: pick.pick_number })}
                      {pick.auto ? ` · ${t("autoPick")}` : ""}
                    </p>
                    <p>{t("pickedBy", { name })}</p>
                    <p className="text-xs opacity-80">
                      {new Date(pick.timestamp).toLocaleString()}
                    </p>
                  </div>
                );
              })
            )}
          </div>
          <Button
            type="button"
            variant="secondary"
            size="icon"
            onClick={onClose}
            className="shrink-0 rounded-full"
            aria-label={t("close")}
          >
            <X className="h-5 w-5" />
          </Button>
        </header>

        <div className="p-4">
          <CardPreviewPanel card={card} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
