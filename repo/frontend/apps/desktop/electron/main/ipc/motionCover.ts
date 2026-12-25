import { ipcMain, type BrowserWindow } from "electron";
import type { MotionCoverTrackQuery } from "@shared/contract/motionCover";
import type { MotionCoverService } from "@main/service/motionCover";
import { isMainRenderer } from "./sender";

function isTrackQuery(value: unknown): value is MotionCoverTrackQuery {
  if (!value || typeof value !== "object") return false;
  const query = value as Partial<MotionCoverTrackQuery>;
  return (
    typeof query.provider === "string" &&
    (typeof query.id === "string" ? !!query.id.trim() : Number.isFinite(query.id)) &&
    typeof query.title === "string" &&
    Array.isArray(query.artists) &&
    query.artists.every((artist) => typeof artist === "string" && artist.trim().length > 0) &&
    (query.album == null || typeof query.album === "string") &&
    (query.durationMs == null || (Number.isFinite(query.durationMs) && query.durationMs >= 0)) &&
    (query.prefetch == null || typeof query.prefetch === "boolean")
  );
}

export function registerMotionCoverIpc(
  mainWindow: BrowserWindow | null,
  service: MotionCoverService,
) {
  ipcMain.handle("motion-cover:resolve", (event, query: unknown) => {
    if (!isMainRenderer(event, mainWindow) || !isTrackQuery(query)) {
      return { url: null, source: null };
    }
    return service.resolve(query);
  });
  ipcMain.handle("motion-cover:invalidate", (event, url: unknown) => {
    if (!isMainRenderer(event, mainWindow) || typeof url !== "string") return;
    return service.invalidate(url);
  });
}
