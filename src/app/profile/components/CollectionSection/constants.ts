import { z } from "zod";
import { zCardOrigin } from "@/server/api/schemas";

export const getCollectionSchema = (t: (key: string) => string) =>
  z.object({
    owned_origins: z.array(zCardOrigin).min(1, t("collectionSelectAtLeastOne")),
  });

export type CollectionFormValues = z.infer<ReturnType<typeof getCollectionSchema>>;
