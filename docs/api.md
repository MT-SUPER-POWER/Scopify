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

## Apifox 文档与 OpenAPI 规范

在线文档收录 Scopify 桌面客户端使用的接口。启动对应后端后，可以先在本地发送无需登录的请求，确认服务已就绪。

| Apifox 在线文档 | 本地健康检查 | OpenAPI 3.0.3 |
| --- | --- | --- |
| [网易云音乐 API](https://scopify-netease.apifox.cn/) | `GET http://127.0.0.1:3838/inner/version` | [netease.openapi.json](./openapi/netease.openapi.json) |
| [QQ 音乐 API](https://scopify-qq.apifox.cn/) | `GET http://127.0.0.1:3200/login/channels` | [qq-music.openapi.json](./openapi/qq-music.openapi.json) |
