import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { verifySandboxedPreloadBundleSource } from "../../lib/runtimeBundle";
import { ELECTRON_OUT_DIRECTORY, resolvePackagedAppDirectory } from "../../lib/runtimePaths";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const desktopRoot = resolve(scriptDir, "..", "..");
const packagedAppRoot = resolvePackagedAppDirectory(desktopRoot);
const packagedOutRoot = resolve(packagedAppRoot, ELECTRON_OUT_DIRECTORY);
const packagedBackendRoot = resolve(packagedAppRoot, "backend");
const mainBundle = resolve(packagedOutRoot, "main/index.js");
const preloadBundle = resolve(packagedOutRoot, "preload/index.cjs");
const runtimeBundles = [mainBundle, preloadBundle];
const sandboxedPreloadBundles = [preloadBundle];
const rendererEntry = resolve(packagedOutRoot, "renderer/index.html");
const forbiddenWorkspaceImportPrefixes = ["@shared/"];

interface PackagedBackendSpec {
  label: string;
  root: string;
  requiredFiles: string[];
  requiredDirs?: string[];
  resolveFrom: string;
  requiredDeps: string[];
}

function isInsideDirectory(parentDir: string, candidatePath: string): boolean {
  const rel = relative(parentDir, candidatePath);
  return rel !== "" && !rel.startsWith(`..${sep}`) && rel !== ".." && !isAbsolute(rel);
}

function validatePackagedBackend(spec: PackagedBackendSpec) {
  const missingEntries = [
    ...spec.requiredFiles
      .map((entry) => resolve(spec.root, entry))
      .filter((entryPath) => !existsSync(entryPath) || !statSync(entryPath).isFile()),
    ...(spec.requiredDirs ?? [])
      .map((entry) => resolve(spec.root, entry))
      .filter((entryPath) => !existsSync(entryPath) || !statSync(entryPath).isDirectory()),
  ];

  if (missingEntries.length > 0) {
    console.error(`Packaged ${spec.label} backend is missing required entries:`);
    for (const entryPath of missingEntries) console.error(`- ${entryPath}`);
    process.exit(1);
  }

  const expectedNodeModules = resolve(spec.root, "node_modules");
  if (!existsSync(expectedNodeModules) || !statSync(expectedNodeModules).isDirectory()) {
    console.error(
      `Packaged ${spec.label} backend is missing its node_modules directory: ${expectedNodeModules}`,
    );
    process.exit(1);
  }
  const realExpectedNodeModules = realpathSync(expectedNodeModules);

  const entryRequire = createRequire(spec.resolveFrom);
  for (const dependency of spec.requiredDeps) {
    let resolvedPath: string;
    try {
      resolvedPath = entryRequire.resolve(dependency);
    } catch (error) {
      console.error(
        `Packaged ${spec.label} backend could not resolve "${dependency}" from ${spec.resolveFrom}:`,
        error,
      );
      process.exit(1);
    }

    const realResolvedPath = realpathSync(resolvedPath);
    if (!isInsideDirectory(realExpectedNodeModules, realResolvedPath)) {
      console.error(
        `Packaged ${spec.label} backend resolved "${dependency}" outside ${expectedNodeModules}: ${resolvedPath}`,
      );
      process.exit(1);
    }
  }
}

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

// The prebuilt packagers omit workspace node_modules. The main process must
// bundle its imports, except for Electron and the embedded Node runtime.
const imports = new Bun.Transpiler({ loader: "js" }).scanImports(readFileSync(mainBundle, "utf8"));
for (const { path } of imports) {
  if (path === "electron" || path.startsWith("node:") || isBuiltin(path) || path.startsWith(".")) continue;
  violations.push(`${mainBundle} has an unbundled runtime dependency: ${path}`);
}

if (violations.length > 0) {
  console.error(
    "Electron runtime bundle contains imports that are unavailable at runtime:",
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

const ncmBackendRoot = resolve(packagedBackendRoot, "ncm-api");
const qqBackendRoot = resolve(packagedBackendRoot, "qq-music-api");

validatePackagedBackend({
  label: "NetEase",
  root: ncmBackendRoot,
  requiredFiles: ["package.json", "main.js", "server.js", "generateConfig.js"],
  requiredDirs: ["module"],
  resolveFrom: resolve(ncmBackendRoot, "server.js"),
  requiredDeps: ["express", "axios"],
});

validatePackagedBackend({
  label: "QQ Music",
  root: qqBackendRoot,
  requiredFiles: ["package.json", "dist/src/app.js"],
  resolveFrom: resolve(qqBackendRoot, "dist/src/app.js"),
  requiredDeps: ["koa", "axios"],
});

if (!existsSync(rendererEntry) || !statSync(rendererEntry).isFile()) {
  console.error(`Desktop renderer entry is missing: ${rendererEntry}`);
  process.exit(1);
}

console.log(
  "Electron runtime bundles, packaged backends (ncm-api, qq-music-api), and static renderer passed production validation.",
);
