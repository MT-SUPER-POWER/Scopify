import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { load } from "js-yaml";
import { normalizeDesktopHostConfig } from "../types/config";

function readYaml(path: string): unknown {
  return existsSync(path) ? load(readFileSync(path, "utf8")) : undefined;
}

/** Shared by Electron and the Vite config, which runs before the app can create its user file. */
export function readDesktopHostConfig(path: string, defaultPath?: string) {
  return normalizeDesktopHostConfig(readYaml(path) ?? (defaultPath && readYaml(defaultPath)));
}

export function rendererDevServer(configDir: string) {
  const { frontend } = readDesktopHostConfig(
    join(configDir, "app.config.yml"),
    join(configDir, "app.config.default.yml"),
  );
  return { host: frontend.host, port: frontend.devPort };
}
