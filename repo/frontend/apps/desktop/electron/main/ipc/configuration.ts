import { relative } from "node:path";
import { ipcMain, type BrowserWindow } from "electron";
import type { DesktopHostConfig } from "@shared/contract";
import type { McpRuntime } from "@main/service/mcp";
import { loadDesktopHostConfig, saveDesktopHostConfig } from "@main/store";
import { cleanOldLogs, configureLogging } from "@main/constants";
import type { DesktopBackendController } from "@/types/service/backend";
import type { createDiscordPresenceController } from "@main/service/discordPresence";
import { assertSafeCacheRoot, type CacheHost } from "@main/service/cache/host";
import { configureUpdater } from "@main/service/updates";
import { applyElectronProxy } from "@main/utils/proxy";
import { ipcLog } from "@main/utils/logger";
import { configuredCacheRoot } from "./cache";
import { isMainRenderer } from "./sender";

/**
 * 注册 Desktop Host 配置接口，并在保存后统一协调所有受配置影响的能力。
 * 配置副作用留在 Main，避免 Renderer 需要了解日志、代理、更新器和后端的启动顺序。
 */
export function registerConfigurationIpc(
  mainWindow: BrowserWindow | null,
  backendController: DesktopBackendController,
  qqBackendController: DesktopBackendController,
  discordPresence: ReturnType<typeof createDiscordPresenceController>,
  mcpRuntime: McpRuntime,
  cacheHost: CacheHost,
) {
  let hasAuthorizedDeveloperToolsOpen = false;
  mainWindow?.webContents.on("devtools-opened", () => {
    const isAllowed = hasAuthorizedDeveloperToolsOpen && loadDesktopHostConfig().app.devTools;
    hasAuthorizedDeveloperToolsOpen = false;
    if (!isAllowed) mainWindow.webContents.closeDevTools();
  });

  ipcMain.handle("config:get-host", () => loadDesktopHostConfig());
  ipcMain.handle("config:update-host", async (event, newConfig: DesktopHostConfig) => {
    if (!isMainRenderer(event, mainWindow)) throw new Error("Unauthorized config update.");
    ipcLog.info("[IPC] config:update-host", newConfig);
    const currentRoot = cacheHost.getRootDir();
    const nextRoot = configuredCacheRoot(newConfig);
    assertSafeCacheRoot(nextRoot);
    const rootChanged = relative(currentRoot, nextRoot) !== "";
    if (rootChanged) await cacheHost.switchRoot(nextRoot, newConfig.cache);

    const savedConfig = saveDesktopHostConfig(newConfig);
    if (!rootChanged) cacheHost.updateConfig(savedConfig.cache);
    configureLogging(savedConfig.logging);
    cleanOldLogs();
    if (!savedConfig.app.devTools && mainWindow?.webContents.isDevToolsOpened()) {
      mainWindow.webContents.closeDevTools();
    }
    configureUpdater(savedConfig.updater);
    await mcpRuntime.configure(savedConfig.mcp);
    await backendController.reconcile(savedConfig.backend.netease);
    await qqBackendController.reconcile(savedConfig.backend.qq);
    void discordPresence.refresh();
    await applyElectronProxy(savedConfig).catch((error) => {
      ipcLog.error("[IPC] failed to apply proxy after config update:", error);
    });
    return savedConfig;
  });

  ipcMain.handle("developer-tools:toggle", (event) => {
    if (!isMainRenderer(event, mainWindow) || !mainWindow || mainWindow.isDestroyed()) return false;
    if (!loadDesktopHostConfig().app.devTools) {
      if (mainWindow.webContents.isDevToolsOpened()) mainWindow.webContents.closeDevTools();
      return false;
    }
    if (mainWindow.webContents.isDevToolsOpened()) {
      mainWindow.webContents.closeDevTools();
      return true;
    }
    hasAuthorizedDeveloperToolsOpen = true;
    mainWindow.webContents.openDevTools();
    setTimeout(() => {
      hasAuthorizedDeveloperToolsOpen = false;
    }, 1_000);
    return true;
  });
}
