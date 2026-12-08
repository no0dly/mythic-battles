import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { ALL_CARD_ORIGINS, CARD_ORIGIN } from "@/types/constants";
import { useOwnedOrigins } from "../useOwnedOrigins";

let mockResult: { data: unknown; isLoading: boolean; isError: boolean };

vi.mock("@/trpc/client", () => ({
  api: {
    collections: {
      get: {
        useQuery: (_input: unknown, opts: { select: (data: unknown) => unknown }) => ({
          ...mockResult,
          data: mockResult.data === undefined ? undefined : opts.select(mockResult.data),
        }),
      },
    },
  },
}));

describe("useOwnedOrigins", () => {
  it("falls back to every expansion while the collection loads", () => {
    mockResult = { data: undefined, isLoading: true, isError: false };

    const { result } = renderHook(() => useOwnedOrigins());

    expect(result.current).toEqual({
      ownedOrigins: ALL_CARD_ORIGINS,
      isLoading: true,
      isError: false,
    });
  });

  it("treats a user without a saved collection as owning every expansion", () => {
    mockResult = { data: null, isLoading: false, isError: false };

    expect(renderHook(() => useOwnedOrigins()).result.current.ownedOrigins).toEqual(
      ALL_CARD_ORIGINS
    );
  });

  it("returns the saved expansions", () => {
    mockResult = {
      data: { user_id: "u", owned_origins: [CARD_ORIGIN.POS], created_at: "", updated_at: "" },
      isLoading: false,
      isError: false,
    };

    expect(renderHook(() => useOwnedOrigins()).result.current.ownedOrigins).toEqual([
      CARD_ORIGIN.POS,
    ]);
  });
});
