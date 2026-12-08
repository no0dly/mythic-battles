import { api } from "@/trpc/client";
import { ALL_CARD_ORIGINS } from "@/types/constants";
import { getOwnedOrigins } from "@/utils/collections";

/**
 * The current user's owned expansions. Until the collection loads, and if it fails to load,
 * this falls back to every expansion, which is how drafts behave without a collection.
 */
export const useOwnedOrigins = () => {
  const { data, isLoading, isError } = api.collections.get.useQuery(undefined, {
    select: getOwnedOrigins,
  });

  return {
    ownedOrigins: data ?? ALL_CARD_ORIGINS,
    isLoading,
    isError,
  };
};
