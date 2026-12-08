import { api } from "@/trpc/client";
import { ALL_CARD_ORIGINS } from "@/types/constants";
import type { UserProfile } from "@/types/database.types";
import { getOwnedOrigins } from "@/utils/collections";

const selectOwnedOrigins = (user: UserProfile) => getOwnedOrigins(user.owned_origins);

/**
 * The current user's owned expansions. Until the profile loads, and if it fails to load,
 * this falls back to every expansion, which is how drafts behave without a collection.
 */
export const useOwnedOrigins = () => {
  const { data, isLoading, isError } = api.users.getCurrentUser.useQuery(undefined, {
    retry: false,
    select: selectOwnedOrigins,
  });

  return {
    ownedOrigins: data ?? ALL_CARD_ORIGINS,
    isLoading,
    isError,
  };
};
