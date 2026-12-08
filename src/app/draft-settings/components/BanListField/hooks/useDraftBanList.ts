import { useMemo } from "react";
import { useUserProfile } from "@/hooks";
import { api } from "@/trpc/client";
import { BAN_MODE } from "@/types/constants";
import type { BanMode } from "@/types/database.types";
import { buildBanList, type PlayerBanList } from "@/utils/collections";
import { formatDisplayName } from "@/utils/users";

/**
 * The ban list a new draft starts from, built from the creator's profile and, in combined mode,
 * the saved lists of the other players.
 */
export function useDraftBanList(mode: BanMode, otherPlayerIds: string[]) {
  const { user, isLoading: isLoadingUser } = useUserProfile();
  const needsOthers = mode === BAN_MODE.COMBINED && otherPlayerIds.length > 0;
  const others = api.users.getBanLists.useQuery(
    { user_ids: otherPlayerIds },
    { enabled: needsOthers, retry: false }
  );

  const result = useMemo(() => {
    if (!user) return undefined;
    const mine: PlayerBanList = {
      user_id: user.id,
      display_name: user.displayName,
      excluded_card_ids: user.excluded_card_ids ?? [],
    };
    if (needsOthers && !others.data) return undefined;
    const othersLists = (others.data ?? []).map((list) => ({
      ...list,
      display_name: formatDisplayName(list.display_name),
    }));
    return buildBanList(mode, needsOthers ? [mine, ...othersLists] : [mine]);
  }, [user, mode, needsOthers, others.data]);

  return {
    result,
    isLoading: isLoadingUser || (needsOthers && others.isLoading),
    isError: needsOthers && others.isError,
  };
}
