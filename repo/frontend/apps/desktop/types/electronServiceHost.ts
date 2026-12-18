import type { BrowserWindow } from "electron";

import type { AiModelsService } from "@main/service/aiModels";
import type { CacheHost } from "@main/service/cache/host";
import type { createDiscordPresenceController } from "@main/service/discordPresence";
import type { MotionCoverService } from "@main/service/motionCover";
import type { UserDataStore } from "@main/service/userData";
import type { DesktopBackendController } from "@/types/service/backend";

export interface WindowServiceHostOptions {
  aiModels: AiModelsService;
  backendController: DesktopBackendController;
  cacheHost: CacheHost;
  discordPresence: ReturnType<typeof createDiscordPresenceController>;
  getMainWindow(): BrowserWindow | null;
  motionCoverService: MotionCoverService;
  qqBackendController: DesktopBackendController;
  rendererBaseUrl: string;
  userDataStore: UserDataStore;
}
