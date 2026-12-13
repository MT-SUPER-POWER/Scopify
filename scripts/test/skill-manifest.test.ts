import { afterEach, describe, expect, it } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  getManifestIncludedSkills,
  planManifestLink,
  planManifestUnlink,
  readSkillManifest,
  writeManifestSkills,
} from "../skill-manifest";

const tempDirs: string[] = [];

function makeTempRoot() {
  const dir = mkdtempSync(join(tmpdir(), "scopify-manifest-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("skill-manifest", () => {
  it("creates .agents/skills.json with sorted include_only entries", () => {
    const root = makeTempRoot();
    const plan = planManifestLink(root, ["worktree-location", "git-conventions"]);
    expect(plan.added).toEqual(["git-conventions", "worktree-location"]);
    expect(plan.nextIncluded).toEqual(["git-conventions", "worktree-location"]);

    writeManifestSkills(root, plan.nextIncluded);
    expect(getManifestIncludedSkills(root)).toEqual(["git-conventions", "worktree-location"]);
  });

  it("preserves unrelated entries and inherits when updating include_only", () => {
    const root = makeTempRoot();
    mkdirSync(join(root, ".agents"), { recursive: true });
    writeFileSync(
      join(root, ".agents/skills.json"),
      JSON.stringify({
        inherits: [{ path: "~/shared/skills.json" }],
        entries: [{ path: "custom/skills", exclude: ["draft-*"] }, { path: "skills" }],
      }),
    );

    const plan = planManifestLink(root, ["git-conventions"]);
    expect(plan.hadUnscopedEntry).toBe(true);
    writeManifestSkills(root, plan.nextIncluded);

    const manifest = readSkillManifest(root);
    expect(manifest?.inherits).toEqual([{ path: "~/shared/skills.json" }]);
    expect(manifest?.entries).toEqual([
      { path: "custom/skills", exclude: ["draft-*"] },
      { path: "skills", include_only: ["git-conventions"] },
    ]);
  });

  it("removes .agents/skills.json when the last skill is unlinked and no other rules remain", () => {
    const root = makeTempRoot();
    writeManifestSkills(root, ["git-conventions"]);
    const unlinkPlan = planManifestUnlink(root, ["git-conventions"]);
    expect(unlinkPlan.removed).toEqual(["git-conventions"]);
    expect(unlinkPlan.nextIncluded).toEqual([]);

    writeManifestSkills(root, unlinkPlan.nextIncluded);
    expect(existsSync(join(root, ".agents/skills.json"))).toBe(false);
  });

  it("keeps other entries intact when skills entry becomes empty", () => {
    const root = makeTempRoot();
    mkdirSync(join(root, ".agents"), { recursive: true });
    writeFileSync(
      join(root, ".agents/skills.json"),
      JSON.stringify({
        entries: [{ path: "other/skills" }, { path: "skills", include_only: ["git-conventions"] }],
      }),
    );

    const unlinkPlan = planManifestUnlink(root, ["git-conventions"]);
    writeManifestSkills(root, unlinkPlan.nextIncluded);

    const saved = JSON.parse(readFileSync(join(root, ".agents/skills.json"), "utf8")) as {
      entries: Array<{ path: string }>;
    };
    expect(saved.entries).toEqual([{ path: "other/skills" }]);
  });
});
