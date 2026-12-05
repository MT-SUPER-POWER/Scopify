"use client";

import { FOLIA_ASSETS_CHANGED_EVENT } from "@/constants/foliaAssets";
import { useCallback, useEffect, useRef, useState } from "react";

import type {
  MonetBackgroundImage,
  MonetPortraitImage,
  StoredCustomLyricsFont,
  StoredMonetBackgroundImage,
  StoredMonetPortraitImage,
} from "@/components/lyrics/folia/src/types";
import {
  buildStoredFoliaImage,
  clearMonetBackgroundImage,
  clearMonetPortraitImage,
  isSupportedFoliaImageFile,
  loadFoliaStoredAssets,
  restoreFoliaFont,
  saveMonetBackgroundImage,
  saveMonetPortraitImage,
  uploadAndRegisterFoliaFont,
} from "@/lib/lyrics/foliaAssetStorage";
import { useLyricStageStore } from "@/store/module/lyrics";
import type { FoliaStageAssets, FoliaStageAssetMutationResult } from "@/types/lyrics/folia/assets";

export function useFoliaStageAssets(): FoliaStageAssets {
  const [monetBackgroundImage, setMonetBackgroundImage] = useState<MonetBackgroundImage | null>(
    null,
  );
  const [monetPortraitImage, setMonetPortraitImage] = useState<MonetPortraitImage | null>(null);
  const [lyricsCustomFont, setLyricsCustomFont] = useState<StoredCustomLyricsFont | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const backgroundUrlRef = useRef<string | null>(null);
  const portraitUrlRef = useRef<string | null>(null);

  const replaceBackgroundImage = useCallback((image: StoredMonetBackgroundImage | null) => {
    if (backgroundUrlRef.current) URL.revokeObjectURL(backgroundUrlRef.current);
    backgroundUrlRef.current = image ? URL.createObjectURL(image.blob) : null;
    setMonetBackgroundImage(
      image && backgroundUrlRef.current
        ? { id: image.id, name: image.name, url: backgroundUrlRef.current }
        : null,
    );
  }, []);
  const replacePortraitImage = useCallback((image: StoredMonetPortraitImage | null) => {
    if (portraitUrlRef.current) URL.revokeObjectURL(portraitUrlRef.current);
    portraitUrlRef.current = image ? URL.createObjectURL(image.blob) : null;
    setMonetPortraitImage(
      image && portraitUrlRef.current
        ? { id: image.id, name: image.name, url: portraitUrlRef.current }
        : null,
    );
  }, []);

  useEffect(() => {
    let cancelled = false;
    let revision = 0;
    const reload = () => {
      const request = ++revision;
      void loadFoliaStoredAssets()
        .then(async (assets) => {
          const font = await restoreFoliaFont(assets.uploadedFont);
          if (cancelled || request !== revision) return;
          replaceBackgroundImage(assets.backgroundImage);
          replacePortraitImage(assets.portraitImage);
          setLyricsCustomFont(font);
        })
        .catch((error) => console.warn("[folia-stage] failed to load local assets", error))
        .finally(() => {
          if (!cancelled && request === revision) setIsLoading(false);
        });
    };
    window.addEventListener(FOLIA_ASSETS_CHANGED_EVENT, reload);
    reload();
    return () => {
      cancelled = true;
      window.removeEventListener(FOLIA_ASSETS_CHANGED_EVENT, reload);
      if (backgroundUrlRef.current) URL.revokeObjectURL(backgroundUrlRef.current);
      if (portraitUrlRef.current) URL.revokeObjectURL(portraitUrlRef.current);
    };
  }, [replaceBackgroundImage, replacePortraitImage]);

  return {
    clearMonetBackgroundImage: async () => {
      await clearMonetBackgroundImage();
      replaceBackgroundImage(null);
      useLyricStageStore.getState().patchMonetBackground({ backgroundSource: "cover-derived" });
    },
    clearMonetPortraitImage: async () => {
      await clearMonetPortraitImage();
      replacePortraitImage(null);
      useLyricStageStore.getState().patchTuning("monet", { portraitSource: "cover" });
    },
    isLoadingMonetBackgroundImage: isLoading,
    isLoadingMonetPortraitImage: isLoading,
    lyricsCustomFont,
    monetBackgroundImage,
    monetPortraitImage,
    uploadLyricsFont: async (file) => {
      try {
        const font = await uploadAndRegisterFoliaFont(file);
        setLyricsCustomFont(font);
        return { font, ok: true };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : "Font import failed." };
      }
    },
    uploadMonetBackgroundImage: async (files) => {
      const error = validateImages(files.slice(0, 1));
      if (error) return error;
      const image = buildStoredFoliaImage<StoredMonetBackgroundImage>(files[0]);
      await saveMonetBackgroundImage(image);
      replaceBackgroundImage(image);
      return { ok: true };
    },
    uploadMonetPortraitImage: async (files) => {
      const error = validateImages(files.slice(0, 1));
      if (error) return error;
      const image = buildStoredFoliaImage<StoredMonetPortraitImage>(files[0]);
      await saveMonetPortraitImage(image);
      replacePortraitImage(image);
      return { ok: true };
    },
  };
}

function validateImages(files: File[]): FoliaStageAssetMutationResult | null {
  if (files.length === 0) return { ok: false, error: "Select an image file." };
  if (!files.every(isSupportedFoliaImageFile)) {
    return { ok: false, error: "Unsupported image format." };
  }
  return null;
}
