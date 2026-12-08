"use client";

import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion-1";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useDraftableUnits } from "@/hooks";
import { CARD_ORIGIN_FULL_NAME } from "@/types/constants";
import type { Card, CardOrigin } from "@/types/database.types";

const SKELETON_ROWS = 3;

interface UnitBanPickerProps {
  /** Expansions whose units are listed. */
  origins: CardOrigin[];
  excludedIds: string[];
  onChange: (excludedIds: string[]) => void;
  /** When true (default), every listed expansion starts expanded. */
  defaultOpen?: boolean;
}

/** Lists draftable units per expansion; an unchecked unit is banned. */
export function UnitBanPicker({
  origins,
  excludedIds,
  onChange,
  defaultOpen = true,
}: UnitBanPickerProps) {
  const { t } = useTranslation();
  const idPrefix = useId();
  const { unitsByOrigin, isLoading, isError } = useDraftableUnits();

  if (origins.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">{t("banListPickExpansionsFirst")}</p>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    );
  }

  if (isError || !unitsByOrigin) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{t("banListUnitsLoadError")}</AlertDescription>
      </Alert>
    );
  }

  const excluded = new Set(excludedIds);
  const unitsForOrigins = origins.flatMap((origin) => unitsByOrigin.get(origin) ?? []);
  const totalBanned = unitsForOrigins.filter((unit) => excluded.has(unit.id)).length;

  const setBanned = (cardId: string, banned: boolean) =>
    onChange(banned ? [...excludedIds, cardId] : excludedIds.filter((id) => id !== cardId));

  const banUnits = (units: Card[]) => {
    const next = new Set(excludedIds);
    for (const unit of units) next.add(unit.id);
    onChange([...next]);
  };

  const allowUnits = (units: Card[]) => {
    const remove = new Set(units.map((unit) => unit.id));
    onChange(excludedIds.filter((id) => !remove.has(id)));
  };

  return (
    <div className="space-y-3">
      {totalBanned > 0 && (
        <p className="text-sm text-muted-foreground">
          {t("banListBannedCount", { count: totalBanned })}
        </p>
      )}
      <Accordion
        key={`${origins.join(",")}:${defaultOpen}`}
        type="multiple"
        variant="outline"
        defaultValue={defaultOpen ? origins : []}
      >
        {origins.map((origin) => {
          const units = unitsByOrigin.get(origin) ?? [];
          const bannedCount = units.filter((unit) => excluded.has(unit.id)).length;
          return (
            <AccordionItem key={origin} value={origin}>
              <AccordionTrigger className="py-3">
                <span className="flex flex-1 items-center justify-between gap-2 text-left">
                  {CARD_ORIGIN_FULL_NAME[origin]}
                  {bannedCount > 0 && (
                    <span className="text-sm font-normal text-muted-foreground">
                      {t("banListBannedCount", { count: bannedCount })}
                    </span>
                  )}
                </span>
              </AccordionTrigger>
              <AccordionContent>
                {units.length === 0 ? (
                  <p className="text-muted-foreground">{t("banListNoUnits")}</p>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => allowUnits(units)}
                      >
                        {t("banListAllowAllInOrigin")}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => banUnits(units)}
                      >
                        {t("banListBanAllInOrigin")}
                      </Button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {units.map((unit) => {
                        const id = `${idPrefix}-${unit.id}`;
                        return (
                          <div key={unit.id} className="flex items-center gap-2">
                            <Checkbox
                              id={id}
                              checked={!excluded.has(unit.id)}
                              onCheckedChange={(checked) => setBanned(unit.id, checked !== true)}
                            />
                            <Label htmlFor={id} className="font-normal">
                              {unit.unit_name}
                              <span className="text-muted-foreground">
                                {t(`cardType.${unit.unit_type}`)}
                              </span>
                            </Label>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
    </div>
  );
}
