import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CARD_ORIGIN, CARD_TYPES } from "@/types/constants";
import type { Card, CardOrigin } from "@/types/database.types";
import { UnitBanPicker } from "../UnitBanPicker";

const unit = (id: string, name: string, origin: CardOrigin = CARD_ORIGIN.POS): Card => ({
  id,
  unit_name: name,
  unit_type: CARD_TYPES.MONSTER,
  cost: 2,
  amount_of_card_activations: 1,
  strategic_value: 1,
  talents: [],
  class: [],
  origin,
  image_url: "",
  extra: null,
  created_at: "",
  updated_at: "",
});

const MEDUSA = unit("medusa", "Medusa");
const HYDRA = unit("hydra", "Hydra");
const CERBERUS = unit("cerberus", "Cerberus", CARD_ORIGIN.COR);

vi.mock("@/hooks", () => ({
  useDraftableUnits: () => ({
    unitsByOrigin: new Map([
      [CARD_ORIGIN.POS, [MEDUSA, HYDRA]],
      [CARD_ORIGIN.COR, [CERBERUS]],
    ]),
    cardsById: new Map([
      [MEDUSA.id, MEDUSA],
      [HYDRA.id, HYDRA],
      [CERBERUS.id, CERBERUS],
    ]),
    isLoading: false,
    isError: false,
  }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

describe("UnitBanPicker", () => {
  beforeAll(() => vi.stubGlobal("ResizeObserver", ResizeObserverStub));
  afterAll(() => vi.unstubAllGlobals());
  afterEach(cleanup);

  it("asks for expansions before listing units", () => {
    render(<UnitBanPicker origins={[]} excludedIds={[]} onChange={vi.fn()} />);

    expect(screen.getByText("banListPickExpansionsFirst")).toBeTruthy();
  });

  it("opens owned expansions and bans every unit in one expansion", () => {
    const onChange = vi.fn();
    render(
      <UnitBanPicker origins={[CARD_ORIGIN.POS]} excludedIds={[]} onChange={onChange} />
    );

    expect(screen.getByLabelText(/Medusa/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "banListBanAllInOrigin" }));

    expect(onChange).toHaveBeenCalledWith([MEDUSA.id, HYDRA.id]);
  });

  it("allows every banned unit in one expansion", () => {
    const onChange = vi.fn();
    render(
      <UnitBanPicker
        origins={[CARD_ORIGIN.POS]}
        excludedIds={[MEDUSA.id, HYDRA.id, CERBERUS.id]}
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "banListAllowAllInOrigin" }));

    expect(onChange).toHaveBeenCalledWith([CERBERUS.id]);
  });
});
