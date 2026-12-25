import {
  neteaseConfigOverrideSchema,
  networkConfigOverrideSchema,
  upgradeLegacyWebConfig,
  type BackendAddress,
  type BackendPlatform,
  type WebConfig,
} from "@/types/settings/config";

import { cleanBackendHostInput, normalizeBackendConfig } from "../backendUrl";
import { webConfig } from "../env";

/** Request settings saved in Settings: `{ backend: { netease, qq }, network, netease }`. */
export const WEB_REQUEST_SETTINGS_KEY = "scopify-web-request-settings";

/** Keys used before the settings were split by platform, keyed by their old config section. */
export const LEGACY_WEB_SETTINGS_KEYS = {
  backend: "momo-web-backend-settings",
  qqBackend: "momo-web-qq-backend-settings",
  network: "momo-web-network-settings",
} as const;

type SettingsStorage = Pick<Storage, "getItem" | "removeItem" | "setItem">;

/** 已下线的托管后端域名，历史设置里残留时一律视为未配置 */
const DEPRECATED_BACKEND_HOSTS = new Set(["scopify-api.vercel.app"]);

/**
 * 判断地址是否指向已下线的托管后端
 * @param host - 用户保存的主机字段，可能带协议或端口
 */
function isDeprecatedBackendHost(host: unknown): boolean {
  if (typeof host !== "string") return false;
  return DEPRECATED_BACKEND_HOSTS.has(cleanBackendHostInput(host).host.toLowerCase());
}

/** 从已解析的设置对象里剔除指向已下线后端的平台地址，返回是否有改动 */
function dropDeprecatedBackends(settings: Record<string, unknown>): boolean {
  const backend = settings.backend;
  if (!isRecord(backend)) return false;
  let changed = false;
  for (const platform of Object.keys(backend)) {
    const address = backend[platform];
    if (isRecord(address) && isDeprecatedBackendHost(address.host)) {
      delete backend[platform];
      changed = true;
    }
  }
  if (changed && Object.keys(backend).length === 0) delete settings.backend;
  return changed;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseStoredObject(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return isRecord(parsed) ? parsed : null;
  } catch {
    // Malformed local cache falls back to defaults.
    return null;
  }
}

/**
 * Moves settings saved under the legacy flat keys into {@link WEB_REQUEST_SETTINGS_KEY}: the old
 * backend address becomes NetEase's, the old QQ address QQ's, and `randomCNIP` leaves the shared
 * network options for NetEase's. Runs only while the new key is absent, and drops the legacy keys
 * only after the new value is written, so a failed write never loses a saved address.
 */
export function migrateLegacyRequestSettings(storage: SettingsStorage): void {
  if (storage.getItem(WEB_REQUEST_SETTINGS_KEY) !== null) return;

  const legacy: Record<string, unknown> = {};
  for (const [section, key] of Object.entries(LEGACY_WEB_SETTINGS_KEYS)) {
    const value = parseStoredObject(storage.getItem(key));
    if (value) legacy[section] = value;
  }
  if (Object.keys(legacy).length === 0) return;

  const upgraded = upgradeLegacyWebConfig(legacy);
  dropDeprecatedBackends(upgraded);
  if (Object.keys(upgraded).length > 0) {
    storage.setItem(WEB_REQUEST_SETTINGS_KEY, JSON.stringify(upgraded));
  }
  for (const key of Object.values(LEGACY_WEB_SETTINGS_KEYS)) storage.removeItem(key);
}

let hasMigrated = false;

function readStoredSettings(): Record<string, unknown> | null {
  if (typeof window === "undefined") return null;
  try {
    if (!hasMigrated) {
      hasMigrated = true;
      migrateLegacyRequestSettings(localStorage);
    }
    return parseStoredObject(localStorage.getItem(WEB_REQUEST_SETTINGS_KEY));
  } catch {
    // Storage can be unavailable (private mode, blocked site data); defaults apply.
    return null;
  }
}

function readSection(section: string): Record<string, unknown> | null {
  const value = readStoredSettings()?.[section];
  return isRecord(value) ? value : null;
}

/** The platform's API address saved in Settings, or `null` when nothing valid is stored. */
export function loadStoredBackendAddress(platform: BackendPlatform): BackendAddress | null {
  const parsed = readSection("backend")?.[platform];
  if (!isRecord(parsed)) return null;

  const defaults = webConfig.backend[platform];
  const port =
    typeof parsed.port === "number" || typeof parsed.port === "string"
      ? Number(parsed.port)
      : Number.NaN;
  if (typeof parsed.host !== "string" || !Number.isFinite(port)) return null;

  const protocol =
    parsed.protocol === "https" || parsed.protocol === "http" ? parsed.protocol : defaults.protocol;
  const resolved = normalizeBackendConfig({ ...defaults, host: parsed.host, port, protocol });
  if (!resolved.ok) return null;
  if (isDeprecatedBackendHost(resolved.backend.host)) {
    scrubDeprecatedBackends();
    return null;
  }
  return resolved.backend;
}

/** 把本地存储里指向已下线后端的地址清掉，下次读取直接回落到默认值 */
function scrubDeprecatedBackends(): void {
  try {
    const settings = readStoredSettings();
    if (!settings || !dropDeprecatedBackends(settings)) return;
    if (Object.keys(settings).length === 0) localStorage.removeItem(WEB_REQUEST_SETTINGS_KEY);
    else localStorage.setItem(WEB_REQUEST_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // 存储不可用时保持只读回落，不影响本次请求
  }
}

/** Shared network fields saved in Settings; invalid fields are dropped. */
export function loadStoredNetworkConfig(): Partial<WebConfig["network"]> {
  const parsed = readSection("network");
  return parsed ? (networkConfigOverrideSchema.safeParse(parsed).data ?? {}) : {};
}

/** NetEase-only request fields saved in Settings; invalid fields are dropped. */
export function loadStoredNeteaseConfig(): Partial<WebConfig["netease"]> {
  const parsed = readSection("netease");
  return parsed ? (neteaseConfigOverrideSchema.safeParse(parsed).data ?? {}) : {};
}

/** Saves the request settings; the locale is kept by the i18n store instead. */
export function saveStoredRequestSettings(config: WebConfig): void {
  const { backend, netease, network } = config;
  localStorage.setItem(WEB_REQUEST_SETTINGS_KEY, JSON.stringify({ backend, network, netease }));
}
