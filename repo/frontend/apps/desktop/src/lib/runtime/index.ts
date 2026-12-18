import { createElectronRuntime } from "./adapters/electron";
import { installRendererConsoleBridge } from "./consoleBridge";
import type { WebRuntime } from "./types";

export type * from "./types";

const NOOP = () => {};
const SYNC_FALSE_METHODS = new Set([
  "completeLogin",
  "navigateMainWindow",
  "openLoginWindow",
  "publish",
  "send",
]);

/** Minimal no-op stub for headless Bun unit tests when `window.electronAPI` is absent. */
function createHeadlessRuntimeStub(): WebRuntime {
  const namespace = new Proxy<Record<string, unknown>>(
    {},
    {
      get(_target, prop) {
        if (typeof prop !== "string" || prop === "then") return undefined;
        if (prop === "connect" || prop.startsWith("on")) return () => NOOP;
        if (SYNC_FALSE_METHODS.has(prop)) return () => false;
        return () => Promise.resolve(null);
      },
    },
  );
  return new Proxy(
    { kind: "desktop", capabilities: new Set() },
    {
      get(target, prop) {
        if (prop in target) return target[prop as keyof typeof target];
        if (typeof prop !== "string" || prop === "then") return undefined;
        return namespace;
      },
    },
  ) as unknown as WebRuntime;
}

/** Composition root: the only renderer module allowed to discover the preload bridge. */
export function createRuntimeForWindow(
  rendererWindow: Pick<Window, "electronAPI"> | undefined,
): WebRuntime {
  if (rendererWindow?.electronAPI) {
    const runtime = createElectronRuntime(rendererWindow.electronAPI);
    installRendererConsoleBridge(runtime.logging);
    return runtime;
  }
  return createHeadlessRuntimeStub();
}

const runtime = createRuntimeForWindow(typeof window === "undefined" ? undefined : window);

export { runtime };
