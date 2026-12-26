import { readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "@x18n/cli";
import { MUSIC_CAPABILITIES } from "./repo/frontend/packages/music-domain/src/capability";

const rootDir = dirname(fileURLToPath(import.meta.url));
const sourceLocaleDir = resolve(rootDir, "repo/frontend/apps/desktop/src/locales/zh-CN");

// 从源语言目录自动读取命名空间，避免新增 JSON 后与手写列表漂移。
const NAMESPACES = readdirSync(sourceLocaleDir)
  .filter((file) => file.endsWith(".json"))
  .map((file) => file.slice(0, -".json".length))
  .sort();

// 从领域包能力表自动派生排除规则，避免能力名被误判为缺失的文案键。
const CAPABILITY_EXCLUDES = MUSIC_CAPABILITIES.filter((name) => name.includes(".")).map((name) =>
  name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
);

const usageKeyPattern = [
  String.raw`(?<!operation: )(?<!event: )(?<!Symbol.for\()(?<!reportActionFailure\()["']`,
  `(?!(?:${CAPABILITY_EXCLUDES.join("|")})["'])`,
  `((?:${NAMESPACES.join("|")})\\.[a-zA-Z][a-zA-Z0-9._]+)["']`,
].join("");

export default defineConfig({
  sourceLocale: "zh-CN",
  locales: ["zh-CN", "zh-TW", "en-US"],
  presets: ["react-i18next"],
  keyStyle: "flat",
  namespace: {
    separator: ".",
    default: "common",
  },
  resources: [
    {
      pattern: "repo/frontend/apps/desktop/src/locales/{locale}/{namespace}.json",
    },
  ],
  checks: {
    // 平铺键结构下存在合法的前缀复用（如 playbar.quality.immerse 与 playbar.quality.immerse.c51）。
    "key-conflict": "off",
    // zh-TW 与 zh-CN 存在大量合法同形文案。
    "identical-to-source": "off",
  },
  extract: {
    ignore: ["**/styles/**", "**/lib/**", "**/types/**", "**/store/**", "**/constants/**"],
    ignoreCallees: ["cn", "clsx", "cva", "twMerge"],
    ignoreAttributes: [
      "className",
      "class",
      "style",
      "key",
      "id",
      "ref",
      "href",
      "src",
      "type",
      "name",
      "width",
      "height",
      "target",
      "rel",
      "d",
    ],
  },
  usage: {
    include: [
      "repo/frontend/apps/desktop/src/**/*.{ts,tsx}",
      "repo/frontend/packages/ui/folia/**/*.{ts,tsx}",
    ],
    exclude: [
      "repo/frontend/apps/desktop/src/types/**",
      "repo/frontend/apps/desktop/src/routeTree.gen.ts",
    ],
    calls: [
      {
        callee: "translate",
        key: 1,
        params: { arg: 2 },
      },
    ],
    regex: [
      {
        extensions: ["ts", "tsx"],
        patterns: [usageKeyPattern],
      },
    ],
    keysInUse: ["library.listeningReport.timeOfDay.*"],
  },
});
