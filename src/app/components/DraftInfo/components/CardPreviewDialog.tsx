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
        // Override vertical centering: top:50% + translateY(-50%) clips tall
        // previews above the phone viewport and leaves a white lower half in view.
        className="top-4 flex max-h-[calc(100svh-2rem)] w-full max-w-2xl translate-y-0 flex-col overflow-y-auto overscroll-y-contain border bg-white p-0 touch-scroll-y dark:bg-white sm:top-[50%] sm:translate-y-[-50%]"
        showCloseButton={false}
        aria-describedby={undefined}
      >
        <DialogTitle className="sr-only">
          {card ? card.unit_name : t("cardPreview")}
        </DialogTitle>
        <div className="relative p-4 pt-14">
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

          {card ? <CardPreviewPanel card={card} /> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
