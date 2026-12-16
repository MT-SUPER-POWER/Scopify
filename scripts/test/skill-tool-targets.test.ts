import { describe, expect, it } from "vitest";
import { resolve } from "node:path";
import {
  getToolMode,
  normalizeToolDirectory,
  readToolTargets,
  validateToolDirectory,
} from "../skill-tool-targets";

describe("skill-tool-targets script", () => {
  it("normalizes tool directory paths", () => {
    expect(normalizeToolDirectory("./.my-ai/skills")).toBe(".my-ai/skills");
    expect(normalizeToolDirectory(".my-ai\\skills\\")).toBe(".my-ai/skills");
  });

  it("rejects root skills directory or invalid names", () => {
    expect(() => normalizeToolDirectory("skills")).toThrow();
    expect(() => normalizeToolDirectory("skills/nested")).toThrow();
    expect(() => normalizeToolDirectory(".git/skills")).toThrow();
  });

  it("detects overlapping tool directories", () => {
    const existing = [{ label: "Cursor", directory: ".cursor/skills" }];
    expect(() => validateToolDirectory(".cursor/skills", existing)).toThrow("重叠");
    expect(() => validateToolDirectory(".cursor/skills/sub", existing)).toThrow("重叠");
    expect(() => validateToolDirectory(".my-ai/skills", existing)).not.toThrow();
  });

  it("exposes Antigravity as a manifest-mode built-in target", () => {
    const targets = readToolTargets(resolve(import.meta.dirname, "../.."));
    const antigravity = targets.find((t) => t.label === "Antigravity");
    expect(antigravity).toBeDefined();
    expect(antigravity?.directory).toBe(".agents/skills.json");
    expect(getToolMode(antigravity!)).toBe("manifest");
  });
});
