# 原生模块

Scopify 将系统级能力与性能敏感逻辑下沉到 **Rust**，通过 [NAPI-RS](https://napi.rs/)（v3）编译为 Node 原生模块（`.node`），由 Electron 主进程按需加载。所有模块源码均位于 `repo/frontend/apps/desktop/native/`。

## 模块一览

| 模块 | 支持平台 | 职责 |
| --- | --- | --- |
| `audio-engine` | Windows | 基于 `rodio` 与 `reqwest` / `rustls` 的原生音频解码与播放 |
| `media-ctrl` | Windows / macOS | 跨平台系统媒体控制（Windows SMTC / macOS Now Playing）与 Discord Rich Presence |
| `taskbar-lyric` | Windows | 将桌面歌词窗口嵌入 Windows 任务栏，监听系统主题与任务栏变化 |
| `wallpaper-helper` | Windows / macOS | 动态壁纸底层窗口桥接与桌面图标交互支持 |

### 进程与加载边界

- **仅限 Main 进程加载**：Renderer 与 Preload 禁止直接访问 `.node`。`audio-engine`、`media-ctrl` 与 `taskbar-lyric` 由 `electron/main/service/nativeModules/loader.ts` 懒加载并校验；`wallpaper-helper` 由 `electron/main/service/desktop/nativeModule.ts` 加载。
- **环境变量覆盖**：调试自定义产物时，可通过 `SCOPIFY_AUDIO_ENGINE_PATH`、`SCOPIFY_MEDIA_CTRL_PATH`、`SCOPIFY_TASKBAR_LYRIC_PATH` 指定二进制路径。
- **开发与打包路径**：开发阶段从 `appPath/native/<module>/` 读取，打包后从 `resourcesPath/native/<module>/`（由 `electron-builder.config.ts` 的 `extraResources` 复制）读取；缺失可选模块时主进程优雅降级为不可用状态，不阻塞应用启动。

## 构建命令

构建原生模块需要本地安装 **Rust 工具链**（[rustup](https://rustup.rs/)）。

在 `repo/frontend/apps/desktop` 目录（或通过 `pnpm --filter @scopify/desktop run <script>`）执行：

```bash
# 编译当前平台全部启用的原生模块（release）
pnpm --filter @scopify/desktop run build:native

# 编译当前平台全部架构（例如 Win x64+arm64、macOS x64+arm64）
pnpm --filter @scopify/desktop run build:native:all

# 按需编译单个模块（后缀 :all 编译全架构）
pnpm --filter @scopify/desktop run audio:build
pnpm --filter @scopify/desktop run media:build
pnpm --filter @scopify/desktop run taskbar:build
pnpm --filter @scopify/desktop run wallpaper:build
```

- `pnpm run dev` 会自动触发 `wallpaper:build` 确保桌面壁纸宿主模块可用；其余原生模块在需要调试或执行 `package:win` / `package:mac` 时按依赖图自动构建。
- 单元测试可在对应 crate 目录下运行 `cargo test`。

## TypeScript 类型与路径别名

NAPI-RS 编译时会在各模块目录下生成 `index.d.ts`，主进程通过 `tsconfig.node.json` 中的路径别名直接导入类型：

```text
@scopify/audio-engine     → native/audio-engine
@scopify/media-ctrl       → native/media-ctrl
@scopify/wallpaper-helper → native/wallpaper-helper
```

> **请勿手改类型声明**：各原生模块下的 `index.d.ts` 由 NAPI-RS 工具链自动生成，任何字段变动应修改 Rust 源码后重新构建。
