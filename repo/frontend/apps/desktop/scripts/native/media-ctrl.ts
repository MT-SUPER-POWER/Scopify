import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { runNapiBuild } from "../../lib/napiBuild";

if (process.platform !== "win32" && process.platform !== "darwin") process.exit(0);

const desktopRoot = join(import.meta.dir, "..", "..");
const moduleRoot = join(desktopRoot, "native", "media-ctrl");
const architectures = process.argv.includes("--all-arch")
  ? (["arm64", "x64"] as const)
  : [process.arch];

const MEDIA_CTRL_NATIVE_EXPORTS = [
  "discordConnect",
  "discordSetActivity",
  "discordClearActivity",
  "discordDisconnect",
  "discordGetStatus",
  "mediaCtrlInit",
  "mediaCtrlSetMetadata",
  "mediaCtrlSetPlaybackState",
  "mediaCtrlSetTimeline",
  "mediaCtrlClear",
  "mediaCtrlShutdown",
] as const;

for (const arch of architectures) {
  if (arch !== "arm64" && arch !== "x64")
    throw new Error(`Unsupported media-ctrl architecture: ${arch}`);
  const target = `${arch === "arm64" ? "aarch64" : "x86_64"}-${process.platform === "darwin" ? "apple-darwin" : "pc-windows-msvc"}`;
  const status = runNapiBuild({
    crateRoot: moduleRoot,
    cwd: desktopRoot,
    args: ["--platform", "--release", "--target", target, "--cwd", moduleRoot],
  });
  if (status !== 0) process.exit(status);
  const binaryPath = join(
    moduleRoot,
    `scopify-media-ctrl.${process.platform}-${arch}${process.platform === "win32" ? "-msvc" : ""}.node`,
  );
  if (!existsSync(binaryPath)) throw new Error(`NAPI completed without producing ${binaryPath}`);
  // Only load the host architecture; cross-built artifacts cannot be loaded into this process.
  if (arch === process.arch) {
    const native = createRequire(import.meta.url)(binaryPath) as Record<string, unknown>;
    for (const name of MEDIA_CTRL_NATIVE_EXPORTS) {
      if (typeof native[name] !== "function")
        throw new Error(`Native media-ctrl module is missing ${name}`);
    }
  }
}
