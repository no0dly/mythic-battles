import type { ValueOf } from "@/types/interfaces";
import {
  STORAGE_IMAGE_VARIANT,
  STORAGE_PUBLIC_OBJECT_PATH,
  STORAGE_THUMBNAIL_ROOT,
} from "./constants";

export type StorageImageVariant = ValueOf<typeof STORAGE_IMAGE_VARIANT>;

const getPublicStorageObjectPath = (imageUrl: string): string | null => {
  try {
    const url = new URL(imageUrl);
    if (!url.hostname.endsWith(".supabase.co")) {
      return null;
    }
    if (!url.pathname.startsWith(STORAGE_PUBLIC_OBJECT_PATH)) {
      return null;
    }

    return decodeURIComponent(
      url.pathname.slice(STORAGE_PUBLIC_OBJECT_PATH.length),
    );
  } catch {
    return null;
  }
};

export const getStorageImageSrc = (
  imageUrl: string,
  variant: StorageImageVariant,
): string => {
  const storagePath = getPublicStorageObjectPath(imageUrl);
  if (!storagePath) {
    return imageUrl;
  }

  const encodedPath = storagePath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");

  return `${STORAGE_THUMBNAIL_ROOT}/${variant}/${encodedPath}.webp`;
};
