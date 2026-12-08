import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CARD_ORIGIN, CARD_TYPES } from "@/types/constants";
import type { Card } from "@/types/database.types";
import ConfirmCardPickModal from "../ConfirmCardPickModal";

const BROUGHT_ID = "brought-1";

let mockGameSettings: { data: unknown; isLoading: boolean };

vi.mock("next/navigation", () => ({ useParams: () => ({ draftId: "draft-1" }) }));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("@/hooks/useUserProfile", () => ({ useUserProfile: () => ({ user: { id: "me" } }) }));
vi.mock("@/app/components/DraftInfo/components", () => ({ CardPreviewDialog: () => null }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

vi.mock("@/trpc/client", () => ({
  api: {
    useUtils: () => ({
      drafts: { getById: { getData: () => ({ game_id: "game-1", draft_history: null }) } },
    }),
    games: { getGameSettings: { useQuery: () => mockGameSettings } },
    cards: {
      getById: {
        useQuery: (input: { id: string }, opts: { enabled: boolean }) => ({
          data: opts.enabled ? { id: input.id, unit_name: "Hydra", cost: 1 } : undefined,
          isLoading: false,
        }),
      },
    },
    drafts: { pickCard: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) } },
  },
}));

const PARENT: Card = {
  id: "parent-1",
  unit_name: "Zeus",
  unit_type: CARD_TYPES.GOD,
  cost: 3,
  amount_of_card_activations: 1,
  strategic_value: 1,
  talents: [],
  class: [],
  origin: CARD_ORIGIN.POS,
  image_url: "",
  extra: { bringsWith: { id: BROUGHT_ID, cost: 1 } },
  created_at: "",
  updated_at: "",
};

const openModal = () => {
  render(<ConfirmCardPickModal card={PARENT} remainingPoints={10} />);
  fireEvent.click(screen.getByRole("button", { name: "pickCard" }));
};

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

describe("ConfirmCardPickModal bring-along option", () => {
  beforeAll(() => vi.stubGlobal("ResizeObserver", ResizeObserverStub));
  afterAll(() => vi.unstubAllGlobals());
  afterEach(cleanup);

  it("offers the brought unit when it isn't banned", () => {
    mockGameSettings = { data: { excluded_card_ids: [] }, isLoading: false };
    openModal();

    expect(screen.getByText("bringsWithCheckboxLabel")).toBeTruthy();
    expect(screen.getByRole("button", { name: "confirm" }).hasAttribute("disabled")).toBe(false);
  });

  it("hides the brought unit when it is banned in this draft", () => {
    mockGameSettings = { data: { excluded_card_ids: [BROUGHT_ID] }, isLoading: false };
    openModal();

    expect(screen.queryByText("bringsWithCheckboxLabel")).toBeNull();
    expect(screen.getByRole("button", { name: "confirm" }).hasAttribute("disabled")).toBe(false);
  });

  it("waits for the game settings before offering it or confirming", () => {
    mockGameSettings = { data: undefined, isLoading: true };
    openModal();

    expect(screen.queryByText("bringsWithCheckboxLabel")).toBeNull();
    expect(screen.getByRole("button", { name: "confirm" }).hasAttribute("disabled")).toBe(true);
  });
});
