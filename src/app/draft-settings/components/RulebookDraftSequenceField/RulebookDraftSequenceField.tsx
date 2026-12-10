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
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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
        <FormItem className="flex flex-row items-start gap-3 space-y-0 rounded-md border p-3">
          <FormControl>
            <Checkbox
              checked={field.value}
              onCheckedChange={(checked) => field.onChange(checked === true)}
              id="rulebook-draft-sequence"
            />
          </FormControl>
          <div className="space-y-1 leading-none">
            <div className="flex items-center gap-1.5">
              <FormLabel htmlFor="rulebook-draft-sequence" className="cursor-pointer">
                {t("rulebookDraftSequence")}
              </FormLabel>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-6 text-muted-foreground hover:text-foreground"
                    aria-label={t("rulebookDraftSequenceInfo")}
                  >
                    <CircleHelp className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  {t("rulebookDraftSequenceTooltip")}
                </TooltipContent>
              </Tooltip>
            </div>
            <FormMessage />
          </div>
        </FormItem>
      )}
    />
  );
}
