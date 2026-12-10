"use client";

import { useTranslation } from "react-i18next";
import { Control } from "react-hook-form";
import { CircleHelp } from "lucide-react";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { DraftSettingsFormValues } from "@/app/draft-settings/components/DraftSettings/constants";

interface RulebookDraftSequenceFieldProps {
  control: Control<DraftSettingsFormValues>;
}

export function RulebookDraftSequenceField({
  control,
}: RulebookDraftSequenceFieldProps) {
  const { t } = useTranslation();

  return (
    <FormField
      control={control}
      name="rulebook_draft_sequence"
      render={({ field }) => (
        <FormItem className="flex min-w-0 flex-row items-start gap-3 space-y-0 rounded-md border p-3">
          <FormControl>
            <Checkbox
              checked={field.value}
              onCheckedChange={(checked) => field.onChange(checked === true)}
              id="rulebook-draft-sequence"
            />
          </FormControl>
          <div className="min-w-0 flex-1 space-y-1 leading-none">
            <div className="flex items-center gap-1.5">
              <FormLabel
                htmlFor="rulebook-draft-sequence"
                className="cursor-pointer"
              >
                {t("rulebookDraftSequence")}
              </FormLabel>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-6 shrink-0 text-muted-foreground hover:text-foreground"
                    aria-label={t("rulebookDraftSequenceInfo")}
                  >
                    <CircleHelp className="size-4" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  side="top"
                  collisionPadding={16}
                  className="z-50 max-w-[min(20rem,calc(100vw-2rem))] text-sm leading-relaxed"
                >
                  {t("rulebookDraftSequenceTooltip")}
                </PopoverContent>
              </Popover>
            </div>
            <FormMessage />
          </div>
        </FormItem>
      )}
    />
  );
}
