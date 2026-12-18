import { constants } from "node:fs";
import { cp, link, lstat } from "node:fs/promises";
import { sep } from "node:path";

// Only link immutable dependency files in disposable Windows CI outputs. Never
// share writable backend code or binaries that a signing tool might modify.
async function linkDependency(source: string, destination: string) {
  if (
    !source.includes(`${sep}node_modules${sep}`) ||
    !/\.(?:[cm]?js|json|ts|map|md|txt)$/i.test(source)
  ) {
    return false;
  }
  if (!(await lstat(source)).isFile()) return false;
  try {
    await link(source, destination);
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      ["EXDEV", "EPERM", "EACCES", "ENOTSUP", "EMLINK"].includes(String(error.code))
    ) {
      return false;
    }
    throw error;
  }
}

export async function stageBackend(source: string, destination: string, arch: string) {
  const timer = `[backend] Stage ${arch}`;
  console.time(timer);
  const linkFiles = process.platform === "win32" && process.env.GITHUB_ACTIONS === "true";
  let linked = 0;
  await cp(source, destination, {
    recursive: true,
    verbatimSymlinks: true,
    // APFS can share data blocks while leaving each signed app independent.
    // On other volumes COPYFILE_FICLONE falls back to an ordinary copy.
    mode: constants.COPYFILE_FICLONE,
    filter: linkFiles
      ? async (from, to) => {
          if (!(await linkDependency(from, to))) return true;
          linked++;
          return false;
        }
      : undefined,
  });
  if (linkFiles) console.log(`[backend] ${arch} linked ${linked} dependency files`);
  console.timeEnd(timer);
}
