import { z } from "zod";
import type { DesktopHostConfig } from "@shared/contract";
import {
  DEFAULT_DESKTOP_MCP_CONFIG,
  MCP_CAPABILITY_VALUES,
  type McpCapability,
} from "../shared/contract/mcp";

export const ELECTRON_PROXY_MODES = ["system", "direct", "custom"] as const;
export const DEFAULT_DESKTOP_HOST_CONFIG = {
  app: {
    gpuAcceleration: true,
    devTools: false,
    closeAction: 2,
  },
  backend: {
    netease: {
      autoStart: true,
      port: 3838,
    },
    qq: {
      autoStart: true,
      port: 3200,
    },
  },
  frontend: {
    devPort: 5173,
    host: "127.0.0.1",
  },
  logging: {
    dir: "",
    level: "info",
    format: "[{y}-{m}-{d} {h}:{i}:{s}.{ms}] [{level}] {text}",
    keepDays: 7,
    maxSizeMB: 16,
  },
  mcp: {
    ...DEFAULT_DESKTOP_MCP_CONFIG,
    capabilities: [...DEFAULT_DESKTOP_MCP_CONFIG.capabilities],
  },
  network: {
    proxyMode: "system",
    proxyUrl: "",
  },
  cache: {
    dir: "",
    page: {
      enabled: true,
      maxSizeMB: 256,
      ttlMinutes: 360,
      searchTtlMinutes: 30,
    },
    playback: {
      enabled: true,
      maxSizeMB: 64,
      maxEntries: 200,
      urlTtlMinutes: 30,
      lyricTtlMinutes: 1440,
    },
    motionCover: {
      source: "amFirst",
      maxSizeMB: 300,
    },
  },
  discord: {
    enabled: true,
    applicationId: "1536959813114658836",
  },
  updater: {
    allowPrerelease: false,
    checkOnStartup: true,
    autoDownload: false,
  },
} as const satisfies DesktopHostConfig;

function toRecord(value: unknown): Record<string, unknown> {
  return z.record(z.string(), z.unknown()).safeParse(value).data ?? {};
}

function normalizedBoolean(defaultValue: boolean) {
  return z.preprocess((value) => {
    if (typeof value === "boolean") return value;
    if (value === "true") return true;
    if (value === "false") return false;
    return undefined;
  }, z.boolean().default(defaultValue));
}

function positiveNumber(defaultValue: number) {
  return z.preprocess((value) => {
    const numberValue = Number(value);
    return Number.isFinite(numberValue) && numberValue > 0 ? numberValue : undefined;
  }, z.number().default(defaultValue));
}

function portNumber(defaultValue: number) {
  return z.preprocess((value) => {
    const numberValue = Number(value);
    return Number.isInteger(numberValue) && numberValue >= 1 && numberValue <= 65535
      ? numberValue
      : undefined;
  }, z.number().default(defaultValue));
}

function trimmedString(defaultValue: string, allowEmpty = false) {
  return z.preprocess((value) => {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    return allowEmpty || trimmed ? trimmed : undefined;
  }, z.string().default(defaultValue));
}

const knownMcpCapabilities = new Set<string>(MCP_CAPABILITY_VALUES);

/**
 * MCP is local-only. Keep its public policy in YAML, while the access token
 * remains exclusively in Electron safe storage. Unknown capability names are
 * removed rather than letting an older config grant a future permission.
 */
function normalizeMcpConfig(value: unknown): Record<string, unknown> {
  const mcp = toRecord(value);
  const capabilityValues = Array.isArray(mcp.capabilities) ? mcp.capabilities : null;
  const capabilities = capabilityValues?.filter(
    (capability): capability is McpCapability =>
      typeof capability === "string" && knownMcpCapabilities.has(capability),
  );

  return {
    // A missing field comes from older config and keeps the safe read-only
    // default. A supplied list is filtered fail-closed, including an empty one.
    capabilities: capabilities
      ? [...new Set(capabilities)]
      : [...DEFAULT_DESKTOP_HOST_CONFIG.mcp.capabilities],
    enabled: mcp.enabled,
    port: mcp.port,
  };
}

function normalizeCacheConfig(value: unknown): Record<string, unknown> {
  const cache = toRecord(value);
  const page = toRecord(cache.page);
  const playback = toRecord(cache.playback);

  // Flat cache keys were used through v1. Keep reading them so existing YAML files
  // become the new scoped configuration on their next save.
  return {
    dir: cache.dir,
    page: {
      enabled: page.enabled ?? cache.enabled,
      maxSizeMB: page.maxSizeMB ?? cache.maxSizeMB,
      ttlMinutes: page.ttlMinutes ?? cache.pageTtlMinutes,
      searchTtlMinutes: page.searchTtlMinutes ?? cache.searchTtlMinutes,
    },
    playback: {
      enabled: playback.enabled ?? cache.enabled,
      maxSizeMB: playback.maxSizeMB,
      maxEntries: playback.maxEntries,
      urlTtlMinutes: playback.urlTtlMinutes,
      lyricTtlMinutes: playback.lyricTtlMinutes,
    },
    motionCover: cache.motionCover,
  };
}

function backendEntry(defaults: { autoStart: boolean; port: number }) {
  return z.preprocess(
    toRecord,
    z.object({
      autoStart: normalizedBoolean(defaults.autoStart),
      port: portNumber(defaults.port),
    }),
  );
}

/** Through v3.4 `backend` held the NetEase API's flat `autoStart` / `port`; read them as `netease`. */
function normalizeBackendConfig(value: unknown): Record<string, unknown> {
  const backend = toRecord(value);
  const isLegacy = "autoStart" in backend || "port" in backend;
  return {
    netease: isLegacy ? { autoStart: backend.autoStart, port: backend.port } : backend.netease,
    qq: backend.qq,
  };
}

export const desktopHostConfigSchema = z.preprocess(
  toRecord,
  z
    .object({
      app: z.preprocess(
        toRecord,
        z.object({
          gpuAcceleration: normalizedBoolean(DEFAULT_DESKTOP_HOST_CONFIG.app.gpuAcceleration),
          devTools: normalizedBoolean(DEFAULT_DESKTOP_HOST_CONFIG.app.devTools),
          closeAction: z
            .union([z.literal(0), z.literal(1), z.literal(2)])
            .catch(DEFAULT_DESKTOP_HOST_CONFIG.app.closeAction),
        }),
      ),
      backend: z.preprocess(
        normalizeBackendConfig,
        z.object({
          netease: backendEntry(DEFAULT_DESKTOP_HOST_CONFIG.backend.netease),
          qq: backendEntry(DEFAULT_DESKTOP_HOST_CONFIG.backend.qq),
        }),
      ),
      frontend: z.preprocess(
        toRecord,
        z.object({
          devPort: portNumber(DEFAULT_DESKTOP_HOST_CONFIG.frontend.devPort),
          host: trimmedString(DEFAULT_DESKTOP_HOST_CONFIG.frontend.host),
        }),
      ),
      logging: z.preprocess(
        toRecord,
        z.object({
          dir: trimmedString(DEFAULT_DESKTOP_HOST_CONFIG.logging.dir, true),
          level: z
            .enum(["debug", "info", "warn", "error"])
            .catch(DEFAULT_DESKTOP_HOST_CONFIG.logging.level),
          format: trimmedString(DEFAULT_DESKTOP_HOST_CONFIG.logging.format, true),
          keepDays: positiveNumber(DEFAULT_DESKTOP_HOST_CONFIG.logging.keepDays),
          maxSizeMB: positiveNumber(DEFAULT_DESKTOP_HOST_CONFIG.logging.maxSizeMB),
        }),
      ),
      mcp: z.preprocess(
        normalizeMcpConfig,
        z.object({
          capabilities: z
            .array(z.enum(MCP_CAPABILITY_VALUES))
            .default([...DEFAULT_DESKTOP_HOST_CONFIG.mcp.capabilities]),
          enabled: normalizedBoolean(DEFAULT_DESKTOP_HOST_CONFIG.mcp.enabled),
          port: portNumber(DEFAULT_DESKTOP_HOST_CONFIG.mcp.port),
        }),
      ),
      network: z.preprocess(
        toRecord,
        z.object({
          proxyMode: z
            .enum(ELECTRON_PROXY_MODES)
            .catch(DEFAULT_DESKTOP_HOST_CONFIG.network.proxyMode),
          proxyUrl: trimmedString(DEFAULT_DESKTOP_HOST_CONFIG.network.proxyUrl, true),
        }),
      ),
      cache: z.preprocess(
        normalizeCacheConfig,
        z.object({
          dir: trimmedString(DEFAULT_DESKTOP_HOST_CONFIG.cache.dir, true),
          page: z.preprocess(
            toRecord,
            z.object({
              enabled: normalizedBoolean(DEFAULT_DESKTOP_HOST_CONFIG.cache.page.enabled),
              maxSizeMB: positiveNumber(DEFAULT_DESKTOP_HOST_CONFIG.cache.page.maxSizeMB),
              ttlMinutes: positiveNumber(DEFAULT_DESKTOP_HOST_CONFIG.cache.page.ttlMinutes),
              searchTtlMinutes: positiveNumber(
                DEFAULT_DESKTOP_HOST_CONFIG.cache.page.searchTtlMinutes,
              ),
            }),
          ),
          playback: z.preprocess(
            toRecord,
            z.object({
              enabled: normalizedBoolean(DEFAULT_DESKTOP_HOST_CONFIG.cache.playback.enabled),
              maxSizeMB: positiveNumber(DEFAULT_DESKTOP_HOST_CONFIG.cache.playback.maxSizeMB),
              maxEntries: positiveNumber(DEFAULT_DESKTOP_HOST_CONFIG.cache.playback.maxEntries),
              urlTtlMinutes: positiveNumber(
                DEFAULT_DESKTOP_HOST_CONFIG.cache.playback.urlTtlMinutes,
              ),
              lyricTtlMinutes: positiveNumber(
                DEFAULT_DESKTOP_HOST_CONFIG.cache.playback.lyricTtlMinutes,
              ),
            }),
          ),
          motionCover: z.preprocess(
            toRecord,
            z.object({
              source: z
                .enum(["off", "ncm", "am", "amFirst"])
                .catch(DEFAULT_DESKTOP_HOST_CONFIG.cache.motionCover.source),
              maxSizeMB: positiveNumber(DEFAULT_DESKTOP_HOST_CONFIG.cache.motionCover.maxSizeMB),
            }),
          ),
        }),
      ),
      discord: z.preprocess(
        toRecord,
        z.object({
          enabled: normalizedBoolean(DEFAULT_DESKTOP_HOST_CONFIG.discord.enabled),
          applicationId: trimmedString(DEFAULT_DESKTOP_HOST_CONFIG.discord.applicationId, true),
        }),
      ),
      updater: z.preprocess(
        toRecord,
        z.object({
          allowPrerelease: normalizedBoolean(DEFAULT_DESKTOP_HOST_CONFIG.updater.allowPrerelease),
          checkOnStartup: normalizedBoolean(DEFAULT_DESKTOP_HOST_CONFIG.updater.checkOnStartup),
          autoDownload: normalizedBoolean(DEFAULT_DESKTOP_HOST_CONFIG.updater.autoDownload),
        }),
      ),
    })
    .strip(),
);

export function normalizeDesktopHostConfig(input?: unknown): DesktopHostConfig {
  return desktopHostConfigSchema.parse(input ?? {});
}
