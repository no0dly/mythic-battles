"use client";

import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { api } from "@/trpc/client";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useOwnedOrigins, useUserProfile } from "@/hooks";
import { UnitBanPicker } from "@/components/UnitBanPicker";
import { ALL_CARD_ORIGINS, CARD_ORIGIN_FULL_NAME, COLLECTION_SECTION_ID } from "@/types/constants";
import type { CardOrigin } from "@/types/database.types";
import { getCollectionSchema, type CollectionFormValues } from "./constants";

const SKELETON_ROWS = 6;

interface CollectionFormProps {
  initialOrigins: CardOrigin[];
  initialExcludedIds: string[];
}

function CollectionForm({ initialOrigins, initialExcludedIds }: CollectionFormProps) {
  const { t } = useTranslation();
  const utils = api.useUtils();

  const form = useForm<CollectionFormValues>({
    resolver: zodResolver(getCollectionSchema(t)),
    defaultValues: { owned_origins: initialOrigins, excluded_card_ids: initialExcludedIds },
  });
  const ownedOrigins = useWatch({ control: form.control, name: "owned_origins" });

  const { mutate: saveCollection, isPending } = api.users.updateProfile.useMutation({
    onSuccess: () => {
      toast.success(t("collectionSaved"));
      void utils.users.getCurrentUser.invalidate();
    },
    onError: (error) => {
      toast.error(error.message || t("collectionSaveError"));
    },
  });

  const setAll = (origins: CardOrigin[]) =>
    form.setValue("owned_origins", origins, { shouldDirty: true, shouldValidate: true });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((values) => saveCollection(values))} className="space-y-6">
        <section className="space-y-3">
          <div className="space-y-1">
            <h3 className="text-sm font-medium">{t("collectionExpansionsTitle")}</h3>
            <p className="text-sm text-muted-foreground">{t("collectionExpansionsDescription")}</p>
          </div>
          <FormField
            control={form.control}
            name="owned_origins"
            render={() => (
              <FormItem>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {ALL_CARD_ORIGINS.map((origin) => (
                    <FormField
                      key={origin}
                      control={form.control}
                      name="owned_origins"
                      render={({ field }) => (
                        <FormItem className="flex flex-row items-center gap-2">
                          <FormControl>
                            <Checkbox
                              checked={field.value.includes(origin)}
                              onCheckedChange={(checked) =>
                                field.onChange(
                                  checked
                                    ? [...field.value, origin]
                                    : field.value.filter((value) => value !== origin)
                                )
                              }
                            />
                          </FormControl>
                          <FormLabel className="font-normal">
                            {CARD_ORIGIN_FULL_NAME[origin]}
                          </FormLabel>
                        </FormItem>
                      )}
                    />
                  ))}
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" onClick={() => setAll(ALL_CARD_ORIGINS)}>
              {t("collectionSelectAll")}
            </Button>
            <Button type="button" variant="outline" onClick={() => setAll([])}>
              {t("collectionClearAll")}
            </Button>
          </div>
        </section>

        <section className="space-y-3 border-t pt-6">
          <div className="space-y-1">
            <h3 className="text-sm font-medium">{t("banListUnitsTitle")}</h3>
            <p className="text-sm text-muted-foreground">{t("banListUnitsDescription")}</p>
          </div>
          <FormField
            control={form.control}
            name="excluded_card_ids"
            render={({ field }) => (
              <UnitBanPicker
                origins={ALL_CARD_ORIGINS.filter((origin) => ownedOrigins.includes(origin))}
                excludedIds={field.value}
                onChange={field.onChange}
              />
            )}
          />
        </section>

        <div className="sticky bottom-0 z-10 -mx-6 border-t bg-card px-6 py-4">
          <div className="flex justify-end">
            <Button type="submit" loading={isPending} disabled={ownedOrigins.length === 0}>
              {t("collectionSave")}
            </Button>
          </div>
        </div>
      </form>
    </Form>
  );
}

export function CollectionSection() {
  const { t } = useTranslation();
  const { ownedOrigins, isLoading, isError } = useOwnedOrigins();
  const { user } = useUserProfile();

  return (
    <Card id={COLLECTION_SECTION_ID} className="scroll-mt-20">
      <CardHeader>
        <CardTitle>{t("collectionTitle")}</CardTitle>
        <CardDescription>{t("collectionDescription")}</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: SKELETON_ROWS }, (_, index) => (
              <Skeleton key={index} className="h-5 w-40" />
            ))}
          </div>
        ) : isError ? (
          <Alert variant="destructive">
            <AlertDescription>{t("collectionLoadError")}</AlertDescription>
          </Alert>
        ) : (
          <CollectionForm
            initialOrigins={ownedOrigins}
            initialExcludedIds={user?.excluded_card_ids ?? []}
          />
        )}
      </CardContent>
    </Card>
  );
}
