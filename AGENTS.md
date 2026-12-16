# Scopify — Agent Instructions

Scopify 是 **Electron + electron-vite（React 19 + TanStack Router）** 的跨平台桌面音乐播放器。根目录是 pnpm Workspaces + Turborepo 编排层；桌面应用与渲染层全部收敛于 `repo/frontend/apps/desktop`（主进程与 Preload 位于 `electron/`，渲染层位于 `src/`，跨进程共享契约与通知位于 `shared/{contract,notifications}`），文档站位于 `repo/frontend/apps/docs`（Next.js + Fumadocs）。前端与 `repo/backend/ncm-api`、`repo/backend/qq-music-api` 解耦部署；网易云后端有自己的 [AGENTS.md](./repo/backend/ncm-api/AGENTS.md)。

**本文件是 Agent 的入口与工作约定；桌面渲染层代码结构规范统一写在 [skills/nextjs-project-structure/rules/](./skills/nextjs-project-structure/rules/)，贡献者入口见 [CONTRIBUTING.md](./CONTRIBUTING.md)。** 下文中未加前缀的 `routes/`、`components/`、`types/`、`hooks/`、`lib/` 和 `store/` 路径都相对于 `repo/frontend/apps/desktop/src/`。新建或修改代码时必须遵守；发现 inline 类型、散落 hook 等历史债务时，顺手迁移到正确目录。

---

## 检查约定

本地在提交时运行暂存文件检查与轻量架构检查，在 push 前对本次推送改动的工作区运行类型检查。Agent 通常不 push，类型问题不会被任何本地钩子发现，所以 Agent 在**整项任务完成时**补一次受影响工作区的类型检查，过程中不做。全仓 lint 由开发者按需执行，并由 CI 兜底。不要把“提交前检查”理解为 Agent 必须额外执行一轮检查。

- **正常提交即可**：只暂存本次任务文件，通过 `git commit` 触发 `.husky/pre-commit`，由 Turbo 的根任务 `lint:staged` 依赖 `check:architecture` 后执行 `lint-staged`。暂存文件交给 Prettier 和所在工作区的 Oxlint；工作区依据自身 `package.json` 的 `lint` 声明自动识别。无需手动重复钩子检查。
- **推送前集中修类型**：`.husky/pre-push` 运行 `scripts/pre-push-typecheck.ts`，按推送范围找出改动到的工作区，经 Turbo 对它们及依赖它们的工作区运行增量 `typecheck`（Desktop 有改动时另带上通过路径别名编译桌面渲染层源码的 docs）；根 `tsconfig.json`、`package.json`、锁文件变化或推送 tag 时检查全部工作区。提交时不做类型检查，被拦下时按下文“发现问题就修”处理。push 时不执行 lint 或 build；CI 独立执行全仓质量检查。
- **任务完成时检查一次类型**：用户交给的整件事做完、准备报告完成之前，对本次任务改动到的工作区运行一次增量类型检查，无论是否提交、是否 push：`pnpm exec turbo run typecheck --filter=...<包名>`，改动跨几个工作区就加几个 `--filter`，`...` 会带上依赖它们的工作区；docs 通过路径别名直接编译 Desktop 渲染层源码，不在 `...` 的包依赖图里，改了 Desktop 时另加 `--filter=@scopify/docs`；改了根 `tsconfig.json`、`package.json` 或锁文件时改用 `pnpm run typecheck`。检查读取工作区当前文件，未提交的改动也在内。
  - **只在完成时跑一次**：写代码过程中、每完成一步、每次 commit 之后都不跑；子步骤、单个 commit、阶段性汇报都不算“任务完成”。中途只在出现报错或用户要求时排查。同一会话里用户追加的后续修改，各自完成时再跑一次。
  - **发现问题就修**：检查报出的错误直接修，修完重跑同一条命令直到通过，不要把报错原样交还给用户；无论错误是否由本次改动引起，只要挡住了检查或 push 就一并修掉，并在报告里说明来源。修法要对症，不放宽规则、不加 `any` 或 `@ts-ignore` 糊过去；只有修复需要改动产品行为或做取舍时才先问用户。修复按正常提交流程单独追加 commit。
  - **可以省略的情况**：本次改动不含 TS/TSX/JSON（纯文档、样式表、Markdown），或任务已经 push 且 pre-push 类型检查通过。
- **统一编排**：`pnpm run lint` 仅调用 Turbo，工作区 `lint` 通过 `^lint`、`//#check:architecture` 与 `//#check:i18n` 组合，共享包脚本覆盖检查由工作区与根任务协同完成。`@scopify/desktop#lint` 显式依赖 `//#check:architecture`，不引入独立后端的 lint；不因整理而放宽既有规则。
- **钩子失败时再处理**：读取实际错误，修复问题后重新提交或推送；既有问题挡住了钩子同样就地修复并在报告中说明。不得跳过或禁用钩子（包括 `--no-verify`），也不得为了通过而放宽规则。
- **禁止主动追加重复检查**：除“任务完成时检查一次类型”那一次外，无论阶段完成还是准备提交，都不要自行运行全仓或包级的 lint、TypeScript/typecheck、Prettier 检查、build，也不要手动重复提交钩子已覆盖的检查。用户明确要求某项检查时，才按指定范围执行。
- **明确覆盖边界**：提交钩子不执行全仓 Lint 检查或 TypeScript 检查；pre-push 只检查受影响工作区的类型，且读取工作区当前文件（未提交的改动也会参与）。push 成功不代表全仓 lint 通过。全量 lint、类型检查、格式检查、测试与提交信息检查由 `.github/workflows/ci.yml` 兜底；只报告实际执行结果。
- **测试按业务需要决定**：仅在本次业务逻辑确有必要时编写或运行小范围、针对性的单元测试；不要例行添加测试、运行全量测试或扩大验证范围。用户指定测试范围时遵循用户要求。
- **适用于所有 Agent 和 Skill**：其他 Skill 中通用的“检查清单”“提交前验证”不构成额外运行上述检查的授权；在本仓库以本节为准。报告实际执行结果和未覆盖范围即可，不为补齐报告而追加检查。

---

## Quick Start

| 项 | 值 |
| --- | --- |
| 包管理器 | **pnpm**（12.x，见 `packageManager`） |
| 脚本运行时 | **Bun**（>= 1.3.11，执行 TypeScript 工具脚本） |
| 测试 | **Vitest**（使用对应工作区的 `pnpm run test`） |
| Node | 24.24.0（`.node-version` 与根 `package.json` 的 `devEngines.runtime` 保持一致） |

```bash
pnpm install
pnpm run dev               # 启动桌面客户端 (electron-vite dev)
pnpm run dev:full          # 桌面端 + 网易云 / QQ 音乐双后端联调
pnpm run dev:docs          # 启动文档站 (Next.js / Fumadocs)
pnpm run bump              # 统一升级版本（3 个 package.json）
pnpm run changelog:preview # 预览下个版本的更新说明
pnpm run skills            # 链接、创建或管理项目 Skills
```

i18n 类型生成与文案审计由桌面工作区维护，命令见 [国际化文档](docs/i18n.md) 与 [Desktop README](repo/frontend/apps/desktop/README.md)。

---

## 目录结构（实际约定）

```
Scopify/
├── repo/
│   ├── frontend/
│   │   ├── apps/
│   │   │   ├── desktop/                      # Electron 主进程、Preload、React 渲染层与原生模块
│   │   │   │   ├── electron/                 # Electron 宿主源码（main/ 与 preload/）
│   │   │   │   ├── shared/                   # 跨进程共享契约与通知（contract/、notifications/）
│   │   │   │   ├── src/                      # React 19 + TanStack Router + Tailwind CSS v4 渲染层
│   │   │   │   │   ├── routes/               # TanStack Router 文件路由与路由专属 -components/
│   │   │   │   │   ├── components/           # 按业务领域组织的 UI
│   │   │   │   │   ├── types/                # 业务、API 与 Props 类型
│   │   │   │   │   ├── hooks/                # 业务 hooks
│   │   │   │   │   ├── lib/                  # API 客户端、playback-core 与基础设施
│   │   │   │   │   ├── store/                # Zustand 全局状态
│   │   │   │   │   ├── constants/            # 静态配置与枚举
│   │   │   │   │   ├── locales/              # 多语言 JSON 资源与注册
│   │   │   │   │   └── public/               # 渲染层静态资源（vite publicDir）
│   │   │   │   ├── native/                   # Rust NAPI-RS 原生模块（audio-engine/media-ctrl/taskbar-lyric/wallpaper-helper）
│   │   │   │   ├── scripts/                  # 原生构建、资源准备与打包校验脚本
│   │   │   │   ├── tests/                    # 主进程与渲染层（tests/renderer/）单元测试
│   │   │   │   ├── electron.vite.config.ts   # Main / Preload / Renderer 统一构建配置
│   │   │   │   ├── electron-builder.config.ts # 平台打包与发布配置
│   │   │   │   ├── lib/runtimePaths.ts       # 构建产物目录定义
│   │   │   │   ├── out/                      # electron-vite 构建产物（不提交）
│   │   │   │   │   ├── main/index.js         # 开发与生产主进程产物
│   │   │   │   │   ├── preload/index.cjs     # CJS 预加载产物
│   │   │   │   │   └── renderer/             # Renderer 静态构建产物
│   │   │   │   ├── build/desktop/app/        # prepare:app 组装的待打包应用目录（不提交）
│   │   │   │   ├── build/release/            # 安装包输出（不提交）
│   │   │   │   ├── config/                   # 桌面配置（app.config.default.yml）
│   │   │   │   └── public/                   # 桌面宿主图标与系统资源
│   │   │   └── docs/                         # Next.js + Fumadocs UI 组件文档与交互预览
│   │   └── packages/
│   │       ├── ui/                           # 共享 UI 组件库 (@scopify/ui)
│   │       └── music-domain/                 # 跨平台音乐领域模型与接口 (@scopify/music-domain)
│   └── backend/
│       ├── ncm-api/                          # 网易云音乐后端（submodule）
│       └── qq-music-api/                     # QQ 音乐后端（submodule）
├── package.json                              # workspace 脚本入口
└── turbo.json                                # 任务编排与缓存
```

### Desktop Path Aliases（`repo/frontend/apps/desktop/tsconfig.{web,node}.json` 与 `electron.vite.config.ts`）

- **渲染层（`tsconfig.web.json` / `renderer`）**：

| Alias | 路径 |
| --- | --- |
| `@/*` | `repo/frontend/apps/desktop/src/*` |
| `@shared/*` | `repo/frontend/apps/desktop/shared/*` |
| `@scopify/ui` / `@scopify/ui/*` | `repo/frontend/packages/ui/src/*` |

- **主进程 / Preload / 脚本（`tsconfig.node.json` / `main` / `preload`）**：

| Alias | 路径 |
| --- | --- |
| `@/*` | `repo/frontend/apps/desktop/*` |
| `@main/*` | `repo/frontend/apps/desktop/electron/main/*` |
| `@preload/*` | `repo/frontend/apps/desktop/electron/preload/*` |
| `@shared/*` | `repo/frontend/apps/desktop/shared/*` |
| `@scopify/{audio-engine,media-ctrl,wallpaper-helper}` | `repo/frontend/apps/desktop/native/*` |

优先使用 `@/types/...`、`@/lib/...`、`@/components/...`、`@shared/...`。

---

## 更新说明：从 commit 自动生成

不手写 changelog。`docs/CHANGELOG.md`、应用内 What's New 和 GitHub Release 都由 [git-cliff](https://git-cliff.org)（`cliff.toml`）从 commit 生成：

| commit 类型 | 展示分组 |
| --- | --- |
| `feat` | 新增 |
| `fix` | 修复 |
| `perf` | 优化 |
| 其他类型，或 scope 为 `ci` / `deps` / `release` | 不展示 |

- `feat` / `fix` / `perf` 的 subject 会原样给用户看，建议用中文写用户能感知的结果，工程细节放 body。
- commitlint（husky `commit-msg` hook 与 PR CI）只检查 `type(scope): subject` 格式。
- 开发时 What's New 会显示「即将发布」，即上个 tag 之后的提交，用来检查措辞。
- 发版只需推一个 tag：`git tag v2.0.4 && git push origin v2.0.4`。CI 以 tag 为版本号打包、生成 Release Notes，再把 CHANGELOG 和 3 个 `package.json` 的版本号回写到 master（发版后 `git pull` 即可）。
- v2.0.3 及更早的手写记录冻结在 `docs/archive/CHANGELOG-legacy.md`，不再维护。

---

## 代码规范与架构约定

前端代码结构的规范是三篇文档，新建或修改页面、组件、数据请求前先读对应的一篇：

| 文档 | 内容 |
| --- | --- |
| [项目结构与拆分原理](skills/nextjs-project-structure/rules/architecture.md) | layout / slot / page / template 的分工、页面怎么拆、类型与 hooks 放哪 |
| [组件规则](skills/nextjs-project-structure/rules/components.md) | `@scopify/ui`、`components/`、`-components/` 三层归属与升级规则 |
| [数据请求与边界](skills/nextjs-project-structure/rules/data-and-boundaries.md) | 请求三层封装、Query 边界、状态协议与 Suspense |

核心原则：**layout（`route.tsx`）决定放在哪，slot（`-<slot>/Slot.tsx`）决定放什么，page（`index.tsx`）只是随 URL 切换的那一块**；组件分三层：可抽象为最小复用案例的原子 Base 进 `@scopify/ui`（类似 shadcn 可拆解层次的跨路由基础）；Base 满足不了要求时、基于 Base 改造且多路由复用的业务组件进 `components/<领域>/`；页面特有、基于 Base 改造且不多路复用的小组件放路由专属 `-components/`（禁止跨路由导入）；拆分是因内容多且某一块集中表达一个独立功能，一切为了功能聚焦与清晰表达，不为拆而拆。

规则文件放在 `skills/nextjs-project-structure/rules/`，是唯一来源；仓库文档总入口见 `docs/index.md`。

### `types/` 目录约定

`types/` 先按业务领域建目录（尽量与 `components/` 业务目录同名，如 `types/playlist/`、`types/user/`），目录内再分层：`model.ts`（业务实体）、`api.ts`（请求/响应）、`components.ts`（复用 Props）；同一领域有更多主题时用 `<主题>.ts`、`<主题>Api.ts`、`<主题>Components.ts`。不建 `index.ts` 聚合出口，导入时直接指向具体文件，例如 `@/types/playlist/api`。根目录只保留 `electron.d.ts`（`window.electronAPI` 全局声明，路径被架构检查引用）与 `vite-env.d.ts`。新增类型先查 [types/README.md](repo/frontend/apps/desktop/src/types/README.md) 的领域索引。

### Query 状态与错误边界

任何新增或修改数据请求、页面加载/错误状态、分页、Mutation、媒体播放错误处理时，必须阅读并遵循 [数据请求与边界](skills/nextjs-project-structure/rules/data-and-boundaries.md)。

- Query 管理请求状态；React 边界决定失败影响范围。按可独立恢复的业务区域划分边界，禁止把独立请求的错误聚合成整页错误。
- 调用 Query 的组件必须位于对应边界内部；首次无数据失败进入边界，有缓存的后台刷新失败保留内容。`undefined`、成功空数组、暂停请求、取消请求必须区分。
- 分页、用户操作、媒体错误在各自区域处理，不抹去页面或已加载内容。请求失败不得用 `[]`/`null` 伪装成功；收藏等状态不可在失败时伪造默认值。
- 复用统一的 Query 错误边界、错误分类与重试协议；`QueryCache.onError` / `MutationCache.onError` 负责记录，不负责决定页面 UI。
- 迁移按业务区域提交，删除被替代的手工聚合状态和无效封装；遵守本文件的检查约定，不因重构扩大本地检查范围。

### Electron 主进程服务目录

主进程服务统一放在 `repo/frontend/apps/desktop/electron/main/service/`，按功能分目录，不再使用并列的 `capabilities/` 与 `services/`：

- `audio/`：原生音频与音频特征传输。
- `playback/`：播放 Broker 与 Gateway。
- `desktop/`：桌面图标、壁纸与共享桌面原生模块。
- `mcp/`：MCP 服务与播放工具。
- `backend/`、`renderer/`、`cache/`、`updates/`：后端托管、渲染宿主、页面缓存与更新。
- `externalLinks/`、`notifications/`、`discordPresence/`：外链、通知与 Discord 状态。
- `imageSampling/`：封面取色与采样。
- `nativeModules/`：通用原生模块加载。

生命周期组装放在 `core/serviceHost.ts`；服务相关类型放在桌面端全局 `types/`，不通过旧目录建立兼容转发。

### Desktop external links

桌面端外部网页统一由 Electron 主进程 `service/externalLinks/index.ts` 交给系统默认浏览器打开；不要为外链新建 BrowserWindow，不要在单个窗口中覆盖全局的新窗口处理规则。

### Shared UI package boundary

任何新增、迁移、修改或消费 `repo/frontend/packages/ui` 中的基础组件、shadcn CLI 组件、Scopify 扩展组件或共享 UI token 时，**必须**遵循：👉 **[skills/ui-package-boundaries/](skills/ui-package-boundaries/SKILL.md)**

该规范强制区分原生 `shadcn/` vendor 层与 `scopify/` 扩展层：标准 props 与 token 能满足的需求直接使用原生组件；只有原生 API 与主题 token 都不足时，才从对应原生组件复制到 `scopify/` 并扩展；带路由、状态、API 或 i18n 耦合的组件留在应用业务层。

---

---

### Backend

NetEase API 服务位于 `repo/backend/ncm-api/`（git submodule）。渲染层通过 `repo/frontend/apps/desktop/src/lib/providers/netease/client.ts` 访问（QQ 音乐为 `lib/providers/qq/client.ts`，共用部分在 `lib/web/http/createApiClient.ts`），开发时可用 `pnpm run dev:backend:ncm` 启动。QQ 音乐 API 位于 `repo/backend/qq-music-api/`，用 `pnpm run dev:backend:qq` 启动，`pnpm run dev:backend:all` 同时启动两个后端；多平台方案见 [docs 多平台接入方案](<./repo/frontend/apps/docs/content/docs/(framework)/multi-provider.mdx>)。后端规范见 [backend/ncm-api/AGENTS.md](./repo/backend/ncm-api/AGENTS.md)。

<!-- CODEGRAPH_START -->

## CodeGraph

In repositories indexed by CodeGraph (a `.codegraph/` directory exists at the repo root), reach for it BEFORE grep/find or reading files when you need to understand or locate code:

- **MCP tool** (when available): `codegraph_explore` answers most code questions in one call — the relevant symbols' verbatim source plus the call paths between them, including dynamic-dispatch hops grep can't follow. Name a file or symbol in the query to read its current line-numbered source. If it's listed but deferred, load it by name via tool search.
- **Shell** (always works): `codegraph explore "<symbol names or question>"` prints the same output.

If there is no `.codegraph/` directory, skip CodeGraph entirely — indexing is the user's decision.
<!-- CODEGRAPH_END -->
