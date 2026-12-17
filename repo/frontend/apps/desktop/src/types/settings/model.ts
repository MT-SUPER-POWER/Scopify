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
