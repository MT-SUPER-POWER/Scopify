import type { DesktopBridge } from "@shared/contract";

import type { LyricData } from "@/types/lyrics/model";

declare global {
  interface Window {
    electronAPI?: DesktopBridge<LyricData>;
  }
}

export {};
