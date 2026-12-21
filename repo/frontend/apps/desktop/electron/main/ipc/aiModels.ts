import { ipcMain, type BrowserWindow } from "electron";
import type { AiModelEntrySnapshot, AiModelId, AiModelsSnapshot } from "@shared/contract/aiModels";
import type { AiModelsService } from "@main/service/aiModels";
import { isAiModelId } from "@main/service/aiModels/manifest";
import { isMainRenderer } from "./sender";

export const AI_MODELS_CHANGED_CHANNEL = "ai-models:changed";

function sanitizeEntry(entry: AiModelEntrySnapshot): AiModelEntrySnapshot {
  return { ...entry, filePath: null };
}

function sanitizeSnapshot(snapshot: AiModelsSnapshot): AiModelsSnapshot {
  return {
    directory: "",
    entries: snapshot.entries.map(sanitizeEntry),
  };
}

export function registerAiModelsIpc(mainWindow: BrowserWindow | null, service: AiModelsService) {
  function handle(channel: string, run: () => unknown) {
    ipcMain.handle(channel, (event) => {
      if (!isMainRenderer(event, mainWindow)) throw new Error("Unauthorized sender");
      return run();
    });
  }
  function handleId(channel: string, run: (id: AiModelId) => unknown) {
    ipcMain.handle(channel, (event, id: unknown) => {
      if (!isMainRenderer(event, mainWindow)) throw new Error("Unauthorized sender");
      if (!isAiModelId(id)) throw new Error("Unknown AI model");
      return run(id);
    });
  }

  handle("ai-models:get-snapshot", () => sanitizeSnapshot(service.getSnapshot()));
  handleId("ai-models:download", async (id) => {
    const result = await service.download(id);
    return { ...result, entry: sanitizeEntry(result.entry) };
  });
  handleId("ai-models:cancel", (id) => service.cancel(id));
  handleId("ai-models:delete", async (id) => {
    const result = await service.remove(id);
    return { ...result, entries: result.entries.map(sanitizeEntry) };
  });
  handle("ai-models:delete-all", async () => {
    const result = await service.removeAll();
    return { ...result, entries: result.entries.map(sanitizeEntry) };
  });
  handle("ai-models:rescan", async () => sanitizeSnapshot(await service.scan()));
  handle("ai-models:open-directory", () => service.openDirectory());

  service.onChanged((snapshot) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(AI_MODELS_CHANGED_CHANNEL, sanitizeSnapshot(snapshot));
    }
  });
}
