import type { ReactEventHandler } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StorageImage } from "../StorageImage";
import { STORAGE_IMAGE_VARIANT } from "@/utils/images";

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    onError,
  }: {
    src: string;
    alt: string;
    onError?: ReactEventHandler<HTMLImageElement>;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} onError={onError} />
  ),
}));

const SUPABASE_CARD_URL =
  "https://xlzywbaaazcbkghoywse.supabase.co/storage/v1/object/public/mythic-creatures/Ariadne.jpg";

describe("StorageImage", () => {
  afterEach(() => {
    cleanup();
  });

  it("requests the local thumbnail for a public Storage URL", () => {
    render(
      <StorageImage
        src={SUPABASE_CARD_URL}
        variant={STORAGE_IMAGE_VARIANT.THUMB}
        alt="Ariadne"
        width={400}
        height={400}
      />,
    );

    expect(
      screen.getByRole("img", { name: "Ariadne" }).getAttribute("src"),
    ).toBe("/thumbs/thumb/mythic-creatures/Ariadne.jpg.webp");
  });

  it("falls back to the original Storage URL when the generated file is missing", () => {
    render(
      <StorageImage
        src={SUPABASE_CARD_URL}
        variant={STORAGE_IMAGE_VARIANT.PREVIEW}
        alt="Ariadne"
        width={900}
        height={900}
      />,
    );

    const image = screen.getByRole("img", { name: "Ariadne" });
    expect(image.getAttribute("src")).toBe(
      "/thumbs/preview/mythic-creatures/Ariadne.jpg.webp",
    );

    fireEvent.error(image);

    expect(
      screen.getByRole("img", { name: "Ariadne" }).getAttribute("src"),
    ).toBe(SUPABASE_CARD_URL);
  });
});
