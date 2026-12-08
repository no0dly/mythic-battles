import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Card } from "@/types/database.types";
import { CARD_TYPES } from "@/types/constants";
import { CardPreviewDialog } from "../CardPreviewDialog";

vi.mock("../CardPreviewPanel", () => ({
  CardPreviewPanel: ({ card }: { card: Card }) => (
    <div data-testid="card-preview-panel">{card.unit_name}</div>
  ),
}));

const card: Card = {
  id: "550e8400-e29b-41d4-a716-446655440099",
  unit_name: "Zeus",
  unit_type: CARD_TYPES.GOD,
  cost: 5,
  amount_of_card_activations: 1,
  strategic_value: 10,
  talents: [],
  class: [],
  origin: null,
  extra: null,
  image_url: "/globe.svg",
  created_at: "2024-01-01T00:00:00Z",
  updated_at: "2024-01-01T00:00:00Z",
};

describe("CardPreviewDialog", () => {
  afterEach(() => {
    cleanup();
  });

  it("fits the viewport and scrolls tall content inside the dialog", () => {
    render(<CardPreviewDialog card={card} onClose={vi.fn()} />);

    const dialog = screen.getByRole("dialog");
    expect(dialog.className).toContain("max-h-[min(90dvh,calc(100svh-2rem))]");
    expect(dialog.className).toContain("overflow-hidden");
    const scrollRegion = screen.getByTestId("card-preview-panel").parentElement;
    expect(scrollRegion?.className).toContain("overflow-y-auto");
    expect(scrollRegion?.className).toContain("touch-scroll-y");
  });

  it("closes when the close control is activated", () => {
    const onClose = vi.fn();
    render(<CardPreviewDialog card={card} onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: "close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not render dialog content when no card is selected", () => {
    render(<CardPreviewDialog card={null} onClose={vi.fn()} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
