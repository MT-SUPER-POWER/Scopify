import type { NativeModuleLoader } from "@/types/service/nativeModules/loader";

export interface NativeAudioHostOptions {
  coverCacheDir?: string;
  isDev?: boolean;
  loader: NativeModuleLoader;
  logDir?: string;
  resolveSourcePath?: (url: string) => Promise<string | null>;
}
