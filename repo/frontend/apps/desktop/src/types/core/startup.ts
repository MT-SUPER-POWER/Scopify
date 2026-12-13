export type StartupCommand =
  { type: "start"; canvas: OffscreenCanvas; wordmark: ImageBitmap } | { type: "reveal" };

export type StartupFrame = "painted" | "finished";
