import { join } from "node:path";
import { app, type BrowserWindow } from "electron";
import type { AutoMixService } from "@main/service/audio/automix";
import type { McpRuntime } from "@main/service/mcp";
import type { NativeAudioHost } from "@/types/nativeAudio";
import { loadDesktopHostConfig, saveDesktopHostConfig } from "@main/store";
import type { WindowServiceHostOptions } from "@/types/electronServiceHost";
import { registerAiModelsIpc } from "./aiModels";
import { registerApplicationIpc } from "./application";
import { registerAuthenticationIpc } from "./authentication";
import { registerAutoMixIpc } from "./automix";
import { registerBackendIpc } from "./backend";
import { registerBridgeIpc } from "./bridge";
import { registerCacheIpc } from "./cache";
import { registerConfigurationIpc } from "./configuration";
import { registerDialogIpc } from "./dialog";
import { registerDiscordIpc } from "./discord";
import { registerLoggingIpc } from "./logging";
import { registerMediaIpc } from "./media";
import { registerMcpIpc } from "./mcp";
import { registerMotionCoverIpc } from "./motionCover";
import { registerNativeAudioIpc } from "./nativeAudio";
import { registerUpdaterIpc } from "./updater";
import { registerUserDataIpc } from "./userData";
import { registerVideoExportIpc } from "./videoExport";
import { registerWindowIpc } from "./window";

/**
 * 注册 Main 进程公开给 preload 的全部 IPC adapter。
 *
 * 这里仅负责组装；每个文件对应一种业务能力，参数校验和发送者授权留在各自 adapter，
 * 实际行为交由 window、service 或 capability 模块完成。
 */
export function registerIpcHandlers(
  mainWindow: BrowserWindow | null,
  options: WindowServiceHostOptions,
  mcpRuntime: McpRuntime,
  nativeAudioHost: NativeAudioHost,
  autoMixService: AutoMixService,
  onMainWindowRequested?: () => Promise<void> | void,
): () => void {
  const {
    aiModels,
    backendController,
    cacheHost,
    discordPresence,
    motionCoverService,
    qqBackendController,
    userDataStore,
  } = options;
  const defaultCacheDir = join(app.getPath("userData"), "cache");

  registerBridgeIpc();
  registerAiModelsIpc(mainWindow, aiModels);
  registerBackendIpc(mainWindow, backendController, qqBackendController);
  registerLoggingIpc(mainWindow);
  registerApplicationIpc(mainWindow);
  registerMediaIpc(mainWindow);
  registerDiscordIpc(discordPresence);
  registerUpdaterIpc();
  registerDialogIpc(mainWindow);
  registerVideoExportIpc(mainWindow);
  registerConfigurationIpc(
    mainWindow,
    backendController,
    qqBackendController,
    discordPresence,
    mcpRuntime,
    cacheHost,
  );
  registerMcpIpc(mainWindow, mcpRuntime);
  registerCacheIpc(mainWindow, cacheHost, {
    defaultDir: defaultCacheDir,
    onRootSwitched: (dir) => {
      const config = loadDesktopHostConfig();
      saveDesktopHostConfig({
        ...config,
        cache: { ...config.cache, dir: dir === defaultCacheDir ? "" : dir },
      });
    },
  });
  registerUserDataIpc(mainWindow, userDataStore);
  registerMotionCoverIpc(mainWindow, motionCoverService);
  const disposeNativeAudioIpc = registerNativeAudioIpc(mainWindow, nativeAudioHost);
  const disposeAutoMixIpc = registerAutoMixIpc(mainWindow, autoMixService);
  registerWindowIpc(mainWindow, onMainWindowRequested);
  registerAuthenticationIpc();
  return () => {
    disposeAutoMixIpc();
    disposeNativeAudioIpc();
  };
}
