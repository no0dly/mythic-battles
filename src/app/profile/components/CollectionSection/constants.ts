import { z } from "zod";
import { CARD_ORIGIN } from "@/types/constants";
import type { CardOrigin } from "@/types/database.types";

export const COLLECTION_SECTION_ID = "collection";

export const getCollectionSchema = (t: (key: string) => string) =>
  z.object({
    owned_origins: z
      .array(z.enum(Object.values(CARD_ORIGIN) as [CardOrigin, ...CardOrigin[]]))
      .min(1, t("collectionSelectAtLeastOne")),
  });

export type CollectionFormValues = z.infer<ReturnType<typeof getCollectionSchema>>;
