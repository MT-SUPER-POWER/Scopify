import { build, Platform } from "electron-builder";

// Keep both architectures in one build. NSIS collects the two unpacked apps
// before generating the universal installer, both single installers and latest.yml.
await build({
  targets: new Map([[Platform.WINDOWS, new Map()]]),
  config: {
    extends: "electron-builder.config.ts",
    concurrency: { jobs: 2 },
    // prepare:app strips npm dependencies. Both workers share this read-only
    // input and copy their own prebuilt NAPI binaries via win.extraResources.
    npmRebuild: false,
  },
  publish: "never",
});
