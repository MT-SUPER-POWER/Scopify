# Scopify Electron Main

本目录是 Scopify 的桌面能力宿主。Renderer（`src/`）负责界面与播放业务编排，Main 进程负责只有桌面环境才能安全完成的能力：窗口、文件系统、本地进程、系统托盘、更新和原生集成。

## 进程关系

```text
Renderer (src/)
    │  调用 window.electronAPI（DesktopBridge）
    ▼
electron/preload/index.ts
    │  只暴露经过约束的 IPC
    ▼
ipc/
    │  验证发送者和参数，并调用对应模块
    ▼
window/ | service/ | store/ | utils/
    │
    ▼
Electron、操作系统、本地后端和原生程序
```

Renderer 不直接 import Main 源码，Main 也不反向 import `src/`。两端共享的类型、契约和通知模块统一位于 `shared/contract/`（`@shared/contract`）与 `shared/notifications/`（`@shared/notifications`）。

## 目录职责

```text
electron/
├─ main/
│  ├─ index.ts        极薄的 Electron 入口，只调用 initializeApplication
│  ├─ core/            应用生命周期与窗口能力的 composition root
│  ├─ ipc/             按业务能力拆分的 IPC adapter
│  ├─ window/          BrowserWindow、Tray 的创建和生命周期
│  ├─ service/         按功能分类的主进程服务与原生集成
│  ├─ store/           Main 进程配置的读取、规范化和持久化
│  ├─ utils/           无业务状态的底层工具与 Electron adapter
│  └─ constants.ts     资源句柄与进程级常量
└─ preload/
   └─ index.ts         DesktopBridge 的安全实现
```

### `core/`

`core/index.ts` 是进程级 composition root，只记录固定启动顺序。窗口策略由 `window/mainWindow.ts` 管理，Renderer 制品由 `service/renderer/index.ts` 管理，依赖主窗口的服务集中在 `core/serviceHost.ts` 组装。

```text
Chromium 参数与单实例锁
→ Electron ready
→ Renderer 制品验证与代理
→ 创建主窗口
→ 窗口相关能力与 IPC
→ 主窗口首帧可显示且壁纸初始化完成后，按当前模式显示窗口
→ 启动更新检查
→ before-quit 反向释放资源
```

业务实现不要写入 `core/`。它只负责创建模块、注入依赖、连接生命周期。

### `ipc/`

每个文件对应一种 Renderer 可见能力，例如 `cache.ts`、`configuration.ts` 和 `videoExport.ts`。IPC adapter 只做四件事：注册频道、验证消息发送者、验证跨进程输入，以及调用对应模块并返回结果。

涉及配置、文件和主窗口状态的处理器必须使用 `sender.ts` 验证主 Renderer。业务状态、重试策略和资源生命周期不应放在 IPC 文件中。

### `window/`

窗口模块拥有具体窗口的创建、显示、隐藏和销毁。窗口只承载 Renderer，不实现跨窗口业务。新增窗口时应明确：窗口是否允许重复创建、谁持有强引用、何时释放、哪些 Renderer 可以发送 IPC，以及外部导航和开发者工具策略。

### `service/`

主进程服务按功能归类，服务内部的状态、策略和 adapter 放在对应目录中：

- `audio/`：原生音频 Host、音频特征 Broker。
- `playback/`：播放 Broker 与可信 Gateway。
- `desktop/`：桌面图标、播放壁纸、共享 Rust 模块入口。
- `mcp/`：本机 HTTP、凭据、协议 Session 与播放工具。
- `backend/`、`renderer/`、`cache/`、`updates/`：本地后端、渲染宿主、缓存与更新。
- `externalLinks/`、`notifications/`、`discordPresence/`：外链、通知与 Discord 集成。
- `imageSampling/`：封面取色与采样。
- `nativeModules/`：原生音频、媒体控制与任务栏歌词等模块懒加载。

服务类型统一放在 `apps/desktop/types/`，其中 `types/service/` 与服务功能目录对应。服务可以公开自己的类型，但定义应从全局类型目录引用；不再创建 `capabilities/`、`services/` 或局部类型目录。

## 一次桌面能力调用

以读取缓存为例：

```text
WebRuntime.cache.get
→ DesktopBridge.getCache
→ preload ipcRenderer.invoke("cache:get-scoped")
→ ipc/cache.ts
→ service/cache/pageCache.ts
→ 文件系统
```

维护时从 IPC 频道开始，先找到 `ipc/` 下对应 adapter，再进入实际能力模块；不要在 `electron/preload/index.ts` 中加入业务分支。

## 音乐登录会话

Desktop 以 Chromium CookieJar 作为后端 Session 的最终来源。二维码登录响应的 `Set-Cookie` 会由浏览器上下文自动保存；Desktop 也可以通过 `set-music-cookie` 把聚合 Cookie 按路径、过期时间和安全属性导入 `session.defaultSession.cookies`。普通 API 不读取 Cookie，也不允许在 query/body 中手工附加凭据。

`get-music-cookie` 是旧版迁移兼容通道，不得在新代码中使用。

## TypeScript 与依赖规则

- Main 源码统一使用 TypeScript、ES module 和命名导出；避免 CommonJS 与默认导出。
- 源码 import 的 `.js` 后缀是 Node ESM 对编译产物的解析约定，源码仍然是 `.ts`。
- 跨进程输入一律视为 `unknown`，通过类型守卫或 schema 验证后使用。
- 只在 composition root 创建有状态模块，并在 `before-quit` 对称释放。
- `window/` 不依赖具体渲染层业务实现；跨进程类型只依赖 `@shared/contract`（`shared/contract/`）。
- 平台差异应收敛在 adapter 内，调用者不应散落 `process.platform` 分支。

## 新增桌面能力

1. 在 `shared/contract/`（`@shared/contract`）定义 Renderer 需要知道的 Interface、命令和事件；
2. 在 `service/` 按功能目录实现能力；
3. 在 `ipc/<capability>.ts` 添加薄 adapter 和输入验证；
4. 在 `ipc/index.ts` 组装注册；
5. 在 `electron/preload/index.ts` 实现桥接；
6. 在 `core/index.ts` 或 `core/serviceHost.ts` 注入依赖，并在 `core/shutdown.ts` 补齐退出清理；
7. 为模块 Interface、授权规则和关键生命周期添加测试。

原生音乐引擎作为 Desktop Main 的服务存在（`service/audio/native/`）；渲染层播放编排（`src/lib/playback-core/`）与发声硬件适配器解耦，不能让渲染层直接依赖原生 `.node` 模块。
