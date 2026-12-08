"use client";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { Card } from "@/types/database.types";
import { CardPreviewPanel } from "./CardPreviewPanel";

interface CardPreviewDialogProps {
  card: Card | null;
  onClose: () => void;
}

export function CardPreviewDialog({ card, onClose }: CardPreviewDialogProps) {
  const { t } = useTranslation();

  return (
    <Dialog
      open={!!card}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogContent
        className="flex max-h-[min(90dvh,calc(100svh-2rem))] max-w-2xl flex-col overflow-hidden border bg-white p-0 dark:bg-white"
        showCloseButton={false}
        aria-describedby={undefined}
      >
        <DialogTitle className="sr-only">
          {card ? card.unit_name : t("cardPreview")}
        </DialogTitle>
        <div className="relative flex min-h-0 flex-1 flex-col">
          <Button
            type="button"
            variant="secondary"
            size="icon-lg"
            onClick={onClose}
            className="absolute right-4 top-4 z-10 rounded-full"
            aria-label={t("close")}
          >
            <X className="h-6 w-6" />
          </Button>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain p-4 pt-14 touch-scroll-y">
            {card ? <CardPreviewPanel card={card} /> : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
