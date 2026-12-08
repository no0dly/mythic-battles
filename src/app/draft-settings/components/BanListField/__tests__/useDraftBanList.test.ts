import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { BAN_MODE } from "@/types/constants";
import { useDraftBanList } from "../hooks/useDraftBanList";

const ME = { id: "me", displayName: "Anya", excluded_card_ids: ["medusa"] };
const FRIEND_ID = "friend";

let mockOthers: { data: unknown; isLoading: boolean; isError: boolean };
const useQuerySpy = vi.fn();

vi.mock("@/hooks", () => ({
  useUserProfile: () => ({ user: ME, isLoading: false }),
}));

vi.mock("@/trpc/client", () => ({
  api: {
    users: {
      getBanLists: {
        useQuery: (input: unknown, opts: { enabled: boolean }) => {
          useQuerySpy(input, opts);
          return opts.enabled ? mockOthers : { data: undefined, isLoading: false, isError: false };
        },
      },
    },
  },
}));

describe("useDraftBanList", () => {
  beforeEach(() => {
    useQuerySpy.mockClear();
    mockOthers = { data: undefined, isLoading: true, isError: false };
  });

  it("uses only the creator's list in mine mode without asking for other players", () => {
    const { result } = renderHook(() => useDraftBanList(BAN_MODE.MINE, [FRIEND_ID]));

    expect(useQuerySpy).toHaveBeenCalledWith(
      { user_ids: [FRIEND_ID] },
      expect.objectContaining({ enabled: false })
    );
    expect(result.current.result?.excludedCardIds).toEqual(["medusa"]);
    expect(result.current.isLoading).toBe(false);
  });

  it("waits for the other players' lists in combined mode", () => {
    const { result } = renderHook(() => useDraftBanList(BAN_MODE.COMBINED, [FRIEND_ID]));

    expect(result.current.result).toBeUndefined();
    expect(result.current.isLoading).toBe(true);
  });

  it("merges the lists in combined mode and names players without a display name", () => {
    mockOthers = {
      data: [{ user_id: FRIEND_ID, display_name: "", excluded_card_ids: ["medusa", "hydra"] }],
      isLoading: false,
      isError: false,
    };

    const { result } = renderHook(() => useDraftBanList(BAN_MODE.COMBINED, [FRIEND_ID]));

    expect(result.current.result?.excludedCardIds).toEqual(["medusa", "hydra"]);
    expect(result.current.result?.sources).toEqual({ medusa: ["Anya", "User"], hydra: ["User"] });
  });

  it("reports an error when another player's list can't be read", () => {
    mockOthers = { data: undefined, isLoading: false, isError: true };

    expect(renderHook(() => useDraftBanList(BAN_MODE.COMBINED, [FRIEND_ID])).result.current.isError).toBe(
      true
    );
  });

  it("returns an empty list in no-bans mode", () => {
    expect(
      renderHook(() => useDraftBanList(BAN_MODE.NONE, [FRIEND_ID])).result.current.result?.excludedCardIds
    ).toEqual([]);
  });
});
