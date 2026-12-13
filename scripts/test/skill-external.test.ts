import { afterEach, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  checkExternalSkills,
  computeSkillDirectoryHash,
  discoverNpmPackagesWithSkills,
  discoverSkillsInDirectory,
  installNpmSkills,
  normalizeGitHubSource,
  parseSkillFrontmatter,
  readSkillsLock,
} from "../skill-external";

const tempDirs: string[] = [];

function makeTempRoot() {
  const dir = mkdtempSync(join(tmpdir(), "scopify-external-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("skill-external", () => {
  it("rejects external entries outside their locked source before syncing", () => {
    const root = makeTempRoot();
    const entry = {
      sourceType: "npm",
      source: "@acme/pack",
      skillPath: "skills/demo/SKILL.md",
      computedHash: "local",
    };
    for (const bad of [
      { skillPath: "../SKILL.md" },
      { source: "../pack" },
      { skillPath: "C:\\outside\\SKILL.md" },
    ]) {
      const skills = { demo: { ...entry, ...bad } };
      writeFileSync(join(root, "skills-lock.json"), JSON.stringify({ version: 1, skills }));
      expect(() => readSkillsLock(root)).toThrow("skills-lock.json");
    }
  });

  it("normalizes GitHub owner/repo and URLs", () => {
    expect(normalizeGitHubSource("mattpocock/skills")).toEqual({
      source: "mattpocock/skills",
      cloneUrl: "https://github.com/mattpocock/skills.git",
    });
    expect(normalizeGitHubSource("https://github.com/antfu/skills/")).toEqual({
      source: "antfu/skills",
      cloneUrl: "https://github.com/antfu/skills.git",
    });
  });

  it("parses single-line and multiline YAML frontmatter", () => {
    const root = makeTempRoot();
    const skillMd = join(root, "SKILL.md");
    writeFileSync(
      skillMd,
      [
        "---",
        "name: demo-skill",
        "description: >-",
        "  First line",
        "  second line.",
        "---",
        "# Demo",
      ].join("\n"),
    );

    expect(parseSkillFrontmatter(skillMd)).toEqual({
      name: "demo-skill",
      description: "First line second line.",
    });
  });

  it("discovers npm skills, installs them into skills/, and detects local customization", () => {
    const root = makeTempRoot();
    const pkgSkillDir = join(root, "node_modules/@acme/skills-pack/skills/demo-skill");
    mkdirSync(pkgSkillDir, { recursive: true });
    writeFileSync(
      join(root, "node_modules/@acme/skills-pack/package.json"),
      JSON.stringify({ name: "@acme/skills-pack", version: "1.2.0" }),
    );
    writeFileSync(
      join(pkgSkillDir, "SKILL.md"),
      "---\nname: demo-skill\ndescription: Demo\n---\n# Demo\n",
    );

    const discovered = discoverSkillsInDirectory(join(root, "node_modules/@acme/skills-pack"));
    expect(discovered.map((s) => s.name)).toEqual(["demo-skill"]);

    const npmPackages = discoverNpmPackagesWithSkills(root);
    expect(npmPackages).toHaveLength(1);
    expect(npmPackages[0].packageName).toBe("@acme/skills-pack");

    const installed = installNpmSkills(root, npmPackages[0], ["demo-skill"]);
    expect(installed).toEqual(["demo-skill"]);

    const lock = readSkillsLock(root);
    expect(lock.skills["demo-skill"]).toEqual({
      source: "@acme/skills-pack",
      sourceType: "npm",
      skillPath: "skills/demo-skill/SKILL.md",
      version: "1.2.0",
      computedHash: computeSkillDirectoryHash(pkgSkillDir),
    });

    expect(checkExternalSkills(root)[0].state).toBe("up-to-date");

    writeFileSync(
      join(root, "skills/demo-skill/SKILL.md"),
      `${readFileSync(join(root, "skills/demo-skill/SKILL.md"), "utf8")}\nCustomized\n`,
    );
    expect(checkExternalSkills(root)[0].state).toBe("customized-up-to-date");
  });
});
