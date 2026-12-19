"use client";

import { useState } from "react";
import Image, { type ImageProps } from "next/image";
import {
  getStorageImageSrc,
  type StorageImageVariant,
} from "@/utils/images";

interface StorageImageProps extends Omit<ImageProps, "src"> {
  src: string;
  variant: StorageImageVariant;
}

export function StorageImage({
  src,
  variant,
  alt,
  onError,
  ...props
}: StorageImageProps) {
  const resolvedSrc = getStorageImageSrc(src, variant);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const displaySrc = failedSrc === resolvedSrc ? src : resolvedSrc;

  return (
    <Image
      {...props}
      src={displaySrc}
      alt={alt}
      onError={(event) => {
        if (displaySrc !== src) {
          setFailedSrc(resolvedSrc);
        }
        onError?.(event);
      }}
    />
  );
}
