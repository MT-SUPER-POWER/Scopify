import { resolve } from "node:path";

export const ELECTRON_OUT_DIRECTORY = "out";
export const PACKAGED_APP_DIRECTORY = "build/desktop/app";
export const RELEASE_DIRECTORY = "build/release";

export function resolveElectronOutDirectory(desktopRoot: string) {
  return resolve(desktopRoot, ELECTRON_OUT_DIRECTORY);
}

export function resolvePackagedAppDirectory(desktopRoot: string) {
  return resolve(desktopRoot, PACKAGED_APP_DIRECTORY);
}
