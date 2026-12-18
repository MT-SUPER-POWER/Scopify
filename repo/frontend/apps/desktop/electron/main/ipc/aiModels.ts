import { ipcMain, type BrowserWindow } from "electron";
import type { AiModelId } from "@shared/contract/aiModels";
import type { AiModelsService } from "@main/service/aiModels";
import { isAiModelId } from "@main/service/aiModels/manifest";
import { isMainRenderer } from "./sender";

export const AI_MODELS_CHANGED_CHANNEL = "ai-models:changed";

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

  handle("ai-models:get-snapshot", () => service.getSnapshot());
  handleId("ai-models:download", (id) => service.download(id));
  handleId("ai-models:cancel", (id) => service.cancel(id));
  handleId("ai-models:delete", (id) => service.remove(id));
  handle("ai-models:delete-all", () => service.removeAll());
  handle("ai-models:rescan", () => service.scan());
  handle("ai-models:open-directory", () => service.openDirectory());

  service.onChanged((snapshot) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(AI_MODELS_CHANGED_CHANNEL, snapshot);
    }
  });
}
