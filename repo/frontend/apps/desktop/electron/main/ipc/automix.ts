import { ipcMain, type BrowserWindow } from "electron";

import type { AutoMixConfigPatch, AutoMixLookaheadRequest } from "@shared/contract/automix";
import type { AutoMixService } from "@main/service/audio/automix";
import { isMainRenderer } from "./sender";

export const AUTOMIX_STATUS_CHANGED_CHANNEL = "automix:status-changed";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Registers Main-process IPC handlers for AutoMix orchestration and status push. */
export function registerAutoMixIpc(
  mainWindow: BrowserWindow | null,
  service: AutoMixService,
): () => void {
  function handle<TArgs extends unknown[], TResult>(
    channel: string,
    run: (...args: TArgs) => TResult,
  ) {
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, (event, ...args) => {
      if (!isMainRenderer(event, mainWindow)) throw new Error("Unauthorized sender");
      return run(...(args as TArgs));
    });
  }

  handle("automix:get-status", () => service.getStatus());
  handle("automix:update-config", (patch: unknown) => {
    if (!isRecord(patch)) throw new Error("Invalid AutoMix config patch");
    return service.updateConfig(patch as AutoMixConfigPatch);
  });
  handle("automix:sync-lookahead", (request: unknown) => {
    if (!isRecord(request) || !isRecord(request.current) || !isRecord(request.next)) {
      throw new Error("Invalid AutoMix lookahead request");
    }
    return service.syncLookahead(request as unknown as AutoMixLookaheadRequest);
  });
  handle("automix:cancel", (reason?: unknown) => {
    const normalized = typeof reason === "string" ? reason : undefined;
    return service.cancel(normalized);
  });

  const unsubscribe = service.subscribe((status) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(AUTOMIX_STATUS_CHANGED_CHANNEL, status);
    }
  });

  return () => {
    unsubscribe();
    ipcMain.removeHandler("automix:get-status");
    ipcMain.removeHandler("automix:update-config");
    ipcMain.removeHandler("automix:sync-lookahead");
    ipcMain.removeHandler("automix:cancel");
  };
}
