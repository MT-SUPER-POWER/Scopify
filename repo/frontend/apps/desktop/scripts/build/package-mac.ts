import { constants, existsSync } from "node:fs";
import { copyFile, cp, mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Arch, build, MacPackager, Platform } from "electron-builder";

// Use the exact universal merger bundled with the installed electron-builder.
const builderRequire = createRequire(createRequire(import.meta.url).resolve("electron-builder"));
const appBuilderRequire = createRequire(builderRequire.resolve("app-builder-lib"));
const { makeUniversalApp } = appBuilderRequire("@electron/universal");
const staging = await mkdtemp(join(tmpdir(), "scopify-universal-"));
const architectureJobs = new Map<Arch, Promise<void>>();

class ReleaseMacPackager extends MacPackager {
  override async pack(...args: Parameters<MacPackager["pack"]>) {
    const [, arch] = args;
    if (arch === Arch.universal) {
      // electron-builder can dispatch Universal before the other pack() calls finish.
      const arm64 = architectureJobs.get(Arch.arm64);
      const x64 = architectureJobs.get(Arch.x64);
      if (!arm64 || !x64) throw new Error("Universal must follow arm64 and x64 in mac.target");
      await Promise.all([arm64, x64]);
      if (this.info.cancellationToken.cancelled) return;
      return super.pack(...args);
    }

    // Isolate MacPackager's per-architecture state, but keep the same artifact
    // task manager and publisher so all targets contribute to one latest-mac.yml.
    const timer = `[mac] Assemble and sign ${Arch[arch]}`;
    console.time(timer);
    const job = new MacPackager(this.info).pack(...args);
    architectureJobs.set(arch, job);
    await job;
    console.timeEnd(timer);
  }

  private stagedApp(arch: Arch) {
    return join(staging, Arch[arch], `${this.appInfo.productFilename}.app`);
  }

  async stageUnsignedApp(appOutDir: string, arch: Arch) {
    if (arch !== Arch.arm64 && arch !== Arch.x64) return;
    // The system afterPack listener runs before the project's backend/native copy
    // and signing. Clone rather than hard-link so signing cannot mutate the inputs.
    await cp(join(appOutDir, `${this.appInfo.productFilename}.app`), this.stagedApp(arch), {
      recursive: true,
      verbatimSymlinks: true,
      mode: constants.COPYFILE_FICLONE,
    });
    console.log(`[mac] Staged unsigned ${Arch[arch]} app for Universal`);
  }

  protected override async doPack(config: Parameters<MacPackager["doPack"]>[0]) {
    if (config.arch !== Arch.universal) return super.doPack(config);

    const { appOutDir, outDir, arch, platformName, platformSpecificBuildOptions, targets } = config;
    const x64AppPath = this.stagedApp(Arch.x64);
    const arm64AppPath = this.stagedApp(Arch.arm64);
    const catalog = "Contents/Resources/Assets.car";
    // Match electron-builder's treatment of non-deterministic asset catalogs.
    if (existsSync(join(x64AppPath, catalog))) {
      await copyFile(join(x64AppPath, catalog), join(arm64AppPath, catalog));
    }

    console.time("[mac] Merge staged applications");
    await makeUniversalApp({
      x64AppPath,
      arm64AppPath,
      outAppPath: join(appOutDir, `${this.appInfo.productFilename}.app`),
      force: true,
      mergeASARs: platformSpecificBuildOptions.mergeASARs ?? true,
    });
    console.timeEnd("[mac] Merge staged applications");

    // Keep the normal post-merge resource, fuse and signing hooks. The parent
    // packager still owns all three architectures' DMGs, ZIPs and update metadata.
    const context = { appOutDir, outDir, arch, targets, packager: this, electronPlatformName: platformName };
    await this.info.emitAfterPack(context);
    if (this.info.cancellationToken.cancelled) return;
    await this.doAddElectronFuses(context);
    if (config.options?.sign !== false) {
      await this.doSignAfterPack(outDir, appOutDir, platformName, arch, platformSpecificBuildOptions, targets);
    }
  }
}

try {
  await build({
    targets: new Map([[Platform.MAC, new Map()]]),
    config: {
      extends: "electron-builder.config.ts",
      concurrency: { jobs: 2 },
      // prepare:app has no npm dependencies. Both workers read the same
      // prepared app and copy verified NAPI binaries from native/ in afterPack.
      npmRebuild: false,
    },
    publish: "never",
    platformPackagerFactory(info) {
      const packager = new ReleaseMacPackager(info);
      info.onAfterPack(({ appOutDir, arch }) => packager.stageUnsignedApp(appOutDir, arch));
      return packager;
    },
  });
} finally {
  // A failing worker must not delete the other worker's in-progress snapshot.
  await Promise.allSettled(architectureJobs.values());
  await rm(staging, { recursive: true, force: true });
}
