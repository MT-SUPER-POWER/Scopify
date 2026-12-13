import type { StartupCommand, StartupFrame } from "@/types/core/startup";

// Keep a stalled renderer or a failed worker from holding the window behind a permanent mask.
const STARTUP_TIMEOUT_MS = 12_000;
const REVEAL_TIMEOUT_MS = 2_000;

async function mountStartupOverlay(root: HTMLElement, layer: HTMLElement) {
  let worker: Worker | undefined;
  let frame = 0;
  let deadline = window.setTimeout(dispose, 60_000);
  const observer = new MutationObserver(checkSurface);
  layer.toggleAttribute("data-mounted", true);

  function armDeadline() {
    window.clearTimeout(deadline);
    deadline = window.setTimeout(dispose, STARTUP_TIMEOUT_MS);
  }

  function dispose() {
    window.clearTimeout(deadline);
    window.cancelAnimationFrame(frame);
    window.removeEventListener("load", armDeadline);
    window.removeEventListener("pagehide", dispose);
    observer.disconnect();
    worker?.terminate();
    worker = undefined;
    layer.remove();
  }

  function reveal() {
    if (!worker) {
      dispose();
      return;
    }
    window.removeEventListener("load", armDeadline);
    window.clearTimeout(deadline);
    deadline = window.setTimeout(dispose, REVEAL_TIMEOUT_MS);
    layer.toggleAttribute("data-revealing", true);
    worker.postMessage({ type: "reveal" } satisfies StartupCommand);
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
      frame = window.requestAnimationFrame(reveal);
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
    if (layer.hasAttribute("data-revealing")) dispose();
  }

  try {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const surface = canvas.transferControlToOffscreen();
    worker = new Worker(new URL("./startup.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<StartupFrame>) => {
      if (data === "painted") layer.toggleAttribute("data-painted", true);
      else dispose();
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
