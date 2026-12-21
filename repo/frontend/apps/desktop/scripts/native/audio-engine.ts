import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { runNapiBuild } from "../../lib/napiBuild";

if (process.platform !== "win32" && process.platform !== "darwin") process.exit(0);

const desktopRoot = join(import.meta.dir, "..", "..");
const engineRoot = join(desktopRoot, "native", "audio-engine");
const declarationPath = join(engineRoot, "index.d.ts");
const architectures = process.argv.includes("--all-arch")
  ? (["arm64", "x64"] as const)
  : ([process.arch === "arm64" ? "arm64" : "x64"] as const);

for (const arch of architectures) {
  const target = `${arch === "arm64" ? "aarch64" : "x86_64"}-${process.platform === "darwin" ? "apple-darwin" : "pc-windows-msvc"}`;
  const binaryPath = join(
    engineRoot,
    `scopify-audio-engine.${process.platform}-${arch}${process.platform === "win32" ? "-msvc" : ""}.node`,
  );

  const status = runNapiBuild({
    crateRoot: engineRoot,
    cwd: desktopRoot,
    args: ["--platform", "--release", "--no-const-enum", "--target", target, "--cwd", engineRoot],
  });
  if (status !== 0) process.exit(status);

  if (!existsSync(binaryPath)) {
    throw new Error(`NAPI completed without producing ${binaryPath}`);
  }

  if (arch === process.arch) {
    const nativeModule = createRequire(import.meta.url)(binaryPath) as Record<string, unknown>;
    if (
      typeof nativeModule.AudioPlayer !== "function" ||
      typeof nativeModule.initLogger !== "function" ||
      typeof nativeModule.setHttpProxy !== "function"
    ) {
      throw new Error("The native audio release artifact does not expose the expected NAPI ABI.");
    }
    const AudioPlayer = nativeModule.AudioPlayer as new () => {
      getStatus: () => { state?: unknown };
      stop: () => void;
    };
    const player = new AudioPlayer();
    try {
      const statusSnapshot = player.getStatus();
      if (
        !statusSnapshot ||
        typeof statusSnapshot !== "object" ||
        statusSnapshot.state !== "idle"
      ) {
        throw new Error(
          `The native audio release artifact returned an unexpected initial state: ${String(statusSnapshot?.state)}`,
        );
      }
    } finally {
      player.stop();
    }
  }
}

if (!existsSync(declarationPath)) {
  throw new Error(`NAPI completed without generating ${declarationPath}`);
}
