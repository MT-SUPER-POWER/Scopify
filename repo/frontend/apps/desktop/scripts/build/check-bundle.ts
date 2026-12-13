import { existsSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { verifySandboxedPreloadBundleSource } from "../../lib/runtimeBundle";
import { ELECTRON_OUT_DIRECTORY, resolvePackagedAppDirectory } from "../../lib/runtimePaths";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const desktopRoot = resolve(scriptDir, "..", "..");
const packagedOutRoot = resolve(resolvePackagedAppDirectory(desktopRoot), ELECTRON_OUT_DIRECTORY);
const mainBundle = resolve(packagedOutRoot, "main/index.js");
const preloadBundle = resolve(packagedOutRoot, "preload/index.cjs");
const runtimeBundles = [mainBundle, preloadBundle];
const sandboxedPreloadBundles = [preloadBundle];
const rendererEntry = resolve(packagedOutRoot, "renderer/index.html");
const forbiddenWorkspaceImportPrefixes = ["@shared/"];

const missingRuntimeBundles = runtimeBundles.filter(
  (bundlePath) => !existsSync(bundlePath) || !statSync(bundlePath).isFile(),
);

if (missingRuntimeBundles.length > 0) {
  console.error("Electron runtime bundle is missing required entries:");
  for (const bundlePath of missingRuntimeBundles) console.error(`- ${bundlePath}`);
  process.exit(1);
}

const violations = runtimeBundles.flatMap((bundlePath) => {
  const source = readFileSync(bundlePath, "utf8");
  return forbiddenWorkspaceImportPrefixes
    .filter(
      (prefix) => source.includes(`from "${prefix}`) || source.includes(`require("${prefix}`),
    )
    .map((prefix) => `${bundlePath} externalizes ${prefix}*`);
});

if (violations.length > 0) {
  console.error(
    "Electron runtime bundle contains workspace imports that are unavailable at runtime:",
  );
  for (const violation of violations) console.error(`- ${violation}`);
  process.exit(1);
}

const sandboxViolations = sandboxedPreloadBundles.flatMap((bundlePath) => {
  const verification = verifySandboxedPreloadBundleSource(readFileSync(bundlePath, "utf8"));
  return verification.ok ? [] : [`${bundlePath}: ${verification.message}`];
});

if (sandboxViolations.length > 0) {
  console.error("Electron sandbox preload bundles are not self-contained:");
  for (const violation of sandboxViolations) console.error(`- ${violation}`);
  process.exit(1);
}

try {
  createRequire(import.meta.url).resolve("@yakult-green-tea/qq-music-api");
} catch (error) {
  console.error("Could not resolve the compiled QQ Music API entry for packaging:", error);
  process.exit(1);
}

if (!existsSync(rendererEntry) || !statSync(rendererEntry).isFile()) {
  console.error(`Desktop renderer entry is missing: ${rendererEntry}`);
  process.exit(1);
}

console.log(
  "Electron runtime bundles, QQ Music API entry, and static renderer passed production validation.",
);
