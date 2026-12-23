# 系统架构与构建

Scopify 使用 **pnpm Workspaces + Turborepo** 管理桌面应用、共享包、组件文档与后端子模块，目前已收敛为纯桌面架构（Electron + electron-vite）。

## Monorepo 目录结构

```text
Scopify/
├── repo/
│   ├── frontend/
│   │   ├── apps/
│   │   │   ├── desktop/            # Electron 主进程、Preload、React Renderer 与 Rust NAPI-RS 原生模块
│   │   │   └── docs/               # Fumadocs 组件文档与交互预览
│   │   └── packages/
│   │       ├── ui/                 # 基础与扩展 UI 组件库 (@scopify/ui)
│   │       └── music-domain/       # 音乐领域共享逻辑 (@scopify/music-domain)
│   └── backend/
│       ├── ncm-api/                # 网易云音乐后端 API (submodule)
│       └── qq-music-api/           # QQ 音乐后端 API (submodule)
├── docs/                           # 仓库与开发者文档
├── scripts/                        # 根级工具与质量检查脚本
├── package.json                    # 根工作区命令入口
└── turbo.json                      # 跨包任务编排与缓存策略
```

## Desktop 进程与源码分层

`repo/frontend/apps/desktop/` 是桌面应用的唯一运行主体，由 `electron.vite.config.ts` 统一构建 Main、Preload 与 Renderer：

```text
desktop/
├── electron/
│   ├── main/
│   │   ├── core/                   # 窗口管理、服务装配 (serviceHost.ts) 与生命周期
│   │   └── service/                # 按功能划分的主进程服务目录
│   │       ├── audio/              # 原生音频与音频特征传输
│   │       ├── backend/            # 本地后端托管与端口探测
│   │       ├── cache/              # 缓存目录与清理
│   │       ├── desktop/            # 桌面图标、壁纸与 wallpaper-helper 桥接
│   │       ├── discordPresence/    # Discord Rich Presence（基于 scopify-media-ctrl）
│   │       ├── externalLinks/      # 外链统一交由系统默认浏览器打开
│   │       ├── imageSampling/      # 封面取色与采样
│   │       ├── mcp/                # 本机 Loopback MCP 服务与工具授权
│   │       ├── nativeModules/      # NAPI-RS 原生模块懒加载器 (loader.ts)
│   │       ├── notifications/      # 系统桌面通知
│   │       ├── playback/           # 播放 Broker、Gateway 与任务栏进度
│   │       ├── renderer/           # 渲染层宿主、窗口控制与协议处理
│   │       └── updates/            # 应用内自动更新与 Beta 通道选择
│   └── preload/                    # contextBridge 暴露受控 API
├── shared/
│   ├── contract/                   # Main / Preload / Renderer 版本化共享契约 (@shared/contract)
│   └── notifications/              # 通知偏好、文案与引擎 (@shared/notifications)
├── src/                            # React 19 + Tailwind CSS v4 渲染层
│   ├── routes/                     # TanStack Router 文件路由（含各伴随窗口入口）
│   ├── components/                 # 业务 UI 组件
│   ├── hooks/                      # 业务 Hooks
│   ├── lib/                        # API 客户端、playback-core 与基础设施
│   ├── locales/                    # 多语言 JSON 资源与 i18next 注册
│   ├── store/                      # Zustand 状态管理
│   └── types/                      # 类型定义（按领域划分，不建 index 聚合）
└── native/                         # 4 个 Rust NAPI-RS 原生模块
```

渲染层路径别名由 `tsconfig.web.json` 与 `electron.vite.config.ts` 对齐：`@/*` 指向 `src/*`，`@shared/*` 指向 `shared/*`。多窗口通过 TanStack Router 路由隔离渲染，除主工作区（`_auth/`、`_dashboard/`）外，独立入口包括 `desktop-lyrics`、`desktop-playback-controller`、`dynamic-island`、`taskbar-lyric`、`tray` 与 `app-close`。

## 核心运行机制

### 跨窗口播放同步

主窗口 Renderer 持有唯一的 Playback Authority；桌面歌词、灵动岛、任务栏歌词、动态壁纸与独立控制器不再各自拼接多套事件源：

- **Broker 与 Replica**：Main 进程的 `service/playback/broker/` 通过 MessagePort 为所有陪伴窗口分发原子 Bootstrap 快照与有序状态更新。
- **时间投影**：播放位置采用时钟锚点（Clock Anchor）+ 1 Hz 校准在各窗口本地推进；普通校准不允许可见时间倒退，仅显式跳变（Discontinuity）触发硬跳。
- **频谱通道**：音频频谱使用独立的 latest-wins 高频通道，允许丢帧而不积压历史消息。

### 快捷键与命令套链

全应用采用声明式唯一真实源（`src/constants/shortcuts.ts` 中的 `SHORTCUT_COMMAND_DEFINITIONS`）：

- 命令的唯一标识、分组、多语言文案、图标、默认按键、可用性与执行逻辑在一处声明；
- `ShortcutCommandId` 联合类型从声明表自动推导；
- 窗口快捷键监听、快捷键设置页、帮助弹窗与命令面板直接消费同一份声明表，不维护重复 `switch`。

## 构建编排、缓存与质量门禁

Desktop 的构建任务图集中定义在 `repo/frontend/apps/desktop/turbo.json`，根 `package.json` 负责触发目标：

| 阶段 / 任务 | 说明 |
| --- | --- |
| `dev` | 先确保 Electron 与本机 `wallpaper-helper` 就绪，再启动 `electron-vite dev` 与 `i18n:watch` |
| `build:host` | 生成 i18n 类型、准备 Stem Mixer 资源并用 `electron-vite build` 输出 Main / Preload / Renderer |
| `prepare:app` | 组装待打包应用目录 `build/desktop/app/`（含后端入口、资源与原生 `.node`） |
| `check:runtime-bundle` | 校验 `build/desktop/app/` 运行时产物完整性 |
| `package:win` / `package:mac` | 本地构建本平台原生模块并执行 `electron-builder`。发布时由 [工作流](publishing.md) 准备双架构原生模块并校验运行时，再直接运行桌面端 `:prebuilt` 脚本生成安装包 |

### Turbo 缓存与类型检查

- **磁盘预算**：根目录 `turbo.json` 配置本地缓存上限为 `2GB` / `7d`；构建产物目录与打包输出（`out/`、`build/`）不纳入 Turbo 缓存，native 模块复用 Rust `target/` 编译缓存。
- **增量并行类型检查**：各工作区 `typecheck` 输出 `.cache/*.tsbuildinfo`（Desktop 按 `tsconfig.node.json` / `tsconfig.web.json` 拆分为 `typecheck-node.tsbuildinfo` 与 `typecheck-web.tsbuildinfo`）并通过虚拟节点 `typecheck:transit` 传播上游依赖变化；`@scopify/docs#typecheck` 显式依赖 `@scopify/desktop#typecheck:transit`，保证路径别名修改也能触发文档站重新校验。
- **架构边界门禁**：`pnpm run check:architecture` 强制渲染层仅通过 `src/lib/runtime/index.ts` 访问宿主能力并隔离 Desktop 与后端源码。
- **Git 钩子分工**：`pre-commit` 执行 `turbo run lint:staged`（轻量架构检查 + `lint-staged` Prettier / Oxlint）；`pre-push` 运行 `scripts/pre-push-typecheck.ts`，按推送范围对改动工作区及下游运行增量 `typecheck`。
