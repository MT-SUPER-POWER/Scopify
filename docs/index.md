# Scopify 文档

Scopify 是基于 **Electron 45 + electron-vite + React 19 + TanStack Router + Rust NAPI-RS** 构建的跨平台桌面音乐播放器，支持网易云音乐与 QQ 音乐双平台后端（Windows / macOS）。

## 文档导航

| 文档 | 内容 |
| --- | --- |
| [使用指南](./guide.md) | 音源切换、音频体验、歌词与陪伴窗口、系统集成与 macOS 首次启动说明 |
| [系统架构与构建](./architecture.md) | Monorepo 结构、Electron 进程模型、跨窗口同步、快捷键套链与 Turbo 流水线 |
| [缓存与媒体存储架构](./cache.md) | 桌面端 SQLite + 文件分桶缓存架构、用户数据隔离、scopify-cache:// 协议与双源动态封面设计 |
| [原生模块](./native.md) | `native/` 下 4 个 Rust NAPI-RS 模块的职责、构建命令与加载约定 |
| [原生音频引擎解耦设计](./audio-engine.md) | 音频播放下沉 Rust 原生引擎的架构边界、三类能力划分与分阶段落地路线 |
| [原生 AutoMix 架构与分阶段设计](./automix.md) | HyPlayer 风格曲间自动混音架构、全曲持久分析、13 维 MixScore 评分、实时过渡 DSP 扩展与可选轻量 ONNX 增强路线 |
| [MCP 接口](./mcp.md) | 本地 Streamable HTTP MCP 服务端配置、工具清单、权限与调试方式 |
| [后端服务与 OpenAPI](./api.md) | `ncm-api` / `qq-music-api` 本地启动与 Apifox OpenAPI 3.0.3 规范 |
| [国际化开发](./i18n.md) | `i18next` 多语言资源结构、类型自动生成与 `x18n` 检查命令 |
| [版本与发布管理](./publishing.md) | `pnpm bump`、`git-cliff` 自动日志、正式版 / Beta 发布通道与自动更新 |
| [贡献指南](./contributing.md) | 开发环境、常用脚本、代码约定与提交流程 |

## 其他资源

- [更新日志](./CHANGELOG.md) — 由 `git-cliff` 根据提交历史自动生成的版本日志（v2.0.3 及更早归档见 [archive/](./archive/)）
- [OpenAPI 规范](./openapi/) — 网易云音乐（[netease.openapi.json](./openapi/netease.openapi.json)）与 QQ 音乐（[qq-music.openapi.json](./openapi/qq-music.openapi.json)）接口描述
- [AI Agent 约定](../AGENTS.md) 与 [前端代码结构规范](../skills/nextjs-project-structure/SKILL.md)
