import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import { findForbiddenDesktopImports, findForbiddenWebRuntimeUsage } from "../check-architecture";

const repositoryRoot = resolve("D:/workspace/Scopify");

describe("Renderer Runtime boundary", () => {
  test("rejects direct Electron access from Renderer UI", () => {
    const violations = findForbiddenWebRuntimeUsage(
      "repo/frontend/apps/desktop/src/components/Header.tsx",
      "window.electronAPI?.minimize(); const desktop = IS_ELECTRON || isElectron(); const web = IS_WEB;",
    );

    expect(violations.map(({ message }) => message)).toEqual([
      "window.electronAPI is only allowed in the Renderer Runtime composition root",
      "IS_ELECTRON is only allowed in the Renderer Runtime composition root",
      "IS_WEB is only allowed in the Renderer Runtime composition root",
      "isElectron() is only allowed in the Renderer Runtime composition root",
    ]);
  });

  test("allows Electron discovery in the composition root and global declaration", () => {
    expect(
      findForbiddenWebRuntimeUsage(
        "repo/frontend/apps/desktop/src/lib/runtime/index.ts",
        "const bridge = window.electronAPI;",
      ),
    ).toEqual([]);

    expect(
      findForbiddenWebRuntimeUsage(
        "repo/frontend/apps/desktop/src/types/electron.d.ts",
        "interface Window { electronAPI?: unknown; }",
      ),
    ).toEqual([]);
  });
});

describe("Desktop ownership boundary", () => {
  test("rejects package, alias, and relative imports into Renderer source", () => {
    const desktopFile = resolve(
      repositoryRoot,
      "repo/frontend/apps/desktop/electron/main/index.ts",
    );
    const violations = findForbiddenDesktopImports(
      repositoryRoot,
      desktopFile,
      [
        'import web from "@scopify/web";',
        'import page from "../../src/routes/index";',
        'import thing from "@/src/lib/thing";',
        'export { other } from "../../../../repo/frontend/apps/desktop/src/lib/other";',
      ].join("\n"),
    );

    expect(violations).toHaveLength(4);
  });

  test("allows shared desktop modules and desktop host libs from electron", () => {
    const desktopFile = resolve(
      repositoryRoot,
      "repo/frontend/apps/desktop/electron/preload/index.ts",
    );
    expect(
      findForbiddenDesktopImports(
        repositoryRoot,
        desktopFile,
        [
          'import type { DesktopBridge } from "@shared/contract";',
          'import { createNotificationEngine } from "@shared/notifications";',
          'import { PLAYBACK_PROTOCOL_VERSION } from "../../shared/contract";',
          'import { resolvePackagedAppDirectory } from "../../lib/runtimePaths";',
        ].join("\n"),
      ),
    ).toEqual([]);
  });

  test("allows shared desktop modules from renderer", () => {
    expect(
      findForbiddenWebRuntimeUsage(
        "repo/frontend/apps/desktop/src/lib/notifications/browser.ts",
        [
          'import type { NotificationClient } from "@shared/contract";',
          'import { createNotificationEngine } from "@shared/notifications";',
        ].join("\n"),
      ),
    ).toEqual([]);
  });
});
