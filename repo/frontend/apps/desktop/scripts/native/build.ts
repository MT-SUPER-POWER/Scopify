import process from "node:process";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

interface NativeModuleDefinition {
  name: string;
  script: string;
  enabled: boolean;
}

const includeAutomixWorker =
  process.argv.includes("--with-automix-worker") ||
  process.env.SCOPIFY_BUILD_AUTOMIX_WORKER === "1";

const modules: NativeModuleDefinition[] = [
  {
    name: "audio-engine",
    script: "scripts/native/audio-engine.ts",
    enabled: process.platform === "win32" || process.platform === "darwin",
  },
  {
    name: "automix-worker",
    script: "scripts/native/automix-worker.ts",
    enabled: includeAutomixWorker,
  },
  {
    name: "taskbar-lyric",
    script: "scripts/native/taskbar-lyric.ts",
    enabled: process.platform === "win32",
  },
  {
    name: "media-ctrl",
    script: "scripts/native/media-ctrl.ts",
    enabled: process.platform === "win32" || process.platform === "darwin",
  },
  {
    name: "wallpaper-helper",
    script: "scripts/native/wallpaper-helper.ts",
    enabled: process.platform === "win32" || process.platform === "darwin",
  },
];

const desktopRoot = join(import.meta.dir, "..", "..");
const forwardArgs = process.argv.slice(2).filter((arg) => arg !== "--with-automix-worker");

console.log(`[build:native] Platform: ${process.platform}, Arch: ${process.arch}`);

for (const mod of modules) {
  if (!mod.enabled) {
    console.log(`[build:native] Skipping ${mod.name} (not supported on ${process.platform})`);
    continue;
  }

  const action = forwardArgs.includes("--verify-only") ? "Verifying" : "Compiling";
  console.log(`[build:native] ${action} ${mod.name}...`);
  const result = spawnSync("bun", [mod.script, ...forwardArgs], {
    cwd: desktopRoot,
    stdio: "inherit",
    shell: process.platform === "win32",
  });

  if (result.error) {
    console.error(`[build:native] Failed to execute ${mod.name}:`, result.error);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`[build:native] ${mod.name} build failed with status ${result.status}`);
    process.exit(result.status ?? 1);
  }
}

console.log("[build:native] All native modules passed verification.");
