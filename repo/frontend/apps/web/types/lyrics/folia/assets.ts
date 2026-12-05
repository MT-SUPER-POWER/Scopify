import type {
  MonetBackgroundImage,
  MonetPortraitImage,
  StoredCustomLyricsFont,
  StoredMonetBackgroundImage,
  StoredMonetPortraitImage,
} from "@/components/lyrics/folia/src/types";

export interface StoredUploadedFoliaFont {
  blob: Blob;
  createdAt: number;
  family: string;
  id: string;
  label: string;
  mimeType: string;
  name: string;
}

export interface FoliaStageAssets {
  clearMonetBackgroundImage: () => Promise<void>;
  clearMonetPortraitImage: () => Promise<void>;
  isLoadingMonetBackgroundImage: boolean;
  isLoadingMonetPortraitImage: boolean;
  lyricsCustomFont: StoredCustomLyricsFont | null;
  monetBackgroundImage: MonetBackgroundImage | null;
  monetPortraitImage: MonetPortraitImage | null;
  uploadLyricsFont: (file: File) => Promise<FoliaStageAssetMutationResult>;
  uploadMonetBackgroundImage: (files: File[]) => Promise<FoliaStageAssetMutationResult>;
  uploadMonetPortraitImage: (files: File[]) => Promise<FoliaStageAssetMutationResult>;
}

export interface FoliaStageAssetMutationResult {
  error?: string;
  font?: StoredCustomLyricsFont;
  ok: boolean;
}

export interface FoliaStoredAssets {
  backgroundImage: StoredMonetBackgroundImage | null;
  portraitImage: StoredMonetPortraitImage | null;
  uploadedFont: StoredUploadedFoliaFont | null;
}

export interface FoliaLocalFontData {
  family: string;
  fullName: string;
  postscriptName: string;
  style: string;
}
