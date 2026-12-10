import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { Form } from "@/components/ui/form";
import type { DraftSettingsFormValues } from "@/app/draft-settings/components/DraftSettings/constants";
import { RulebookDraftSequenceField } from "../RulebookDraftSequenceField";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

function Harness() {
  const form = useForm<DraftSettingsFormValues>({
    defaultValues: { rulebook_draft_sequence: false } as DraftSettingsFormValues,
  });
  return (
    <Form {...form}>
      <RulebookDraftSequenceField control={form.control} />
    </Form>
  );
}

describe("RulebookDraftSequenceField", () => {
  afterEach(() => cleanup());

  it("opens the help copy on click for touch-friendly access", () => {
    render(<Harness />);

    expect(screen.queryByText("rulebookDraftSequenceTooltip")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "rulebookDraftSequenceInfo" })
    );
    expect(screen.getByText("rulebookDraftSequenceTooltip")).toBeTruthy();
  });
});
