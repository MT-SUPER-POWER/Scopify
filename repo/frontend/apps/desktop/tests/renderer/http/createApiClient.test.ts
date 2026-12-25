import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { RuntimeBackend } from "@/lib/runtime/types";

const FALLBACK = "http://example.test:8080";
const ORIGIN = "http://127.0.0.1:3838";

function status(state: string, origin = ORIGIN) {
  return { state, origin, host: "127.0.0.1", port: 3838, error: null, managed: true } as never;
}

function fakeBackend(initial: unknown) {
  let current = initial;
  let listener: ((next: never) => void) | undefined;
  const backend = {
    getStatus: vi.fn(async () => current),
    onStatusChanged: (callback: (next: never) => void) => {
      listener = callback;
      return () => {};
    },
    restart: vi.fn(),
    stop: vi.fn(),
  };
  return {
    backend: backend as unknown as RuntimeBackend,
    emit(next: unknown) {
      current = next;
      listener?.(next as never);
    },
  };
}

async function setup(desktopBackend: RuntimeBackend) {
  const { createApiClient } = await import("@/lib/web/http/createApiClient");
  const client = createApiClient({ platform: "netease", desktopBackend });
  const seen: string[] = [];
  const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    seen.push(String(config.baseURL));
    return { data: {}, status: 200, statusText: "OK", headers: {}, config };
  };
  client.instance.defaults.adapter = adapter;
  return { client, seen };
}

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("window", { addEventListener: vi.fn() });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) =>
      key === "scopify-web-request-settings"
        ? JSON.stringify({ backend: { netease: { host: "example.test", port: 8080 } } })
        : null,
    setItem: vi.fn(),
    removeItem: vi.fn(),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("sends requests to the running Desktop API and logs that address, not the stored one", async () => {
  const info = vi.spyOn(console, "info").mockImplementation(() => {});
  const { backend } = fakeBackend(status("running"));
  const { client, seen } = await setup(backend);

  await client.requestData({ url: "/playlist/detail" });
  await Promise.resolve();

  expect(seen).toEqual([ORIGIN]);
  expect(info).toHaveBeenCalledWith("[netease] request backend URL is", ORIGIN);
  expect(info).not.toHaveBeenCalledWith("[netease] request backend URL is", FALLBACK);
});

test("holds a request while the Desktop API is starting and then uses its origin", async () => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  const { backend, emit } = fakeBackend(status("starting"));
  const { client, seen } = await setup(backend);

  const pending = client.requestData({ url: "/playlist/detail" });
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(seen).toEqual([]);

  emit(status("running"));
  await pending;
  expect(seen).toEqual([ORIGIN]);
});

test("falls back to the configured address when the Desktop API is disabled", async () => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  const { backend } = fakeBackend(status("disabled"));
  const { client, seen } = await setup(backend);

  await client.requestData({ url: "/playlist/detail" });

  expect(seen).toEqual([FALLBACK]);
});
