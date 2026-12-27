import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Vercel 在安装依赖之前运行。返回 0 跳过构建，返回 1 继续构建。
// 从该分支上次成功部署开始比较，覆盖一次推送的多个提交以及此前失败的构建。
const previous = process.env.VERCEL_GIT_PREVIOUS_SHA;
if (!previous || !/^[0-9a-f]{40}$/i.test(previous)) process.exit(1);

// 文档的歌词舞台和音乐平台演示通过 tsconfig 路径别名直接引用桌面源码。
const desktopInputs = [
  "shared/contract",
  "src/components/lyrics",
  "src/constants/facetBackground.ts",
  "src/constants/foliaAssets.ts",
  "src/constants/rhineBackground.ts",
  "src/constants/wenflash.ts",
  "src/hooks/lyrics",
  "src/lib/lyrics",
  "src/lib/music/imageUrl.ts",
  "src/lib/playback-core",
  "src/lib/providers/netease/adapters/track.ts",
  "src/lib/providers/qq/adapters/track.ts",
  "src/lib/web/download.ts",
  "src/store/module/lyrics.ts",
  "src/store/module/ui.ts",
  "src/types/core/ui.ts",
  "src/types/lyrics",
  "src/types/playback",
  "src/types/player",
  "src/types/providers",
  "src/types/social",
  "src/types/song",
  "src/types/user",
];

const inputs = [
  "repo/frontend/apps/docs",
  "repo/frontend/packages/ui",
  "repo/frontend/packages/music-domain",
  ...desktopInputs.map((path) => `repo/frontend/apps/desktop/${path}`),
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  ".npmrc",
  ".node-version",
  ".vercelignore",
  "patches",
];

const root = fileURLToPath(new URL("../../../../../", import.meta.url));
const result = spawnSync("git", ["diff", "--quiet", previous, "HEAD", "--", ...inputs], {
  cwd: root,
  stdio: "inherit",
});

// 浅克隆缺少基准提交或 Git 不可用时，宁可构建也不漏发。
process.exit(result.status === 0 ? 0 : 1);
