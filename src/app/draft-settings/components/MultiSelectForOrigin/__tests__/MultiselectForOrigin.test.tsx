import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useForm, useWatch } from "react-hook-form";
import { Form } from "@/components/ui/form";
import { ALL_VALUE, CARD_ORIGIN } from "@/types/constants";
import type { CardOrigin } from "@/types/database.types";
import type { DraftSettingsFormValues } from "@/app/draft-settings/components/DraftSettings/constants";
import { MultiSelectForOriginField } from "../MultiselectForOrigin";

let mockCollection: { owned_origins: CardOrigin[] } | null = null;

vi.mock("@/trpc/client", () => ({
  api: {
    collections: {
      get: {
        useQuery: (_input: unknown, opts: { select: (data: unknown) => unknown }) => ({
          data: opts.select(mockCollection),
          isLoading: false,
          isError: false,
        }),
      },
    },
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

function Harness({ initial = [ALL_VALUE] }: { initial?: DraftSettingsFormValues["origins"] }) {
  const form = useForm<DraftSettingsFormValues>({
    defaultValues: { origins: initial } as DraftSettingsFormValues,
  });
  const origins = useWatch({ control: form.control, name: "origins" });

  return (
    <Form {...form}>
      <MultiSelectForOriginField control={form.control} labelKey="origin" />
      <output data-testid="origins">{JSON.stringify(origins)}</output>
      <button type="button" onClick={() => form.setValue("origins", [CARD_ORIGIN.COR, CARD_ORIGIN.ASG])}>
        pick unowned
      </button>
    </Form>
  );
}

const submitted = () => JSON.parse(screen.getByTestId("origins").textContent ?? "[]");
const showAll = () => screen.getByRole("checkbox", { name: "showAllExpansions" });

describe("MultiSelectForOriginField", () => {
  afterEach(() => {
    cleanup();
    mockCollection = null;
  });

  it("keeps 'all' for a user without a saved collection, also with show all on", async () => {
    render(<Harness />);

    expect(submitted()).toEqual([ALL_VALUE]);
    fireEvent.click(showAll());
    await waitFor(() => expect(submitted()).toEqual([ALL_VALUE]));
  });

  it("preselects the owned expansions as explicit origins", async () => {
    mockCollection = { owned_origins: [CARD_ORIGIN.POS, CARD_ORIGIN.COR] };
    render(<Harness />);

    await waitFor(() => expect(submitted()).toEqual([CARD_ORIGIN.COR, CARD_ORIGIN.POS]));
  });

  it("removes unowned expansions from the selection when show all is turned off", async () => {
    mockCollection = { owned_origins: [CARD_ORIGIN.COR, CARD_ORIGIN.POS] };
    render(<Harness />);

    fireEvent.click(showAll());
    fireEvent.click(screen.getByRole("button", { name: "pick unowned" }));
    expect(submitted()).toEqual([CARD_ORIGIN.COR, CARD_ORIGIN.ASG]);

    fireEvent.click(showAll());
    await waitFor(() => expect(submitted()).toEqual([CARD_ORIGIN.COR]));
  });

  it("always shows a hint that links to the collection on the profile", () => {
    render(<Harness />);

    const link = screen.getByRole("link", { name: "originCollectionHintLink" });
    expect(link.getAttribute("href")).toBe("/profile#collection");
    expect(link.closest("p")?.textContent).toBe("originCollectionHint originCollectionHintLink");
  });
});
