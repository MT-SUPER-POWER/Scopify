# Scopify Desktop

Scopify's Electron desktop application. It owns the main process, preload script, React Renderer (TanStack Router + Vite + React Compiler), native NAPI-RS modules, updater, and packaging configuration.

## 构建目录与配置

| 文件或目录 | 职责 |
| --- | --- |
| `turbo.json` | Desktop 开发、宿主、native、组装与平台打包的依赖图 |
| `electron.vite.config.ts` | Main、Preload 与 Renderer（含 React Compiler）的入口、别名与构建配置 |
| `electron-builder.config.ts` | 安装包、平台资源与发布配置 |
| `lib/runtimePaths.ts` | 构建产物目录与打包目录的公共定义 |
| `scripts/` | 原生构建、Renderer 资源准备与打包校验 |
| `out/` | `electron-vite` 构建产物（`main/index.js`、`preload/index.cjs`、`renderer/`） |
| `build/desktop/app/` | 待打包应用根目录（同步了 `out/`、精简 `package.json`、`public/` 与原生 `.node`） |
| `public/` | 桌面宿主的图标和系统脚本 |
| `index.html`、`src/lib/startup/` | 主窗口首帧和启动遮罩，在首页布局就绪后原位揭开 |
| `build/release/` | 安装包输出 |

`electron-vite` 统一构建 Main、Preload 与 Renderer 到 `out/`，`prepare:app` 将产物、`public/` 与原生模块组装进 `build/desktop/app/`，再由 `electron-builder` 生成安装包。

根 `package.json` 只选择目标，由 Desktop 的 `turbo.json` 编排叶子脚本。开发请使用根目录 `pnpm run dev`，由任务图准备 Electron 和本机 `wallpaper-helper`；生产 `pnpm run build:desktop` 组装并校验应用，`pnpm run package:win` / `package:mac` 自动补齐 native 后生成安装包。CI 使用 `package:win:prebuilt` / `package:mac:prebuilt` 复用预构建的原生模块产物。打包命令显式使用 `electron-builder.config.ts`。完整任务图见 [系统架构与构建](../../../../docs/architecture.md)。

开发服务器默认监听 `127.0.0.1:5173`。在开发版的 **设置 → 常规** 中修改地址或端口后，停止并重新运行 `pnpm run dev`。Vite 会读取本机的 `config/app.config.yml` 中的 `frontend.host` 和 `frontend.devPort`，首次启动时使用 `config/app.config.default.yml`。安装版通过 `scopify://-/` 加载本地页面。

Main-process architecture, lifecycle, and contribution rules are documented in [`electron/main/README.md`](./electron/main/README.md).

Playback-related maintenance notes:

- [`docs/architecture.md`](./docs/architecture.md) — Master architecture specification and UML topologies
- [`docs/playback.md`](./docs/playback.md) — Queue / Resolver / Session / Adapter boundaries
- [`docs/mcp.md`](./docs/mcp.md) — local MCP configuration, tools, and security model
- [`docs/native.md`](./docs/native.md) — Windows native audio build and Host boundary
