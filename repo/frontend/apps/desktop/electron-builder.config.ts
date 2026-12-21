import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { Arch, type Configuration } from "electron-builder";
import { stageBackend } from "./lib/stageBackend";
import { PACKAGED_APP_DIRECTORY, RELEASE_DIRECTORY } from "./lib/runtimePaths";

const root = __dirname;
const backend = { from: `${PACKAGED_APP_DIRECTORY}/backend`, to: "backend" };

/** macOS 26+（Xcode 26+ actool）使用原生液态玻璃 .icon，旧环境自动回退到规范 .icns。 */
function resolveMacIcon(): string {
  const iconComposerPath = resolve(root, "public/icons/icon.icon");
  const legacyIcnsPath = resolve(root, "public/icons/icon.icns");
  if (process.platform !== "darwin" || !existsSync(iconComposerPath)) {
    return legacyIcnsPath;
  }
  try {
    const output = execFileSync("actool", ["--version"], { encoding: "utf8" });
    const match = output.match(/<key>short-bundle-version<\/key>\s*<string>(\d+)/);
    if (match && Number(match[1]) >= 26) {
      return iconComposerPath;
    }
  } catch {
    // 未安装 Xcode / actool 低于 26 时静默回退到规范 .icns。
  }
  return legacyIcnsPath;
}

const config = {
  appId: "com.momo.scopify",
  productName: "Scopify",
  publish: ["github"],
  artifactName: "${productName}.Setup.v${version}.${platform}.${arch}.${ext}",
  directories: {
    buildResources: "public",
    app: PACKAGED_APP_DIRECTORY,
    output: RELEASE_DIRECTORY,
  },
  compression: "normal",
  electronLanguages: ["zh-CN", "en-US"],
  extraResources: [
    {
      from: "config",
      to: "config",
      // 只分发默认配置；开发机本地的 app.config.yml 不能打进安装包。
      filter: ["app.config.default.yml"],
    },
  ],
  files: ["out/**/*", "package.json", "public/**/*", "!**/node_modules", "!**/*.map"],
  asarUnpack: ["public/**/*"],
  linux: { extraResources: [backend] },
  win: {
    // NSIS drops "-${arch}" for the universal installer. A leftover ".." breaks GitHub update URLs.
    artifactName: "${productName}.Setup.v${version}.${platform}-${arch}.${ext}",
    executableName: "Scopify",
    extraResources: [
      {
        from: "native/audio-engine",
        to: "native/audio-engine",
        filter: ["scopify-audio-engine.win32-${arch}-msvc.node", "index.d.ts"],
      },
      {
        from: "native/media-ctrl",
        to: "native/media-ctrl",
        filter: ["scopify-media-ctrl.win32-${arch}-msvc.node", "index.d.ts"],
      },
      {
        from: "native/taskbar-lyric",
        to: "native/taskbar-lyric",
        filter: ["scopify-taskbar-lyric.win32-${arch}-msvc.node"],
      },
      {
        from: "native/wallpaper-helper",
        to: "native/wallpaper-helper",
        filter: ["scopify-wallpaper-helper.win32-${arch}-msvc.node"],
      },
    ],
    target: [
      {
        target: "nsis",
        arch: ["x64", "arm64"],
      },
    ],
    icon: resolve(root, "public/icons/icon.ico"),
    requestedExecutionLevel: "asInvoker",
  },
  async afterPack({ arch, appOutDir, electronPlatformName, packager }) {
    if (electronPlatformName !== "darwin" && electronPlatformName !== "win32") return;
    // electron-builder 还会对 Universal 的两个临时 .app 调用此钩子。等合并后再复制，
    // 避免逐个比较后端依赖文件，以及 @electron/universal 拒绝不同名的 .node。
    if (/^mac-universal-(x64|arm64)-temp$/.test(basename(appOutDir))) return;
    const resources = packager.getResourcesDir(appOutDir);
    await stageBackend(
      resolve(packager.projectDir, backend.from),
      resolve(resources, backend.to),
      Arch[arch],
    );
    // Optional P2.5 AutoMix ONNX subprocess: copy (or lipo-merge on macOS Universal) when prebuilt.
    const workerExe = electronPlatformName === "win32" ? "automix-worker.exe" : "automix-worker";
    const workerRoot = resolve(packager.projectDir, "native", "automix-worker", "target");
    const workerDestination = resolve(resources, "native", "automix-worker");
    const arm64MacWorker = resolve(workerRoot, "aarch64-apple-darwin", "release", workerExe);
    const x64MacWorker = resolve(workerRoot, "x86_64-apple-darwin", "release", workerExe);
    if (
      electronPlatformName === "darwin" &&
      arch === Arch.universal &&
      existsSync(arm64MacWorker) &&
      existsSync(x64MacWorker)
    ) {
      await mkdir(workerDestination, { recursive: true });
      execFileSync("lipo", [
        "-create",
        arm64MacWorker,
        x64MacWorker,
        "-output",
        resolve(workerDestination, workerExe),
      ]);
    } else {
      const targetTriple =
        electronPlatformName === "darwin"
          ? `${arch === Arch.arm64 ? "aarch64" : "x86_64"}-apple-darwin`
          : `${arch === Arch.arm64 ? "aarch64" : "x86_64"}-pc-windows-msvc`;
      const workerCandidates = [
        resolve(workerRoot, targetTriple, "release", workerExe),
        resolve(workerRoot, "release", workerExe),
      ];
      const workerSource = workerCandidates.find((candidate) => existsSync(candidate));
      if (workerSource) {
        await mkdir(workerDestination, { recursive: true });
        await copyFile(workerSource, resolve(workerDestination, workerExe));
      }
    }
    if (electronPlatformName !== "darwin") return;
    const architectures = arch === Arch.universal ? ["arm64", "x64"] : [Arch[arch]];
    for (const module of ["audio-engine", "media-ctrl", "wallpaper-helper"]) {
      const source = resolve(packager.projectDir, "native", module);
      const destination = resolve(resources, "native", module);
      await mkdir(destination, { recursive: true });
      for (const target of architectures) {
        const binary = `scopify-${module}.darwin-${target}.node`;
        await copyFile(resolve(source, binary), resolve(destination, binary));
      }
      if (module === "media-ctrl" || module === "audio-engine") {
        await copyFile(resolve(source, "index.d.ts"), resolve(destination, "index.d.ts"));
      }
    }
  },
  mac: {
    // 两个架构共用同一份 JS 与静态资源，原生模块放在 ASAR 外。
    mergeASARs: false,
    target: [
      {
        target: "dmg",
        arch: ["arm64", "x64", "universal"],
      },
      {
        target: "zip",
        arch: ["arm64", "x64", "universal"],
      },
    ],
    icon: resolveMacIcon(),
    category: "public.app-category.music",
    // Ad-hoc signing supports local launch, but not Squirrel.Mac cross-version updates.
    // macOS updates use manual installation until Developer ID signing is available.
    identity: "-",
    hardenedRuntime: false,
    gatekeeperAssess: false,
  },
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    deleteAppDataOnUninstall: true,
    installerIcon: resolve(root, "public/icons/icon.ico"),
    uninstallerIcon: resolve(root, "public/icons/uninstall.ico"),
    shortcutName: "Scopify",
    uninstallDisplayName: "Scopify",
    createDesktopShortcut: "always",
  },
} satisfies Configuration;

export default config;
