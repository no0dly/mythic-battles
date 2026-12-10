"use client";

import { useEffect, useRef } from "react";
import { XIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useFormContext, useWatch } from "react-hook-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion-1";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UnitBanPicker } from "@/components/UnitBanPicker";
import { useDraftableUnits } from "@/hooks";
import { ALL_CARD_ORIGINS, ALL_VALUE, BAN_MODE, BAN_MODE_VALUES } from "@/types/constants";
import type { BanMode } from "@/types/database.types";
import type { BanListResult } from "@/utils/collections";
import type { DraftSettingsFormValues } from "@/app/draft-settings/components/DraftSettings/constants";

const BAN_LIST_SECTION = "ban-list";

const BAN_MODE_LABEL_KEYS: Record<BanMode, string> = {
  [BAN_MODE.MINE]: "banModeMine",
  [BAN_MODE.COMBINED]: "banModeCombined",
  [BAN_MODE.NONE]: "banModeNone",
};

interface BanListFieldProps {
  /** The list built from saved profiles for the current mode; undefined while it loads. */
  initialList: BanListResult | undefined;
  isLoading: boolean;
  isError: boolean;
}

export function BanListField({ initialList, isLoading, isError }: BanListFieldProps) {
  const { t } = useTranslation();
  const { control, setValue } = useFormContext<DraftSettingsFormValues>();
  const mode = useWatch({ control, name: "ban_mode" }) ?? BAN_MODE.MINE;
  const excludedIds = useWatch({ control, name: "excluded_card_ids" }) ?? [];
  const origins = useWatch({ control, name: "origins" });
  const { cardsById, isLoading: isLoadingUnits, isError: isUnitsError } = useDraftableUnits();
  const appliedSignatureRef = useRef<string | null>(null);
  const sources = initialList?.sources ?? {};

  // Rebuilding only when the mode or the saved lists change keeps manual edits across refetches.
  useEffect(() => {
    if (!initialList) return;
    const signature = `${mode}:${JSON.stringify(initialList.sources)}:${initialList.excludedCardIds.join(",")}`;
    if (appliedSignatureRef.current === signature) return;
    appliedSignatureRef.current = signature;
    setValue("excluded_card_ids", initialList.excludedCardIds, { shouldDirty: false });
  }, [initialList, mode, setValue]);

  const pickerOrigins = origins.includes(ALL_VALUE)
    ? ALL_CARD_ORIGINS
    : ALL_CARD_ORIGINS.filter((origin) => origins.includes(origin));

  const setExcluded = (ids: string[]) => setValue("excluded_card_ids", ids, { shouldDirty: true });

  const labelFor = (cardId: string) => {
    const name = cardsById?.get(cardId)?.unit_name ?? cardId;
    const owners = mode === BAN_MODE.COMBINED ? sources[cardId] : undefined;
    return owners?.length ? `${name} (${owners.join(", ")})` : name;
  };

  const modeLabel = t(BAN_MODE_LABEL_KEYS[mode]);
  const bannedCount = excludedIds.length;
  const listBusy = isLoading || isLoadingUnits;
  const summary = isError
    ? t("banListLoadError")
    : listBusy
      ? t("loading")
      : t("banListSectionSummary", {
          mode: modeLabel,
          count: bannedCount,
        });

  return (
    <div className="space-y-3" data-testid="ban-list-section">
      {isError ? (
        <Alert variant="destructive">
          <AlertDescription>{t("banListLoadError")}</AlertDescription>
        </Alert>
      ) : null}
      <Accordion type="single" collapsible variant="outline">
        <AccordionItem value={BAN_LIST_SECTION} className="border-0">
          <AccordionTrigger
            className="py-3 text-left"
            aria-label={t("banListToggleSection", {
              mode: modeLabel,
              count: bannedCount,
            })}
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5 pr-2 text-left">
              <span className="font-medium leading-none">{t("banListTitle")}</span>
              <span className="text-sm font-normal text-muted-foreground">
                {summary}
              </span>
            </span>
          </AccordionTrigger>
          <AccordionContent>
            <div className="space-y-3">
              <FormField
                control={control}
                name="ban_mode"
                render={({ field }) => (
                  <FormItem>
                    <Tabs
                      value={field.value}
                      onValueChange={(value) => {
                        appliedSignatureRef.current = null;
                        field.onChange(value as BanMode);
                      }}
                    >
                      <FormControl>
                        <TabsList className="grid h-auto w-full grid-cols-3 gap-1">
                          {BAN_MODE_VALUES.map((value) => (
                            <TabsTrigger
                              key={value}
                              value={value}
                              className="min-w-0 whitespace-normal px-1.5 py-1.5 text-center text-xs leading-tight sm:px-2 sm:text-sm"
                            >
                              {t(BAN_MODE_LABEL_KEYS[value])}
                            </TabsTrigger>
                          ))}
                        </TabsList>
                      </FormControl>
                    </Tabs>
                  </FormItem>
                )}
              />
              {isUnitsError ? null : listBusy ? (
                <Skeleton className="h-6 w-full" />
              ) : excludedIds.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("banListEmpty")}</p>
              ) : (
                <ul className="flex flex-wrap gap-2" aria-label={t("banListTitle")}>
                  {excludedIds.map((cardId) => {
                    const label = labelFor(cardId);
                    return (
                      <li key={cardId}>
                        <Badge variant="secondary" className="gap-1 pr-1">
                          {label}
                          <Button
                            type="button"
                            variant="ghost"
                            className="h-4 w-4 p-0"
                            aria-label={t("banListRemove", { name: label })}
                            onClick={() =>
                              setExcluded(excludedIds.filter((id) => id !== cardId))
                            }
                          >
                            <XIcon className="size-3" />
                          </Button>
                        </Badge>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="text-sm text-muted-foreground">{t("banListDraftOnlyHint")}</p>
              <UnitBanPicker
                origins={pickerOrigins}
                excludedIds={excludedIds}
                onChange={setExcluded}
                defaultOpen={false}
              />
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
