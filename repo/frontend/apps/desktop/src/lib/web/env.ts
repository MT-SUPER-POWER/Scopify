import type { WebConfig } from "@/types/settings/config";
import { DEFAULT_WEB_CONFIG } from "@/types/settings/config";

export const webConfig: WebConfig = {
  app: { ...DEFAULT_WEB_CONFIG.app },
  backend: {
    netease: { ...DEFAULT_WEB_CONFIG.backend.netease },
    qq: { ...DEFAULT_WEB_CONFIG.backend.qq },
  },
  network: { ...DEFAULT_WEB_CONFIG.network },
  netease: { ...DEFAULT_WEB_CONFIG.netease },
};
