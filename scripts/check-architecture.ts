import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, extname, isAbsolute, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

export interface ArchitectureViolation {
  file: string;
  message: string;
}

const SOURCE_EXTENSIONS = new Set([".js", ".jsx", ".mjs", ".ts", ".tsx"]);
const IGNORED_DIRECTORIES = new Set([
  ".next",
  ".next-dev",
  ".turbo",
  "build",
  "coverage",
  "dist",
  "node_modules",
  "out",
]);

const RENDERER_RUNTIME_COMPOSITION_ROOT = "repo/frontend/apps/desktop/src/lib/runtime/index.ts";
const RENDERER_ELECTRON_DECLARATION = "repo/frontend/apps/desktop/src/types/electron.d.ts";
const BANNED_WEB_RUNTIME_PATTERNS = [
  { expression: /\bwindow\s*\.\s*electronAPI\b/, label: "window.electronAPI" },
  { expression: /\bIS_ELECTRON\b/, label: "IS_ELECTRON" },
  { expression: /\bIS_WEB\b/, label: "IS_WEB" },
  { expression: /\bisElectron\s*\(/, label: "isElectron()" },
] as const;

const IMPORT_SPECIFIER_PATTERN =
  /(?:\b(?:import|export)\s+(?:[^"']*?\s+from\s*)?|\bimport\s*\(|\brequire\s*\()\s*["']([^"']+)["']/g;

function toPosix(path: string): string {
  return path.split(sep).join("/");
}

function isWithin(parent: string, candidate: string): boolean {
  const pathFromParent = relative(parent, candidate);
  return (
    pathFromParent === "" ||
    (!pathFromParent.startsWith(`..${sep}`) &&
      pathFromParent !== ".." &&
      !isAbsolute(pathFromParent))
  );
}

function listSourceFiles(directory: string): string[] {
  if (!existsSync(directory)) return [];

  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory() && IGNORED_DIRECTORIES.has(entry.name)) return [];

    const entryPath = resolve(directory, entry.name);
    if (entry.isDirectory()) return listSourceFiles(entryPath);
    return SOURCE_EXTENSIONS.has(extname(entry.name)) ? [entryPath] : [];
  });
}

export function findForbiddenWebRuntimeUsage(
  repositoryRelativePath: string,
  source: string,
): ArchitectureViolation[] {
  const normalizedPath = toPosix(repositoryRelativePath);
  if (
    normalizedPath === RENDERER_RUNTIME_COMPOSITION_ROOT ||
    normalizedPath === RENDERER_ELECTRON_DECLARATION ||
    normalizedPath.includes("/tests/") ||
    normalizedPath.endsWith(".test.ts") ||
    normalizedPath.endsWith(".test.tsx")
  ) {
    return [];
  }

  return BANNED_WEB_RUNTIME_PATTERNS.flatMap(({ expression, label }) =>
    expression.test(source)
      ? [
          {
            file: normalizedPath,
            message: `${label} is only allowed in the Renderer Runtime composition root`,
          },
        ]
      : [],
  );
}

export function findForbiddenDesktopImports(
  repositoryRoot: string,
  absoluteFilePath: string,
  source: string,
): ArchitectureViolation[] {
  const rendererRoot = resolve(repositoryRoot, "repo/frontend/apps/desktop/src");
  const file = toPosix(relative(repositoryRoot, absoluteFilePath));
  const violations: ArchitectureViolation[] = [];

  for (const match of source.matchAll(IMPORT_SPECIFIER_PATTERN)) {
    const specifier = match[1];
    if (!specifier) continue;

    const normalizedSpecifier = specifier.replaceAll("\\", "/");
    const importsWebPackage = specifier === "@scopify/web" || specifier.startsWith("@scopify/web/");
    const importsRendererPath =
      normalizedSpecifier.includes("repo/frontend/apps/desktop/src") ||
      normalizedSpecifier === "@/src" ||
      normalizedSpecifier.startsWith("@/src/");
    const resolvesIntoRenderer = specifier.startsWith(".")
      ? isWithin(rendererRoot, resolve(dirname(absoluteFilePath), specifier))
      : false;

    if (importsWebPackage || importsRendererPath || resolvesIntoRenderer) {
      violations.push({
        file,
        message: `Desktop host cannot import Renderer source: ${specifier}`,
      });
    }
  }

  return violations;
}

export function checkArchitecture(repositoryRoot = resolve(import.meta.dir, "..")) {
  const rendererRoot = resolve(repositoryRoot, "repo/frontend/apps/desktop/src");
  const electronRoot = resolve(repositoryRoot, "repo/frontend/apps/desktop/electron");

  const rendererViolations = listSourceFiles(rendererRoot).flatMap((file) =>
    findForbiddenWebRuntimeUsage(
      toPosix(relative(repositoryRoot, file)),
      readFileSync(file, "utf8"),
    ),
  );
  const desktopViolations = listSourceFiles(electronRoot).flatMap((file) =>
    findForbiddenDesktopImports(repositoryRoot, file, readFileSync(file, "utf8")),
  );

  return [...rendererViolations, ...desktopViolations];
}

function main() {
  const violations = checkArchitecture();
  if (violations.length === 0) {
    console.log("Architecture boundaries are valid.");
    return;
  }

  console.error("Architecture boundary violations:");
  for (const violation of violations) {
    console.error(`- ${violation.file}: ${violation.message}`);
  }
  process.exitCode = 1;
}

if (import.meta.main || import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main();
}
