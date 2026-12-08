import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useForm, useWatch } from "react-hook-form";
import { Form } from "@/components/ui/form";
import { BAN_MODE, CARD_ORIGIN, CARD_TYPES } from "@/types/constants";
import type { Card } from "@/types/database.types";
import { buildBanList, type PlayerBanList } from "@/utils/collections";
import type { DraftSettingsFormValues } from "@/app/draft-settings/components/DraftSettings/constants";
import { BanListField } from "../BanListField";

const unit = (id: string, name: string): Card => ({
  id,
  unit_name: name,
  unit_type: CARD_TYPES.MONSTER,
  cost: 2,
  amount_of_card_activations: 1,
  strategic_value: 1,
  talents: [],
  class: [],
  origin: CARD_ORIGIN.POS,
  image_url: "",
  extra: null,
  created_at: "",
  updated_at: "",
});

const UNITS = [unit("medusa", "Medusa"), unit("hydra", "Hydra"), unit("minotaur", "Minotaur")];

vi.mock("@/hooks", () => ({
  useDraftableUnits: () => ({
    unitsByOrigin: new Map([[CARD_ORIGIN.POS, UNITS]]),
    cardsById: new Map(UNITS.map((card) => [card.id, card])),
    isLoading: false,
    isError: false,
  }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      options?.name ? `${key}:${options.name}` : key,
  }),
}));

const MINE: PlayerBanList = { user_id: "me", display_name: "Anya", excluded_card_ids: ["medusa"] };
const FRIEND: PlayerBanList = { user_id: "f", display_name: "Boris", excluded_card_ids: ["medusa", "hydra"] };

const FORM_VALUES_TEST_ID = "form-values";

const formValues = () =>
  JSON.parse(screen.getByTestId(FORM_VALUES_TEST_ID).textContent ?? "{}") as DraftSettingsFormValues;

function Harness() {
  const form = useForm<DraftSettingsFormValues>({
    defaultValues: {
      origins: [CARD_ORIGIN.POS],
      ban_mode: BAN_MODE.MINE,
      excluded_card_ids: [],
    } as Partial<DraftSettingsFormValues> as DraftSettingsFormValues,
  });
  const mode = useWatch({ control: form.control, name: "ban_mode" });
  const values = useWatch({ control: form.control });
  // A new object on every render, like a refetch returning the same lists.
  const initialList = buildBanList(mode, [MINE, FRIEND]);

  return (
    <Form {...form}>
      <BanListField initialList={initialList} isLoading={false} isError={false} />
      <output data-testid={FORM_VALUES_TEST_ID}>{JSON.stringify(values)}</output>
    </Form>
  );
}

const bannedLabels = () =>
  screen.queryByRole("list", { name: "banListTitle" })
    ? Array.from(screen.getByRole("list", { name: "banListTitle" }).querySelectorAll("li")).map(
        (item) => item.textContent
      )
    : [];

const selectMode = (label: string) => fireEvent.mouseDown(screen.getByRole("tab", { name: label }));

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

describe("BanListField", () => {
  beforeAll(() => vi.stubGlobal("ResizeObserver", ResizeObserverStub));
  afterAll(() => vi.unstubAllGlobals());
  afterEach(cleanup);

  it("starts from the creator's saved list", () => {
    render(<Harness />);

    expect(bannedLabels()).toEqual(["Medusa"]);
    expect(formValues().excluded_card_ids).toEqual(["medusa"]);
  });

  it("combines everyone's lists and names whose list each unit came from", () => {
    render(<Harness />);
    selectMode("banModeCombined");

    expect(bannedLabels()).toEqual(["Medusa (Anya, Boris)", "Hydra (Boris)"]);
    expect(formValues().ban_mode).toBe(BAN_MODE.COMBINED);
  });

  it("is empty with no bans", () => {
    render(<Harness />);
    selectMode("banModeNone");

    expect(bannedLabels()).toEqual([]);
    expect(screen.getByText("banListEmpty")).not.toBeNull();
  });

  it("keeps manual edits across re-renders and drops them when the mode changes", () => {
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: "banListRemove:Medusa" }));
    // Owned expansions start open, so the unit checkboxes are already on the page.
    fireEvent.click(screen.getByRole("checkbox", { name: /Minotaur/ }));

    expect(bannedLabels()).toEqual(["Minotaur"]);
    expect(formValues().excluded_card_ids).toEqual(["minotaur"]);

    selectMode("banModeNone");
    selectMode("banModeMine");

    expect(bannedLabels()).toEqual(["Medusa"]);
  });
});
