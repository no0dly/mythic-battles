"use client";

import { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { XIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Control, useFormContext } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxSeparator,
  ComboboxValue,
  useComboboxAnchor,
} from "@/components/ui/combobox";
import {
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Skeleton } from "@/components/ui/skeleton";
import { useOwnedOrigins } from "@/hooks";
import {
  ALL_CARD_ORIGINS,
  ALL_VALUE,
  CARD_ORIGIN_FULL_NAME,
  COLLECTION_PROFILE_HREF,
} from "@/types/constants";
import type { CardOrigin } from "@/types/database.types";
import type { DraftSettingsFormValues } from "@/app/draft-settings/components/DraftSettings/constants";
import {
  fitSelectionToOrigins,
  getAvailableOrigins,
  isSameSelection,
  type OriginSelection,
} from "@/utils/collections";

interface MultiselectForOriginProps {
  value?: OriginSelection;
  onValueChange?: (value: OriginSelection) => void;
  options?: CardOrigin[];
}

export function MultiselectForOrigin({
  value = [ALL_VALUE],
  onValueChange,
  options = ALL_CARD_ORIGINS,
}: MultiselectForOriginProps) {
  const { t } = useTranslation();
  const anchor = useComboboxAnchor();

  const coversAllOptions =
    value.includes(ALL_VALUE) || options.every((origin) => value.includes(origin));
  const selected: string[] = coversAllOptions && value.length > 0 ? [ALL_VALUE] : value;
  const isAllSelected = selected.includes(ALL_VALUE);

  const handleValueChange = (newValue: string[]) => {
    const hadAll = selected.includes(ALL_VALUE);
    const hasAll = newValue.includes(ALL_VALUE);

    let next: OriginSelection;
    if (!hadAll && hasAll) {
      next = [ALL_VALUE];
    } else if (hadAll && !hasAll) {
      next = [];
    } else {
      const picked = newValue.filter((v) => v !== ALL_VALUE) as CardOrigin[];
      next = picked.length === options.length ? [ALL_VALUE] : picked;
    }

    onValueChange?.(next.includes(ALL_VALUE) ? fitSelectionToOrigins(next, options) : next);
  };

  const getLabel = (item: string) =>
    item === ALL_VALUE ? t("all") : (CARD_ORIGIN_FULL_NAME[item as CardOrigin] ?? item);

  return (
    <Combobox
      items={[ALL_VALUE, ...options]}
      multiple
      value={selected}
      onValueChange={handleValueChange}
    >
      <div className="relative">
        <ComboboxChips ref={anchor}>
          <ComboboxValue>
            {selected.map((item) => (
              <ComboboxChip key={item}>{getLabel(item)}</ComboboxChip>
            ))}
          </ComboboxValue>
          <ComboboxChipsInput />
        </ComboboxChips>
        {selected.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => handleValueChange([])}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 z-10 h-6 w-6 p-0 opacity-50 hover:opacity-100"
          >
            <XIcon className="pointer-events-none size-4" />
          </Button>
        )}
      </div>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>{t("noItemsFound")}</ComboboxEmpty>
        <div className="p-1 pb-0">
          <ComboboxItem value={ALL_VALUE}>{t("all")}</ComboboxItem>
        </div>
        <ComboboxSeparator />
        <ComboboxList>
          {(item) =>
            item === ALL_VALUE ? null : (
              <ComboboxItem key={item} value={item} disabled={isAllSelected}>
                {getLabel(item)}
              </ComboboxItem>
            )
          }
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

interface MultiSelectForOriginFieldProps {
  control: Control<DraftSettingsFormValues>;
  labelKey: string;
}

export function MultiSelectForOriginField({
  control,
  labelKey,
}: MultiSelectForOriginFieldProps) {
  const { t } = useTranslation();
  const showAllId = useId();
  const [showAll, setShowAll] = useState(false);
  const { getValues, setValue } = useFormContext<DraftSettingsFormValues>();
  const { ownedOrigins, isLoading, isError } = useOwnedOrigins();

  const options = useMemo(
    () => getAvailableOrigins(ownedOrigins, showAll),
    [ownedOrigins, showAll]
  );

  useEffect(() => {
    const current = getValues("origins");
    const next = fitSelectionToOrigins(current, options);
    if (!isSameSelection(current, next)) {
      setValue("origins", next, { shouldDirty: false });
    }
  }, [options, getValues, setValue]);

  return (
    <FormField
      control={control}
      name="origins"
      render={({ field }) => (
        <FormItem>
          <FormLabel>{t(labelKey)}</FormLabel>
          <MultiselectForOrigin
            value={field.value}
            onValueChange={field.onChange}
            options={options}
          />
          <FormMessage />
          <div className="flex items-center gap-2">
            <Checkbox
              id={showAllId}
              checked={showAll}
              onCheckedChange={(checked) => setShowAll(checked === true)}
            />
            <Label htmlFor={showAllId} className="font-normal">
              {t("showAllExpansions")}
            </Label>
          </div>
          {isLoading ? (
            <Skeleton className="h-4 w-64" />
          ) : (
            <p className="text-sm text-muted-foreground">
              {isError ? t("collectionLoadError") : t("originCollectionHint")}{" "}
              <Link href={COLLECTION_PROFILE_HREF} className="underline underline-offset-4">
                {t("originCollectionHintLink")}
              </Link>
            </p>
          )}
        </FormItem>
      )}
    />
  );
}

export default MultiselectForOrigin;
