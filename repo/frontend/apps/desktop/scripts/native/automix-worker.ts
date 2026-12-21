import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import process from "node:process";

const desktopRoot = join(import.meta.dir, "..", "..");
const workerRoot = join(desktopRoot, "native", "automix-worker");
const binaryName = process.platform === "win32" ? "automix-worker.exe" : "automix-worker";
const verifyOnly = process.argv.includes("--verify-only");

const architectures = process.argv.includes("--all-arch")
  ? (["arm64", "x64"] as const)
  : ([process.arch === "arm64" ? "arm64" : "x64"] as const);

function resolveTarget(arch: "arm64" | "x64"): string | null {
  if (process.platform === "darwin") {
    return `${arch === "arm64" ? "aarch64" : "x86_64"}-apple-darwin`;
  }
  if (process.platform === "win32") {
    return `${arch === "arm64" ? "aarch64" : "x86_64"}-pc-windows-msvc`;
  }
  if (process.platform === "linux") {
    return `${arch === "arm64" ? "aarch64" : "x86_64"}-unknown-linux-gnu`;
  }
  return null;
}

if (verifyOnly) {
  const defaultBinary = join(workerRoot, "target", "release", binaryName);
  const found =
    existsSync(defaultBinary) ||
    architectures.some((arch) => {
      const target = resolveTarget(arch);
      return target ? existsSync(join(workerRoot, "target", target, "release", binaryName)) : false;
    });
  if (!found) {
    console.warn(`[build:automix-worker] Optional binary not built yet: ${defaultBinary}`);
  } else {
    console.log("[build:automix-worker] Verified automix-worker binary present.");
  }
  process.exit(0);
}

for (const arch of architectures) {
  const useExplicitTarget = process.argv.includes("--all-arch") || arch !== process.arch;
  const target = useExplicitTarget ? resolveTarget(arch) : null;
  const args = ["build", "--release"];
  if (target) {
    args.push("--target", target);
  }
  const binaryPath = target
    ? join(workerRoot, "target", target, "release", binaryName)
    : join(workerRoot, "target", "release", binaryName);

  console.log(`[build:automix-worker] Building (${target ?? "host"})...`);
  const result = spawnSync("cargo", args, {
    cwd: workerRoot,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.error) {
    console.error("[build:automix-worker] Failed to execute cargo:", result.error);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
  if (!existsSync(binaryPath)) {
    throw new Error(`cargo build completed without producing ${binaryPath}`);
  }
  console.log(`[build:automix-worker] Built ${binaryPath}`);
}
