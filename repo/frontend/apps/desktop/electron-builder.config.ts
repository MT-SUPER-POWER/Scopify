import { resolve } from "node:path";
import type { Configuration } from "electron-builder";
import { PACKAGED_APP_DIRECTORY, RELEASE_DIRECTORY } from "./lib/runtimePaths";

const root = __dirname;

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
    {
      // extraResources.from 基于 projectDir（desktop 根目录）解析，而非 directories.app。
      from: `${PACKAGED_APP_DIRECTORY}/backend`,
      to: "backend",
    },
  ],
  files: ["out/**/*", "package.json", "public/**/*", "!**/node_modules", "!**/*.map"],
  asarUnpack: ["public/**/*"],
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
  mac: {
    extraResources: [
      {
        from: "native/media-ctrl",
        to: "native/media-ctrl",
        filter: ["scopify-media-ctrl.darwin-${arch}.node", "index.d.ts"],
      },
      {
        from: "native/wallpaper-helper",
        to: "native/wallpaper-helper",
        filter: ["scopify-wallpaper-helper.darwin-${arch}.node"],
      },
    ],
    target: [
      {
        target: "dmg",
        arch: ["arm64", "x64"],
      },
      {
        target: "zip",
        arch: ["arm64", "x64"],
      },
    ],
    icon: resolve(root, "public/icons/icon.icns"),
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
