import { build, Platform } from "electron-builder";

// Keep both architectures in one build. NSIS collects the two unpacked apps
// before generating the universal installer, both single installers and latest.yml.
await build({
  targets: new Map([[Platform.WINDOWS, new Map()]]),
  config: {
    extends: "electron-builder.config.ts",
    concurrency: { jobs: 2 },
    // prepare:app owns all dependencies. npmRebuild:false alone still lets
    // electron-builder fall back to collecting the desktop workspace twice.
    beforeBuild: async () => false,
  },
  publish: "never",
});
