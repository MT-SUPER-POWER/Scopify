# 贡献指南

欢迎为 Scopify 贡献代码！本文介绍本地开发环境、常用命令与代码提交流程。

## 环境要求

| 工具 | 版本要求 | 说明 |
| --- | --- | --- |
| **Node.js** | `24.24.0` | CI 从 `.node-version` 读取，pnpm 按根 `devEngines.runtime` 安装项目运行时 |
| **pnpm** | `12.x`（见根 `package.json` `packageManager`） | Monorepo 包管理 |
| **Bun** | `>= 1.3.11` | 执行 TypeScript 工具脚本 |
| **Vitest** | 由 pnpm 安装 | 运行根脚本、桌面端、共享 UI 和文档站测试 |
| **Rust 工具链** | stable（[rustup](https://rustup.rs/)） | 编译 `native/` 下 Rust NAPI-RS 原生模块时必需 |

## 快速开始

```bash
# 1. 克隆并初始化后端子模块
git clone <仓库地址>
cd Scopify
git submodule update --init --recursive

# 2. 安装依赖
pnpm install

# 3. 启动桌面客户端开发（先确保 Electron 与本机 wallpaper-helper 就绪）
pnpm run dev

# 或者同时启动桌面端与网易云 / QQ 音乐双后端
pnpm run dev:full
```

仅需预览与编写组件文档时，可运行 `pnpm run dev:docs`。

## 常用脚本

```bash
# 构建与打包
pnpm run build:desktop       # 构建宿主、Renderer 与检验运行时目录
pnpm run package:win         # 编译 Windows 原生模块并打包安装包
pnpm run package:mac         # 编译 macOS 原生模块并打包 DMG / ZIP

# 质量检查与测试
pnpm run typecheck           # 全仓增量类型检查 (Turbo)
pnpm run lint                # 全仓架构、i18n 与 Oxlint 检查
pnpm run check:architecture  # 架构边界检查
pnpm run check:i18n          # 多语言完整性检查
pnpm run test                # 根脚本治理测试
pnpm --filter @scopify/desktop run test   # 桌面端主进程与渲染层单元测试
pnpm --filter @scopify/docs run test      # 文档站测试
pnpm run test:packages       # 共享包单元测试

# 项目 Skills 管理
pnpm run skills              # 链接、创建或管理 AI 工具对应的项目 Skills
```

## 代码规范与工作约定

开工前请根据任务阅读对应规范：

- **前端结构与组件规范**：[nextjs-project-structure](../skills/nextjs-project-structure/SKILL.md) 与 [ui-package-boundaries](../skills/ui-package-boundaries/SKILL.md)
- **后端服务规范**：[repo/backend/ncm-api/AGENTS.md](../repo/backend/ncm-api/AGENTS.md)
- **AI Agent 完整协作约定**：[AGENTS.md](../AGENTS.md)

## 提交与验证流程

- **Conventional Commits**：提交标题格式为 `type(scope): subject`，由 Husky `commit-msg` 钩子与 PR CI 通过 commitlint 校验。面向用户的 `feat` / `fix` / `perf` 建议用中文简明描述可见效果，详见 [版本与发布管理](./publishing.md)。
- **Git 钩子**：
  - `pre-commit`：对暂存文件运行轻量架构检查、Prettier 与所在工作区的 Oxlint。
  - `pre-push`：运行 `scripts/pre-push-typecheck.ts`，按推送范围对改动工作区及其下游执行增量类型检查。
- 严禁使用 `--no-verify` 跳过钩子；若钩子报错，请定位并修复实际问题后重新提交。
