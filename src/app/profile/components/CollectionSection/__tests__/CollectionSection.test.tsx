/* eslint-disable @typescript-eslint/no-explicit-any -- tRPC hooks are mocked loosely */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ALL_CARD_ORIGINS, CARD_ORIGIN, CARD_ORIGIN_FULL_NAME } from "@/types/constants";
import { CollectionSection } from "../CollectionSection";

const mockMutate = vi.fn();
const mockInvalidate = vi.fn();
let mockQuery: { data: unknown; isLoading: boolean; isError: boolean };

vi.mock("@/trpc/client", () => ({
  api: {
    useUtils: () => ({ users: { getCurrentUser: { invalidate: mockInvalidate } } }),
    users: {
      getCurrentUser: {
        useQuery: (_input: unknown, opts: { select: (data: unknown) => unknown }) => ({
          ...mockQuery,
          data: mockQuery.isError ? undefined : opts.select(mockQuery.data),
        }),
      },
      updateProfile: {
        useMutation: (opts?: any) => ({
          mutate: (values: unknown) => {
            mockMutate(values);
            opts?.onSuccess?.();
          },
          isPending: false,
        }),
      },
    },
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const SAVED_BAN = "saved-ban";
const NEW_BAN = "new-ban";

vi.mock("@/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks")>()),
  useUserProfile: () => ({ user: { excluded_card_ids: [SAVED_BAN] } }),
}));

vi.mock("@/components/UnitBanPicker", () => ({
  UnitBanPicker: ({
    origins,
    excludedIds,
    onChange,
  }: {
    origins: string[];
    excludedIds: string[];
    onChange: (ids: string[]) => void;
  }) => (
    <div>
      <p data-testid="picker-origins">{origins.join(",")}</p>
      <button type="button" onClick={() => onChange([...excludedIds, NEW_BAN])}>
        ban unit
      </button>
    </div>
  ),
}));

const checkboxFor = (origin: keyof typeof CARD_ORIGIN_FULL_NAME) =>
  screen.getByRole("checkbox", { name: CARD_ORIGIN_FULL_NAME[origin] });

// The Radix checkbox measures itself, and jsdom has no ResizeObserver.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

describe("CollectionSection", () => {
  beforeAll(() => {
    vi.stubGlobal("ResizeObserver", ResizeObserverStub);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    mockQuery = { data: { owned_origins: null }, isLoading: false, isError: false };
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("checks every expansion for a user with no saved collection", () => {
    render(<CollectionSection />);

    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(ALL_CARD_ORIGINS.length);
    checkboxes.forEach((checkbox) => expect(checkbox).toHaveProperty("dataset.state", "checked"));
  });

  it("checks only the saved expansions", () => {
    mockQuery = {
      data: { owned_origins: [CARD_ORIGIN.COR] },
      isLoading: false,
      isError: false,
    };
    render(<CollectionSection />);

    expect(checkboxFor(CARD_ORIGIN.COR)).toHaveProperty("dataset.state", "checked");
    expect(checkboxFor(CARD_ORIGIN.POS)).toHaveProperty("dataset.state", "unchecked");
  });

  it("disables Save while nothing is checked, and re-enables it after select all", () => {
    render(<CollectionSection />);

    fireEvent.click(screen.getByRole("button", { name: "collectionClearAll" }));
    expect(screen.getByRole("button", { name: "collectionSave" })).toHaveProperty("disabled", true);

    fireEvent.click(screen.getByRole("button", { name: "collectionSelectAll" }));
    expect(screen.getByRole("button", { name: "collectionSave" })).toHaveProperty("disabled", false);
  });

  it("saves the checked expansions and refreshes the collection", async () => {
    render(<CollectionSection />);

    fireEvent.click(screen.getByRole("button", { name: "collectionClearAll" }));
    fireEvent.click(checkboxFor(CARD_ORIGIN.POS));
    fireEvent.click(screen.getByRole("button", { name: "collectionSave" }));

    await waitFor(() =>
      expect(mockMutate).toHaveBeenCalledWith({
        owned_origins: [CARD_ORIGIN.POS],
        excluded_card_ids: [SAVED_BAN],
      })
    );
    expect(mockInvalidate).toHaveBeenCalled();
  });

  it("lists units only for owned expansions and saves new bans with the collection", async () => {
    mockQuery = {
      data: { owned_origins: [CARD_ORIGIN.COR, CARD_ORIGIN.POS] },
      isLoading: false,
      isError: false,
    };
    render(<CollectionSection />);

    expect(screen.getByTestId("picker-origins").textContent).toBe(
      ALL_CARD_ORIGINS.filter((origin) => origin === CARD_ORIGIN.COR || origin === CARD_ORIGIN.POS).join(",")
    );

    fireEvent.click(screen.getByRole("button", { name: "ban unit" }));
    fireEvent.click(checkboxFor(CARD_ORIGIN.POS));
    expect(screen.getByTestId("picker-origins").textContent).toBe(CARD_ORIGIN.COR);

    fireEvent.click(screen.getByRole("button", { name: "collectionSave" }));

    await waitFor(() =>
      expect(mockMutate).toHaveBeenCalledWith({
        owned_origins: [CARD_ORIGIN.COR],
        excluded_card_ids: [SAVED_BAN, NEW_BAN],
      })
    );
  });

  it("shows an error when the collection can't be loaded", () => {
    mockQuery = { data: undefined, isLoading: false, isError: true };
    render(<CollectionSection />);

    expect(screen.queryByText("collectionLoadError")).not.toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});
