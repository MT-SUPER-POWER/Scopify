import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from "axios";
import type { DesktopBackendState, DesktopBackendStatus } from "@shared/contract";

import type { RuntimeBackend } from "@/lib/runtime/types";
import type { ApiRequestConfig } from "@/types/network/model";
import { webConfigSchema, type BackendPlatform, type WebConfig } from "@/types/settings/config";

import { ApiError, toApiError } from "../apiError";
import { buildBackendBaseUrl, normalizeBackendConfig } from "../backendUrl";
import { webConfig } from "../env";
import { reportFailure } from "../errorTracking";
import {
  loadStoredBackendAddress,
  loadStoredNeteaseConfig,
  loadStoredNetworkConfig,
} from "./storedSettings";

export interface ApiClientOptions<C extends ApiRequestConfig> {
  /**
   * The platform whose `backend.<platform>` address is used when no Desktop-managed API is
   * running; also the provider name added to failure reports.
   */
  platform: BackendPlatform;
  /** The Desktop-managed API; its origin wins while it runs. */
  desktopBackend?: RuntimeBackend;
  /** Whether browser cookies go along with cross-origin requests; defaults to true. */
  withCredentials?: boolean;
  /** Platform-specific request preparation, such as session and default parameters. */
  prepareRequest?: (config: InternalAxiosRequestConfig & C, settings: RequestSettings) => void;
  /** True when a 2xx body still reports failure under the platform's own convention. */
  isBusinessFailure?: (data: unknown, config: C) => boolean;
  /** Platform reaction to a failed request, before it is reported. */
  onError?: (error: ApiError) => void;
}

export interface ApiClient<C extends ApiRequestConfig> {
  /** The axios instance, for callers that need the full response. */
  readonly instance: AxiosInstance;
  /** The base URL requests currently go to. */
  getBaseUrl(): string;
  /**
   * The base URL once the Desktop-managed API has settled: waits while it is still starting
   * so an early request never goes to the stored fallback address.
   */
  resolveBaseUrl(signal?: AbortSignal): Promise<string>;
  /** Sends a request and returns only the response body. */
  requestData<T>(config: C): Promise<T>;
  /** Types a request config for this client without sending it. */
  requestConfig<D = unknown>(config: C & ApiRequestConfig<D>): C & ApiRequestConfig<D>;
}

/** Request options in effect: the shared network options and each platform's own. */
export type RequestSettings = Pick<WebConfig, "netease" | "network">;

/**
 * The config carried by an `app-config-updated` event. A payload in the flat shape used before
 * addresses were split by platform is lifted into the current shape.
 */
function readWebConfigEvent(event: Event): WebConfig | null {
  const detail = (event as CustomEvent<unknown>).detail;
  if (typeof detail !== "object" || detail === null) return null;
  return webConfigSchema.safeParse(detail).data ?? null;
}

let runtimeRequestSettings: RequestSettings = {
  network: { ...webConfig.network },
  netease: { ...webConfig.netease },
};

function getRequestSettings(): RequestSettings {
  return {
    network: { ...runtimeRequestSettings.network, ...loadStoredNetworkConfig() },
    netease: { ...runtimeRequestSettings.netease, ...loadStoredNeteaseConfig() },
  };
}

if (typeof window !== "undefined") {
  window.addEventListener("app-config-updated", (event) => {
    const next = readWebConfigEvent(event);
    if (next)
      runtimeRequestSettings = { network: { ...next.network }, netease: { ...next.netease } };
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function businessMessage(data: unknown) {
  if (!isRecord(data)) return "Business request failed";
  if (typeof data.msg === "string" && data.msg) return data.msg;
  if (typeof data.message === "string" && data.message) return data.message;
  return "Business request failed";
}

function createRequestTraceId() {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `request-${Date.now()}-${Math.random().toString(16).slice(2)}`
  );
}

function reportRequestError(provider: string, error: ApiError) {
  reportFailure({
    context: {
      provider,
      ...(error.config?.method ? { method: error.config.method } : {}),
      ...(error.config?.errorContext ? { requestContext: error.config.errorContext } : {}),
      ...(error.status === undefined ? {} : { status: error.status }),
      ...(error.config?.url ? { url: error.config.url } : {}),
    },
    error,
    event: "transport.request_failed",
    message: `API request failed: ${error.message}`,
    source: "transport",
  });
}

/** How long a request waits for a still-starting Desktop API before using the configured address. */
const DESKTOP_BACKEND_SETTLE_TIMEOUT_MS = 5_000;

/**
 * Tracks where one platform's requests go: the configured address, replaced by the
 * Desktop-managed API's origin while that API runs.
 *
 * `resolveBaseUrl` additionally waits for the Desktop API's first status and, while it is
 * still starting, for it to settle, because the status arrives over IPC after the client exists.
 */
function createBaseUrlSource(
  platform: BackendPlatform,
  desktopBackend?: RuntimeBackend,
  onOriginChanged?: (url: string) => void,
) {
  let configured = loadStoredBackendAddress(platform) ?? webConfig.backend[platform];
  let desktopOrigin: string | null = null;
  let backendState: DesktopBackendState | null = null;
  const settledWaiters = new Set<() => void>();
  let initialStatusReady: Promise<void> = Promise.resolve();

  const getBaseUrl = () => desktopOrigin ?? buildBackendBaseUrl(configured);

  if (typeof window !== "undefined") {
    window.addEventListener("app-config-updated", (event) => {
      const next = readWebConfigEvent(event)?.backend[platform];
      if (!next) return;
      const resolved = normalizeBackendConfig(next);
      configured = resolved.ok ? resolved.backend : { ...next };
    });

    if (desktopBackend) {
      const track = (status: DesktopBackendStatus | null) => {
        const previousUrl = getBaseUrl();
        backendState = status?.state ?? null;
        // Only a disabled API hands requests back to the configured address; a restart keeps the origin.
        if (status?.state === "disabled") desktopOrigin = null;
        if (status?.state === "running" && status.origin) desktopOrigin = status.origin;
        const nextUrl = getBaseUrl();
        if (nextUrl !== previousUrl) onOriginChanged?.(nextUrl);
        if (status === null || status.state !== "starting") {
          for (const notify of [...settledWaiters]) notify();
        }
      };
      // Subscribe first so no transition between the snapshot and the subscription is missed.
      desktopBackend.onStatusChanged(track);
      initialStatusReady = Promise.resolve(desktopBackend.getStatus()).then(track, () => {});
    }
  }

  /** 等待托管后端从 starting/stopped 进入稳定状态，超时或取消后按当前地址继续 */
  async function resolveBaseUrl(signal?: AbortSignal): Promise<string> {
    if (!desktopBackend) return getBaseUrl();
    await initialStatusReady;
    const isPending = () =>
      desktopOrigin === null && (backendState === "starting" || backendState === "stopped");
    if (!isPending()) return getBaseUrl();

    await new Promise<void>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = () => {
        settledWaiters.delete(onSettled);
        signal?.removeEventListener("abort", onAbort);
        if (timer !== undefined) clearTimeout(timer);
      };
      const onSettled = () => {
        finish();
        resolve();
      };
      const onAbort = () => {
        finish();
        reject(signal?.reason);
      };
      settledWaiters.add(onSettled);
      timer = setTimeout(onSettled, DESKTOP_BACKEND_SETTLE_TIMEOUT_MS);
      if (signal?.aborted) onAbort();
      else signal?.addEventListener("abort", onAbort, { once: true });
    });
    return getBaseUrl();
  }

  return { getBaseUrl, resolveBaseUrl, whenInitialStatusReady: () => initialStatusReady };
}

/** One axios client per platform backend: shared transport behaviour plus the platform's own rules. */
export function createApiClient<C extends ApiRequestConfig>(
  options: ApiClientOptions<C>,
): ApiClient<C> {
  let lastLoggedUrl: string | null = null;
  const logBackendUrl = (url: string) => {
    if (url === lastLoggedUrl) return;
    lastLoggedUrl = url;
    console.info(`[${options.platform}] request backend URL is`, url);
  };
  const source = createBaseUrlSource(options.platform, options.desktopBackend, (url) => {
    instance.defaults.baseURL = url;
    logBackendUrl(url);
  });
  const { getBaseUrl, resolveBaseUrl } = source;

  const instance = axios.create({
    baseURL: getBaseUrl(),
    timeout: getRequestSettings().network.timeout,
    withCredentials: options.withCredentials ?? true,
  });

  // The Desktop API's address only arrives over IPC, so log once it is known.
  if (options.desktopBackend)
    void source.whenInitialStatusReady().then(() => logBackendUrl(getBaseUrl()));
  else logBackendUrl(getBaseUrl());

  instance.interceptors.request.use(async (raw) => {
    const config = raw as InternalAxiosRequestConfig & C;
    const baseURL = await resolveBaseUrl(
      config.signal instanceof AbortSignal ? config.signal : undefined,
    );
    if (!baseURL) throw new Error(`${options.platform} backend URL is not configured.`);

    const settings = getRequestSettings();
    config.baseURL = baseURL;
    config.timeout = config.transferTimeout ?? settings.network.timeout;
    config.traceId ??= createRequestTraceId();
    options.prepareRequest?.(config, settings);
    return config;
  });

  instance.interceptors.response.use((response) => {
    const config = response.config as C;
    const data: unknown = response.data;
    const code = isRecord(data) ? data.code : undefined;
    const unexpectedCode =
      typeof code === "number" &&
      config.expectedBusinessCodes !== undefined &&
      !config.expectedBusinessCodes.includes(code);

    if (unexpectedCode || options.isBusinessFailure?.(data, config)) {
      return Promise.reject(
        new ApiError({
          config,
          data,
          kind: "business",
          message: businessMessage(data),
          status: response.status,
        }),
      );
    }
    return response;
  });

  instance.interceptors.response.use(undefined, (error: unknown) => {
    if (axios.isCancel(error)) return Promise.reject(error);
    const apiError = toApiError(error);
    options.onError?.(apiError);
    reportRequestError(options.platform, apiError);
    return Promise.reject(apiError);
  });

  return {
    instance,
    getBaseUrl,
    resolveBaseUrl,
    async requestData<T>(config: C) {
      const response = await instance.request<T>(config);
      return response.data;
    },
    requestConfig: (config) => config,
  };
}
