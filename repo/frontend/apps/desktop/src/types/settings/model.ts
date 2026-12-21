import type { AiModelId } from "@shared/contract/aiModels";
import type { DesktopHostConfig } from "@shared/contract";
import type { WebConfig } from "@/types/settings/config";
import type { TranslationKey } from "@/lib/i18n";

export type SettingsTabId =
  | "general"
  | "appearance"
  | "network"
  | "storage"
  | "desktop"
  | "shortcuts"
  | "notifications"
  | "experimental";

export interface SettingsTabDefinition {
  id: SettingsTabId;
  labelKey: TranslationKey;
}

export interface SettingsConfig {
  desktop: DesktopHostConfig | null;
  web: WebConfig;
}

type ConfigChangeHandler<Config> = <
  Section extends keyof Config,
  Key extends keyof Config[Section],
>(
  section: Section,
  key: Key,
  value: Config[Section][Key],
) => void;

export type DesktopSettingsChangeHandler = ConfigChangeHandler<DesktopHostConfig>;
export type WebSettingsChangeHandler = ConfigChangeHandler<WebConfig>;

export type AiModelGroupId = "runtime" | "automix";

export interface AiModelGroupDefinition {
  id: AiModelGroupId;
  modelIds: readonly AiModelId[];
}

export interface AiModelGroupSummary {
  readyCount: number;
  totalCount: number;
  installedBytes: number;
  totalBytes: number;
  downloadableIds: AiModelId[];
  deletableIds: AiModelId[];
  selectableIds: AiModelId[];
  busy: boolean;
}

export interface AiModelSelectionState {
  checked: boolean;
  indeterminate: boolean;
}

export interface AiModelSelectionSummary {
  count: number;
  totalBytes: number;
  downloadableIds: AiModelId[];
  deletableIds: AiModelId[];
  deletableBytes: number;
}
