import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  ELECTRON_OUT_DIRECTORY,
  resolveElectronOutDirectory,
  resolvePackagedAppDirectory,
} from "../../lib/runtimePaths";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const desktopRoot = resolve(scriptDir, "..", "..");
const repoRoot = resolve(desktopRoot, "..", "..", "..", "..");
const electronOutRoot = resolveElectronOutDirectory(desktopRoot);
const packagedAppRoot = resolvePackagedAppDirectory(desktopRoot);
const qqSourceAppJs = resolve(repoRoot, "repo", "backend", "qq-music-api", "dist", "src", "app.js");

// 1. 校验 Main / Preload / Renderer 与内置后端编译产物已就绪
const requiredEntries = [
  resolve(electronOutRoot, "main/index.js"),
  resolve(electronOutRoot, "preload/index.cjs"),
  resolve(electronOutRoot, "renderer/index.html"),
];
const missingEntries = requiredEntries.filter((entry) => !existsSync(entry));
if (missingEntries.length > 0) {
  throw new Error(
    `Desktop build output is missing (${missingEntries.join(", ")}). Run build:host before prepare:app.`,
  );
}

if (!existsSync(qqSourceAppJs)) {
  throw new Error(
    `QQ Music API compiled entry is missing (${qqSourceAppJs}). Build \`@yakult-green-tea/qq-music-api#build:js\` first (e.g. \`pnpm --filter @yakult-green-tea/qq-music-api run build:js\`).`,
  );
}

mkdirSync(packagedAppRoot, { recursive: true });

// 2. 生成精简的生产运行时 package.json（剔除 monorepo 开发/构建依赖）
const desktopPackage = JSON.parse(
  readFileSync(resolve(desktopRoot, "package.json"), "utf8"),
) as Record<string, unknown>;

const packagedAppPackage: Record<string, unknown> = {
  ...desktopPackage,
  name: "scopify",
  productName: "Scopify",
};
delete packagedAppPackage.dependencies;
delete packagedAppPackage.devDependencies;
delete packagedAppPackage.scripts;

writeFileSync(
  resolve(packagedAppRoot, "package.json"),
  `${JSON.stringify(packagedAppPackage, null, 2)}\n`,
  "utf8",
);

// 3. 同步 electron-vite 构建产物到 build/desktop/app/out，并清理旧版独立 renderer 目录
const packagedOutRoot = resolve(packagedAppRoot, ELECTRON_OUT_DIRECTORY);
rmSync(packagedOutRoot, { force: true, recursive: true });
cpSync(electronOutRoot, packagedOutRoot, { recursive: true });
rmSync(resolve(packagedAppRoot, "renderer"), { force: true, recursive: true });

// 4. 同步 public 静态资源供 asar 打包与解包
const publicSource = resolve(desktopRoot, "public");
const publicDestination = resolve(packagedAppRoot, "public");
rmSync(publicDestination, { force: true, recursive: true });
cpSync(publicSource, publicDestination, { recursive: true });

// 5. 同步原生模块产物到 build/desktop/app/native
const nativeDestination = resolve(packagedAppRoot, "native");
mkdirSync(nativeDestination, { recursive: true });

const nativeModules = ["audio-engine", "media-ctrl", "taskbar-lyric", "wallpaper-helper"];
for (const mod of nativeModules) {
  const modSourceDir = resolve(desktopRoot, "native", mod);
  if (!existsSync(modSourceDir)) continue;

  const targetModDir = resolve(nativeDestination, mod);
  mkdirSync(targetModDir, { recursive: true });

  // 复制当前模块目录下的 .node 二进制文件及类型定义文件
  const files = readdirSync(modSourceDir);
  for (const file of files) {
    if (file.endsWith(".node") || file.endsWith(".d.ts")) {
      cpSync(join(modSourceDir, file), join(targetModDir, file));
    }
  }
}

// 6. 通过 pnpm deploy 部署生产态内置后端及 hoisted 依赖到 build/desktop/app/backend
const backendDestinationRoot = resolve(packagedAppRoot, "backend");
rmSync(backendDestinationRoot, { force: true, recursive: true });
mkdirSync(backendDestinationRoot, { recursive: true });

const backendPackages = [
  { dirName: "ncm-api", packageName: "@mf-creations/neteasecloudmusicapi" },
  { dirName: "qq-music-api", packageName: "@yakult-green-tea/qq-music-api" },
] as const;

for (const { dirName, packageName } of backendPackages) {
  const destinationDir = resolve(backendDestinationRoot, dirName);
  rmSync(destinationDir, { force: true, recursive: true });
  const destinationArg = relative(repoRoot, destinationDir);
  const deployResult = spawnSync(
    "pnpm",
    [
      "--filter",
      packageName,
      "deploy",
      "--prod",
      "--legacy",
      "--node-linker=hoisted",
      "--prefer-offline",
      "--ignore-scripts",
      destinationArg,
    ],
    {
      cwd: repoRoot,
      stdio: "inherit",
      shell: process.platform === "win32",
    },
  );

  if (deployResult.error) {
    throw new Error(`Failed to deploy ${packageName}: ${deployResult.error.message}`);
  }
  if (deployResult.signal) {
    throw new Error(`pnpm deploy for ${packageName} terminated with signal ${deployResult.signal}`);
  }
  if (deployResult.status !== 0) {
    throw new Error(
      `pnpm deploy for ${packageName} failed with exit status ${deployResult.status ?? 1}`,
    );
  }
}

const deployedQqAppJs = resolve(backendDestinationRoot, "qq-music-api", "dist", "src", "app.js");
if (!existsSync(deployedQqAppJs)) {
  throw new Error(
    `Deployed QQ Music API is missing ${deployedQqAppJs}. Build \`@yakult-green-tea/qq-music-api#build:js\` first.`,
  );
}

console.log(
  `[prepare-app] Prepared Desktop package app directory with native modules and backends: ${packagedAppRoot}`,
);
