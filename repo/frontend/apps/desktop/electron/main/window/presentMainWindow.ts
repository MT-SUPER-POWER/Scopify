import { app, type BrowserWindow } from "electron";

/** Present the player on startup and when the user explicitly reopens an existing instance. */
export function presentMainWindow(window: BrowserWindow) {
  if (window.isDestroyed()) return;
  if (window.isMinimized()) window.restore();
  if (process.platform === "darwin") app.focus({ steal: true });

  const windows = process.platform === "win32";
  const lift = windows && !window.isAlwaysOnTop();
  if (lift) window.setAlwaysOnTop(true);
  try {
    window.show();
    // A launcher can pass SW_HIDE for the first native show. Chromium may still report focus.
    if (windows && !window.isVisible() && !window.isMinimized()) {
      window.hide();
      window.show();
    }
  } finally {
    if (lift && !window.isDestroyed()) window.setAlwaysOnTop(false);
  }

  if (window.isDestroyed()) return;
  // Raise in the original z-order band, after removing our temporary topmost flag.
  if (windows) window.moveTop();
  window.focus();
}
