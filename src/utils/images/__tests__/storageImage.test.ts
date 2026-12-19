import { describe, expect, it } from "vitest";
import { STORAGE_IMAGE_VARIANT } from "../constants";
import { getStorageImageSrc } from "../storageImage";

const SUPABASE_CARD_URL =
  "https://xlzywbaaazcbkghoywse.supabase.co/storage/v1/object/public/mythic-creatures/Ariadne.jpg";

describe("getStorageImageSrc", () => {
  it("maps a public Supabase card URL to a local thumbnail", () => {
    expect(
      getStorageImageSrc(SUPABASE_CARD_URL, STORAGE_IMAGE_VARIANT.THUMB),
    ).toBe("/thumbs/thumb/mythic-creatures/Ariadne.jpg.webp");
  });

  it("maps a public Supabase card URL to a local preview", () => {
    expect(
      getStorageImageSrc(SUPABASE_CARD_URL, STORAGE_IMAGE_VARIANT.PREVIEW),
    ).toBe("/thumbs/preview/mythic-creatures/Ariadne.jpg.webp");
  });

  it("encodes spaces and keeps nested map folders", () => {
    expect(
      getStorageImageSrc(
        "https://xlzywbaaazcbkghoywse.supabase.co/storage/v1/object/public/mythic-creatures/maps/COR-Minos Labyrinth.jpg",
        STORAGE_IMAGE_VARIANT.THUMB,
      ),
    ).toBe("/thumbs/thumb/mythic-creatures/maps/COR-Minos%20Labyrinth.jpg.webp");
  });

  it("encodes ampersands in file names", () => {
    expect(
      getStorageImageSrc(
        "https://xlzywbaaazcbkghoywse.supabase.co/storage/v1/object/public/mythic-creatures/Geri&Freki.jpg",
        STORAGE_IMAGE_VARIANT.THUMB,
      ),
    ).toBe("/thumbs/thumb/mythic-creatures/Geri%26Freki.jpg.webp");
  });

  it("keeps the original extension so jpg and png files do not collide", () => {
    expect(
      getStorageImageSrc(
        "https://xlzywbaaazcbkghoywse.supabase.co/storage/v1/object/public/mythic-creatures/Sphinx.JPG",
        STORAGE_IMAGE_VARIANT.THUMB,
      ),
    ).toBe("/thumbs/thumb/mythic-creatures/Sphinx.JPG.webp");
    expect(
      getStorageImageSrc(
        "https://xlzywbaaazcbkghoywse.supabase.co/storage/v1/object/public/mythic-creatures/Sphinx.png",
        STORAGE_IMAGE_VARIANT.THUMB,
      ),
    ).toBe("/thumbs/thumb/mythic-creatures/Sphinx.png.webp");
  });

  it("leaves local and third-party URLs unchanged", () => {
    expect(
      getStorageImageSrc("/globe.svg", STORAGE_IMAGE_VARIANT.THUMB),
    ).toBe("/globe.svg");
    expect(
      getStorageImageSrc(
        "https://i.imgur.com/avatar.jpg",
        STORAGE_IMAGE_VARIANT.THUMB,
      ),
    ).toBe("https://i.imgur.com/avatar.jpg");
  });
});
