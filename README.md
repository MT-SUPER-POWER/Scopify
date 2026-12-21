<div align="center">

<img src="repo/frontend/apps/desktop/src/public/brand-kits/ivory/icon-256.png" alt="Scopify Ivory S 标志" width="100" height="100" />

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/img/wordmark-light.png" />
    <img src="docs/img/wordmark.png" alt="Scopify" width="320" />
  </picture>
</h1>

<p>
  <a href="https://scopify-docs.vercel.app">开发文档</a> ·
  <a href="https://github.com/MT-SUPER-POWER/Scopify/releases">下载客户端</a> ·
  <a href="https://scopify-netease.apifox.cn/">网易云音乐 API</a> ·
  <a href="https://scopify-qq.apifox.cn/">QQ 音乐 API</a>
</p>

[![Stars](https://img.shields.io/github/stars/MT-SUPER-POWER/Scopify?style=flat)](https://github.com/MT-SUPER-POWER/Scopify/stargazers) [![Version](https://img.shields.io/github/v/release/MT-SUPER-POWER/Scopify)](https://github.com/MT-SUPER-POWER/Scopify/releases) [![License](https://img.shields.io/github/license/MT-SUPER-POWER/Scopify)](https://github.com/MT-SUPER-POWER/Scopify/blob/master/license) [![Ask DeepWiki](https://img.shields.io/badge/Ask-DeepWiki-blue)](https://deepwiki.com/MT-SUPER-POWER/Scopify) [![CI](https://github.com/MT-SUPER-POWER/Scopify/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/MT-SUPER-POWER/Scopify/actions/workflows/ci.yml) [![Latest completed release build](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fapi.github.com%2Frepos%2FMT-SUPER-POWER%2FScopify%2Factions%2Fworkflows%2Fpublish.yml%2Fruns%3Fstatus%3Dcompleted%26per_page%3D1&query=%24.workflow_runs%5B0%5D.conclusion&label=Build%20and%20Release&logo=github&cacheSeconds=300)](https://github.com/MT-SUPER-POWER/Scopify/actions/workflows/publish.yml)

</div>

## 简介

这是一个基于 Electron + React + TanStack Router 配合网易云与 QQ 音乐后端 API 的仿 Spotify UI 跨平台桌面音乐播放器客户端，是我初学 Electron 的第一个作品。

`技术栈`: [![React](https://img.shields.io/badge/React-61DAFB?logo=react&logoColor=black)](https://react.dev/) [![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/) [![shadcn/ui](https://img.shields.io/badge/shadcn%2Fui-000000?logo=shadcnui&logoColor=white)](https://ui.shadcn.com/) [![Electron](https://img.shields.io/badge/Electron-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/zh/docs/latest/) [![Turborepo](https://img.shields.io/badge/Turborepo-EF4444?logo=turborepo&logoColor=white)](https://turbo.build/)

`包管理工具`: [![pnpm 12.x](https://img.shields.io/badge/pnpm-12.x-F69220?logo=pnpm&logoColor=white)](./package.json) 用于包管理（版本见 `packageManager`），[![Bun >= 1.3.11](https://img.shields.io/badge/Bun-%3E%3D%201.3.11-000000?logo=bun&logoColor=white)](https://bun.sh/)用于运行脚本与测试。

目前为桌面客户端形态，由于设备有限，当前仅保证 `Windows` 和 `macOS` 系统的适配。

## 客户端下载与安装

从 [GitHub Releases](https://github.com/MT-SUPER-POWER/Scopify/releases) 下载适合自己系统的安装包。

### macOS 首次打开

1. 打开 DMG 或解压 ZIP，将 `Scopify.app` 拖到「应用程序」（Applications），从那里双击打开。如果能正常启动，就不需要后续步骤。
2. 如果 Apple 提示无法验证 Scopify，点「完成」（Done）。确认下载来源可信、安装包未被篡改后，前往 **系统设置 → 隐私与安全性 → 安全性**。
3. 在 **Scopify.app** 这一行点 **仍要打开（Open Anyway）**，在弹窗中再次确认，按提示验证身份。无需修改上方的「允许从以下来源下载的应用程序」。

![「安全性」中 Scopify.app 右侧的 Open Anyway 按钮](repo/frontend/apps/docs/public/macos-install/security.png)

没看到按钮？先尝试打开一次应用，再在一小时内查看该页面。[查看 macOS 安装图解](docs/guide.md#macos-安装与首次打开)

**如果提示「已损坏」「将损坏你的电脑」或检测到恶意软件，请停止安装，不要放行或执行下方命令。** 请从官方发布页重新下载。如果仍有警告，请[反馈问题](https://github.com/MT-SUPER-POWER/Scopify/issues)。

<details>
<summary>备选方法：用终端移除 Scopify 的下载隔离标记</summary>

仅在系统提示「无法验证」且你已核实安装包来源和完整性时使用。此命令会跳过该副本的下载隔离检查，不能修复损坏的应用。已通过系统设置打开的用户无需执行。

确认应用位于 `/Applications/Scopify.app`，在「终端」中运行以下命令。

```bash
sudo xattr -rd com.apple.quarantine /Applications/Scopify.app
```

按提示输入 Mac 登录密码（输入时不显示字符），按回车，然后从「应用程序」重新打开 Scopify。

</details>

## 技术栈总览

1. React + TanStack Router 构成桌面渲染层，文档站使用 Next.js
2. Electron: 桌面应用框架
3. Tailwind CSS: CSS 框架
4. shadcn/ui: UI 组件库
5. Docker: 部署部分
6. Axios + TanStack Query: 后端通讯统一管理部分
7. Zustand: 前端状态管理
8. Oxlint + Prettier + Husky: 代码格式化约束 + Git 提交规范
9. Framer-Motion: 动画框架
10. TanStack-Virtual: 虚拟列表
11. WebGL: 歌词舞台可视化
12. i18next +x18n: 多语言运行时与翻译管理（[国际化文档](./docs/i18n.md)）

### 代码结构

仓库使用 pnpm Workspaces 和 Turborepo 管理桌面应用、文档站与共享包。

```text
repo/
├── frontend/
│   ├── apps/
│   │   ├── desktop/             # electron/ 主进程与预加载，src/ 渲染层
│   │   └── docs/                # 文档站与交互预览
│   └── packages/                # 音乐领域模型、共享 UI 等
└── backend/
    ├── qq-music-api/            # QQ 音乐 API 后端
    └── ncm-api/                 # NetEase API 后端（submodule）
```

新建或修改代码前，请先阅读：

- **[CONTRIBUTING.md](./CONTRIBUTING.md)** — 贡献指南与文档索引
- **[项目结构与拆分原理](./skills/nextjs-project-structure/rules/architecture.md)**、**[组件规则](./skills/nextjs-project-structure/rules/components.md)**、**[数据请求与边界](./skills/nextjs-project-structure/rules/data-and-boundaries.md)** — 前端代码结构规范
- **[AGENTS.md](./AGENTS.md)** — AI Agent 的工作约定

### 重要的三方库

> 特别感谢以下项目的开源：

1. [Folia](https://github.com/chthollyphile/folia-major/tree/main)
2. [NeteaseCloudMusicApi (MFC-Creations)](https://github.com/MFC-Creations/NeteaseCloudMusicApi)
3. [SPlayer-Next](https://github.com/SPlayer-Dev/SPlayer-Next)
4. [Rhine](https://github.com/LBEILC/RhineLabUI)
5. [QQ Music API](https://github.com/yakult-green-tea/qq-music-api)
6. [Zilux2](https://github.com/KaFuuChino2006/Zilux2)
7. [Hyplayer](https://github.com/HyPlayer/HyPlayer)

### 参考文档

1. [Folia Doc](https://folia-site.cielaniska.top/guide/)
2. [Electron Doc](https://www.electronjs.org/zh/docs/latest/api/app)
3. [Netease Cloud Music API Doc](https://docs-neteasecloudmusicapi.focalors.ltd/#/)
4. [Electron Builder Help Doc - Not Official](https://github.com/QDMarkMan/CodeBlog/blob/master/Electron/electron-builder%E6%89%93%E5%8C%85%E8%AF%A6%E8%A7%A3.md)
5. [国际化开发](./docs/i18n.md)

## 部署方法

桌面客户端通过 Electron Vite 同时启动主进程、预加载和渲染层。可按需要单独启动网易云音乐或 QQ 音乐的本地后端。

### 后端的运行

首次克隆后先初始化子模块并安装依赖。自行部署后端时可参考[部署文档](https://scopify-docs.vercel.app/docs/deployment)。

```bash
git submodule update --init --recursive
pnpm install
pnpm run dev:backend:ncm  # 网易云音乐
pnpm run dev:backend:qq   # QQ 音乐
pnpm run dev:backend:all  # 同时启动两个后端
```

### 桌面客户端与文档站

```bash
pnpm run dev              # 桌面客户端
pnpm run dev:full         # 桌面客户端与两个后端
pnpm run dev:docs         # 独立启动文档站
```

## 功能

功能与界面会随版本持续更新。你可以通过下面的功能图谱快速了解产品能力，完整说明与最新界面截图请查看在线文档：

```mermaid
mindmap
  root((Scopify 功能图谱))
    界面与布局
      顶栏导航与常驻搜索
      可收起的音乐库侧栏
      正在播放与歌词队列面板
      常驻播放栏
    内容发现
      每日与个性化推荐
      歌单专辑与歌手
      私人 FM 与电台
      播客声音
      评论内容
      Lattice 歌单视图
    搜索与导航
      快捷搜索
      常驻搜索栏
      分类结果页
      歌词搜索与完整歌词预览
      LRC 与 YRC 导出
      乐谱搜索与谱页预览
      MV 卡片与悬停预览
      命令面板
    播放与队列
      播放控制
      播放模式
      待播队列
      正在播放面板
      输出设备
      音乐百科与乐谱
    MV 视频
      普通播放布局
      剧场模式
      网页全屏与系统全屏
      保留进度切换清晰度
      歌单与专辑 MV 预览
      相似 MV 与评论互动
    歌词与 Folia
      动态歌词舞台
      歌词来源与匹配
      时间轴校准
      舞台控制面板与分层退出
      样式与视觉主题
    音频体验
      音质选择
      十段均衡器
      ReplayGain
      声音效果
    账户与音乐库
      喜欢与收藏
      最近播放
      我的云盘
      自建歌单
      听歌足迹
      用户与网易乐签
    社交与通知
      动态与乐迷团
      乐迷团筛选与来源标识
      瀑布流与动态详情浮层
      音乐分享与评论互动
      私信
      通知中心
    个性化与效率
      命名主题与时段轮换
      缓存与登录设备
      语言与主题
      快捷键
      命令面板
      运行设置
    桌面端集成
      桌面歌词
      桌面壁纸与托盘
      灵动岛与 Windows 任务栏歌词
      macOS 菜单栏歌词与播放控制
      MCP 播放控制
      Discord 状态
      客户端更新
      本地后端与诊断
```

- **[产品能力](https://scopify-docs.vercel.app/docs/features)**：按使用场景整理的完整功能说明与最新界面截图
- **[快捷键](https://scopify-docs.vercel.app/docs/shortcuts)**：全部快捷键与命令
- **[版本日志](docs/CHANGELOG.md)**：每个版本新增、改进与修复的内容

本地预览文档站：`pnpm run dev:docs`。

## 版本号规则

> 版本号的发布规则 `x.y.z`；Beta 使用 `x.y.z-beta.N`，发布入口与操作见 [Desktop 发布管理](docs/publishing.md)。

- `x`: 重大更新，可能包含不兼容的 API 修改
- `y`: 次要更新，添加了新功能，但保持向后兼容
- `z`: 修复 bug 和小的改进，不添加新功能

## 开源许可

本项目基于 [GNU Affero General Public License v3.0 (AGPL-3.0)](https://www.gnu.org/licenses/agpl-3.0.html) 许可开源。

- **修改与分发：** 任何修改或分发都必须同样基于 **AGPL-3.0**，并提供完整源代码。
- **派生作品：** 必须同样采用 **AGPL-3.0**，并在适当位置保留本项目的许可与版权信息。
- **署名：** 必须保留原作者及版权信息。可为二次开发添加你自己的署名，但不得移除或篡改原始信息。
- **商业用途：** 如用于售卖或其他盈利用途，必须提供源代码及原项目链接。由于本项目涉及第三方服务，商业使用可能存在法律风险。
- **免责：** 本软件按「现状」提供，不附带任何形式的担保，详见 AGPL-3.0。
