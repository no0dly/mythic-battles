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
    useUtils: () => ({ collections: { get: { invalidate: mockInvalidate } } }),
    collections: {
      get: {
        useQuery: (_input: unknown, opts: { select: (data: unknown) => unknown }) => ({
          ...mockQuery,
          data: mockQuery.isError ? undefined : opts.select(mockQuery.data),
        }),
      },
      update: {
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
    mockQuery = { data: null, isLoading: false, isError: false };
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
      data: { user_id: "u", owned_origins: [CARD_ORIGIN.COR], created_at: "", updated_at: "" },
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
      expect(mockMutate).toHaveBeenCalledWith({ owned_origins: [CARD_ORIGIN.POS] })
    );
    expect(mockInvalidate).toHaveBeenCalled();
  });

  it("shows an error when the collection can't be loaded", () => {
    mockQuery = { data: undefined, isLoading: false, isError: true };
    render(<CollectionSection />);

    expect(screen.queryByText("collectionLoadError")).not.toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});
