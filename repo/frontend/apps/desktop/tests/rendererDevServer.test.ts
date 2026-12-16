import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rendererDevServer } from "../lib/desktopConfig";

test("Vite reads the shipped defaults before first launch and prefers saved settings thereafter", () => {
  const dir = mkdtempSync(join(tmpdir(), "scopify-dev-server-"));
  const defaults = join(dir, "app.config.default.yml");
  const saved = join(dir, "app.config.yml");
  try {
    expect(rendererDevServer(dir)).toEqual({ host: "127.0.0.1", port: 5173 });
    writeFileSync(defaults, "frontend: { host: localhost, devPort: 5180 }");
    expect(rendererDevServer(dir)).toEqual({ host: "localhost", port: 5180 });
    expect(existsSync(saved)).toBe(false);

    writeFileSync(saved, 'frontend: { host: " 127.0.0.1 ", devPort: "3000" }');
    expect(rendererDevServer(dir)).toEqual({ host: "127.0.0.1", port: 3000 });
    writeFileSync(saved, "frontend: { devPort: 65536 }");
    expect(rendererDevServer(dir).port).toBe(5173);
  } finally {
    for (const file of [saved, defaults]) if (existsSync(file)) unlinkSync(file);
    rmdirSync(dir);
  }
});
