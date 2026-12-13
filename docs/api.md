# 后端服务与 OpenAPI

Scopify 前端与音乐后端服务解耦部署。仓库通过 Git submodule 引入网易云音乐与 QQ 音乐两套 Node.js / TypeScript 后端服务。

## 后端子模块

| 音乐平台 | 仓库目录 | 上游项目 / 包名 | 默认开发端口 |
| --- | --- | --- | --- |
| 网易云音乐 | `repo/backend/ncm-api/` | `@mf-creations/neteasecloudmusicapi` | `3838` |
| QQ 音乐 | `repo/backend/qq-music-api/` | `@yakult-green-tea/qq-music-api` | `3200` |

## 初始化与本地启动

首次克隆仓库后，先拉取子模块并安装依赖：

```bash
git submodule update --init --recursive
pnpm install
```

开发期间可在仓库根目录按需启动对应后端：

```bash
pnpm run dev:backend:ncm   # 仅启动网易云后端（PORT=3838）
pnpm run dev:backend:qq    # 仅启动 QQ 音乐后端（PORT=3200）
pnpm run dev:backend:all   # 同时启动网易云与 QQ 音乐后端
pnpm run dev:full          # 同时启动桌面客户端 + 双平台后端
```

生产打包（`prepare:app`）时，会将后端运行时入口整合进桌面端应用目录，供桌面端的本地后端托管服务按需拉起。

## OpenAPI 规范

`docs/openapi/` 下维护了两套后端接口的 **OpenAPI 3.0.3** 描述文件，便于直接导入 **Apifox** 等 API 管理工具进行联调、Mock 或文档同步：

- [netease.openapi.json](./openapi/netease.openapi.json) — 网易云音乐接口规范
- [qq-music.openapi.json](./openapi/qq-music.openapi.json) — QQ 音乐接口规范
