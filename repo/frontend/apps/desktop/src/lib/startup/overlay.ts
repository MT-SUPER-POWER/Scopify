import type { StartupCommand, StartupFrame } from "@/types/core/startup";

// Keep a stalled renderer or a failed worker from holding the window behind a permanent mask.
const STARTUP_TIMEOUT_MS = 12_000;
const REVEAL_TIMEOUT_MS = 2_000;
const MIN_FOREGROUND_MS = 1_250;

async function mountStartupOverlay(root: HTMLElement, layer: HTMLElement) {
  let worker: Worker | undefined;
  let frame = 0;
  let ready = false;
  let paintedAt: number | undefined;
  let revealTimer: number | undefined;
  let deadline = window.setTimeout(dispose, 60_000);
  const observer = new MutationObserver(checkSurface);
  layer.toggleAttribute("data-mounted", true);

  function armDeadline() {
    window.clearTimeout(deadline);
    deadline = window.setTimeout(dispose, STARTUP_TIMEOUT_MS);
  }

  function dispose() {
    window.clearTimeout(deadline);
    window.clearTimeout(revealTimer);
    window.cancelAnimationFrame(frame);
    window.removeEventListener("load", armDeadline);
    window.removeEventListener("pagehide", dispose);
    window.removeEventListener("focus", scheduleReveal);
    window.removeEventListener("blur", scheduleReveal);
    document.removeEventListener("visibilitychange", scheduleReveal);
    observer.disconnect();
    worker?.terminate();
    worker = undefined;
    layer.remove();
  }

  function reveal() {
    if (!worker || !document.hasFocus() || document.hidden) return;
    window.clearTimeout(deadline);
    deadline = window.setTimeout(dispose, REVEAL_TIMEOUT_MS);
    layer.toggleAttribute("data-revealing", true);
    worker.postMessage({ type: "reveal" } satisfies StartupCommand);
  }

  // Electron paints hidden windows by default. Count only time a focused window shows real dots.
  function scheduleReveal() {
    if (layer.hasAttribute("data-revealing")) return;
    window.clearTimeout(revealTimer);
    if (!layer.hasAttribute("data-painted") || document.hidden || !document.hasFocus()) {
      paintedAt = undefined;
      return;
    }
    paintedAt ??= performance.now();
    if (!ready) return;
    const remaining = Math.max(0, MIN_FOREGROUND_MS - (performance.now() - paintedAt));
    revealTimer = window.setTimeout(reveal, remaining);
  }

  function onLayoutReady() {
    ready = true;
    if (!worker) return dispose();
    window.removeEventListener("load", armDeadline);
    window.clearTimeout(deadline);
    // Keep the mask while waiting for foreground focus, but never wait indefinitely on a worker.
    if (!layer.hasAttribute("data-painted")) {
      deadline = window.setTimeout(dispose, REVEAL_TIMEOUT_MS);
    }
    scheduleReveal();
  }

  function checkSurface() {
    // A wallpaper owns the main window itself. Never paint over it or a recovery screen.
    if (root.querySelector("[data-desktop-playback-wallpaper-root], #app-status-title")) {
      dispose();
      return;
    }
    if (frame || !root.querySelector("[data-startup-ready]")) return;
    // Let the first hydrated panel layout paint before opening the centre of the mask.
    frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(onLayoutReady);
    });
  }

  window.addEventListener("pagehide", dispose);
  // On a cold dev server, downloading the module graph can take longer than hydration itself.
  if (document.readyState === "complete") armDeadline();
  else window.addEventListener("load", armDeadline, { once: true });
  observer.observe(root, {
    attributes: true,
    attributeFilter: ["data-startup-ready"],
    childList: true,
    subtree: true,
  });
  checkSurface();

  const logo = layer.querySelector("img");
  if (
    !layer.isConnected ||
    !logo ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }
  const canvas = document.createElement("canvas");
  function fallback() {
    worker?.terminate();
    worker = undefined;
    canvas.remove();
    layer.removeAttribute("data-painted");
    if (ready) dispose();
  }

  try {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const surface = canvas.transferControlToOffscreen();
    worker = new Worker(new URL("./startup.worker.ts", import.meta.url), { type: "module" });
    window.addEventListener("focus", scheduleReveal);
    window.addEventListener("blur", scheduleReveal);
    document.addEventListener("visibilitychange", scheduleReveal);
    worker.onmessage = ({ data }: MessageEvent<StartupFrame>) => {
      if (data === "finished") return dispose();
      if (ready) window.clearTimeout(deadline);
      layer.toggleAttribute("data-painted", true);
      scheduleReveal();
    };
    worker.onerror = fallback;
    worker.onmessageerror = fallback;
    layer.append(canvas);
    await logo.decode();
    const wordmark = await createImageBitmap(logo);
    if (!worker) {
      wordmark.close();
      return;
    }
    worker.postMessage({ type: "start", canvas: surface, wordmark } satisfies StartupCommand, [
      surface,
      wordmark,
    ]);
  } catch {
    // Keep the CSS layer if image decoding or OffscreenCanvas is unavailable.
    fallback();
  }
}

const root = document.getElementById("root");
const layer = document.getElementById("startup-overlay");
if (root && layer) void mountStartupOverlay(root, layer);
