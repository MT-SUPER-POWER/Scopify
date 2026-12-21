# 原生音频引擎解耦设计

本文档定义 Scopify 桌面端将音频播放能力从渲染层（HTML `<audio>` + Web Audio）全面下沉至主进程 Rust `audio-engine` 的目标架构、职责边界、关键技术设计与分阶段实施路线。

---

## 1. 概述与目标

### 1.1 现状问题

Scopify 桌面端当前的播放与分析链路高度耦合在渲染层：

- **播放与时钟依赖 DOM / Web Audio**：`src/lib/player/adapters/htmlAudioEngineAdapter.ts`、`src/hooks/player/useAudioVisualizer.ts` 与 `src/hooks/player/useAutomixDecks.ts` 使用双 `<audio>` 元素配合 Web Audio 节点图完成播放、均衡器、后处理音效与频谱读取。
- **渲染层 CPU 占用偏高**：实时频谱依赖 `AnalyserNode` + `requestAnimationFrame`，过渡期间还需 25 ms 定时器持续采样与时钟拟合（`deckClock.ts`），导致前台与后台播放时的时钟与调度开销偏高。
- **过渡抖动与底层能力受限**：`<audio>.play()` 存在不可控起播延迟，难以实现样本级无缝切换；浏览器音频层也缺少跨平台独占输出、硬件格式协商与原生设备热插拔监听能力。
- **现有原生模块尚未达到主力标准**：`repo/frontend/apps/desktop/native/audio-engine` 目前仅是 Windows-only 的 V1 实验实现，使用 `reqwest::blocking` 将整曲下载进内存后交由 `rodio::Sink` 播放，尚不支持 HTTP Range 流式边下边播、macOS / Linux 跨平台输出与单流混音过渡。

### 1.2 演进目标

参考同为 **AGPL-3.0** 协议的 `SPlayer-Next/native/audio-engine` 成熟架构（迁移复用代码时须按协议保留原作者版权声明与许可证信息），将 `repo/frontend/apps/desktop/native/audio-engine` 升级为 Scopify 桌面端的**唯一音频播放引擎**：

1. 将网络流式解码、硬件音频输出、主播放时钟、基础 DSP 与实时 FFT 频谱全部收拢到主进程 Rust 原生层。
2. 渲染层彻底退出音频解码与时钟调度，仅保留纯 UI 展示与播放控制指令下发。
3. 在同一条原生音频输出回调中预留无锁双槽位过渡执行底座，为后续独立的切歌 AutoMix 服务提供样本级混音能力。

---

## 2. 概念边界划分

为避免后续迭代中职责混淆，明确区分以下三类独立能力：

| 能力模块 | 职责范围 | 触发时机 | 与其他模块的关系 |
| --- | --- | --- | --- |
| **Audio Engine（核心音频引擎）** | 本地与网络流式解码、跨平台硬件输出与设备切换、精确主播放时钟、基础 DSP（10 段 EQ、前级增益、响度均衡、限幅、变速变调）、按需 FFT 频谱推送、单流无锁过渡执行底座 | 播放全生命周期常驻 | 唯一底层音频基础设施，Phase 1 独立交付 |
| **AutoMix（自动混音）** | **仅负责切歌时的自动混音衔接**：上一曲曲尾到下一曲曲头的离线分析、节拍/结构/人声规划、过渡期间的对拍/换手/平滑切歌 | 仅在接近曲尾发生切歌过渡时生效 | 独立服务，消费 Audio Engine 提供的单流过渡能力，Phase 2 接入 |
| **Audio Post Effects & Stem Mixer（音频特效与调音台）** | **非 AutoMix**：用户在正常听歌期间手动开启的声音特效、变音与分轨控制（如原 `src/lib/player/audioPostEffectsGraph.ts` 中的 Drive、Bitcrush、Wow 抖动、黑胶底噪、Convolver 空间感、声场宽窄，以及 4 轨分轨调音台） | 由用户手动开关，作用于常规播放过程 | 与 AutoMix 完全无关，按独立产品优先级在 Phase 3 评估迁入 |

---

## 3. 目标架构与进程边界

```mermaid
flowchart TD
    subgraph Renderer["Electron Renderer（纯视图与控制层）"]
        UI["UI / 歌词 / 壁纸 / 设置"]
        Adapter["nativeAudioEngineAdapter (AudioEngineAdapter / PlaybackMediaPort)"]
        UI <-->|"控制指令 / 视图状态"| Adapter
    end

    subgraph Main["Electron Main（权威宿主与桥接层）"]
        Host["createNativeAudioHost (electron/main/service/audio/native/index.ts)"]
        Broker["featureBroker (按需 FFT 分发)"]
        Host -->|"引擎生命周期 / 加载代次 / 代理与缓存同步 / 安全脱敏"| Broker
    end

    subgraph Native["Rust 原生层（native/audio-engine）"]
        Decode["解码与网络流 (ffmpeg_audio: HTTP Range / rustls / 代理 / 可取消流)"]
        DSP["基础 DSP (10 段 EQ / 前级增益 / 响度均衡 / 限幅 / signalsmith-stretch)"]
        FFT["频谱分析 (128 频段双声道按需 FFT)"]
        Transition["单流过渡底座 (TransitionSource 无锁双槽位混音)"]
        Output["跨平台输出 (cpal / WASAPI 独占 / PipeWire / CoreAudio / 设备热插拔)"]

        Decode --> DSP --> Transition --> Output
        DSP --> FFT
    end

    Adapter -->|"Preload / IPC 控制指令 (shared/contract/)"| Host
    Host -->|"播放快照 / 节流进度"| Adapter
    Broker -->|"按需 FFT 事件（主窗口 / 陪伴窗口 / 动态壁纸）"| UI
    Host <-->|"NAPI-RS (.node) 调用与事件回调"| Native
```

### 3.1 Rust 原生层

位于 `repo/frontend/apps/desktop/native/audio-engine`，通过 NAPI-RS 暴露给主进程：

- **解码与网络流**：采用 `ffmpeg_audio`（内置 `http` 与 `rustls`），以 `Read + Seek` 按需 HTTP Range 边下边播，支持 MP3、FLAC、WAV、AAC、OGG、APE 及 CUE 分轨；内置 HTTP / SOCKS5 代理同步、`HttpCancelHandle` 即时中断在途请求，以及 401/403 失败隔离防止无效重复探测。
- **跨平台输出**：共享模式基于 `cpal`（macOS CoreAudio、Linux PipeWire / PulseAudio、Windows 共享输出）；Windows 独占模式直接使用原生 WASAPI，在设备被占用或格式不支持时自动回退共享模式并上报 `outputFallback` 事件；配套三端原生设备变化监听。
- **基础 DSP 与频谱**：在后台解码/DSP 线程完成 10 段均衡器、前级增益、实时响度均衡、输出软限幅以及基于纯 Rust `signalsmith-stretch` 的变速/变调；实时 FFT 频谱默认关闭，按需向主进程推送 128 频段双声道数据。
- **单流过渡底座**：在同一个设备输出回调内维护无锁双槽位 `TransitionSource`，支持 `Gapless`、`Crossfade` 与后续 `AutoMix` 计划的样本级无缝交接，从根本上消除双 `<audio>` 元素的起播抖动与时钟漂移。

### 3.2 Electron 主进程宿主

- **`electron/main/service/audio/native/index.ts`**：升级现有 `createNativeAudioHost`，对接新版 `audio-engine` NAPI 接口，统一管理播放器实例生命周期、加载/定位代次校验、代理配置同步、封面缓存目录同步、输出模式切换及 `reinitOutput` 异常恢复。
- **`electron/main/service/audio/featureBroker/`**：直接订阅原生引擎的 `fftData` 事件并分发给主窗口、陪伴窗口与动态壁纸；仅当存在活跃频谱消费方时开启原生 `setFftEnabled(true)`，无订阅者时自动关闭，替代渲染层 `AnalyserNode` + `requestAnimationFrame` 采样循环。

### 3.3 跨进程契约

在 `repo/frontend/apps/desktop/shared/contract/` 中定义类型安全的主/渲染通信契约：

- **控制指令**：`load`、`play`、`pause`、`stop`、`seek`、`setVolume`、`setSpeed`、`setPitch`、`setPitchSync`、`setEqualizerEnabled`、`setEqualizerBands`、`setPreampGain`、`setNormalizationEnabled`、`setFadeDuration`、`setFftEnabled`、`getOutputDevices`、`setOutputDevice`、`setExclusiveMode`、`reinitOutput`、`prepareNext`、`cancelPrepared`、`transitionToPrepared`。
- **事件推送**：`stateChanged`、`position`、`ended`、`sourceError`、`outputStalled`、`outputFailed`、`outputFallback`、`transitionChanged`、`fftData`、`deviceChange`。
- **安全不变量**：维持现有播放核心原则，签名播放 URL、本地文件绝对路径及账户凭据仅停留在主进程与原生引擎内部，不进入渲染层公共播放快照或诊断日志。

### 3.4 渲染层适配

- 基于现有 `AudioEngineAdapter` 与 `PlaybackMediaPort`（`repo/frontend/apps/desktop/src/types/playback/mediaPort.ts`）新增 `nativeAudioEngineAdapter`。
- 灰度验证期间保留 `htmlAudioEngineAdapter.ts` 以支持按配置切换回退；验收完成后将原生引擎设为桌面端唯一默认引擎，逐步解耦并清理渲染层双 `<audio>` 播放元素、Web Audio 播放图与定时器时钟轮询。

---

## 4. 关键技术设计要点

### 4.1 主时钟与低 CPU 设计

- **原生单源时钟**：播放进度由音频输出回调按实际消费的源采样数精确累计，并通过后台定时线程低频节流向渲染层推送 `position` 事件。
- **渲染层轻量展示**：渲染层不再运行 `deckClock.ts` 回归拟合或高频 `timeupdate` 驱动的音频逻辑，仅在当前展示快照之上做轻量插值渲染进度条与歌词。
- **按需频谱计算**：无频谱/可视化订阅者时关闭 `setFftEnabled(false)`，避免后台播放或最小化时产生多余 FFT 计算与 IPC 通信。

### 4.2 网络流播放与本地缓存协同

- **日常在线播放**：直接通过 HTTP(S) Range 流式读取与解码，无需整曲下载即可起播与 Seek，支持代理切换与切歌时即时取消旧请求。
- **预载无缝切换与分析**：`prepareNext` 与后续 AutoMix 离线分析均面向本地文件或已完成下载的缓存文件路径，需与 Scopify 现有媒体缓存层（`electron/main/service/cache/`）协同完成下一曲提前落盘。
- **防盗链请求头兼容**：对于依赖自定义 `Referer`、`User-Agent` 或 `Cookie` 的在线音源，在 `ffmpeg_audio` 打开 HTTP 流时补充请求头透传能力，确保网易云与 QQ 音乐全音质链路稳定播放。

### 4.3 代次防竞态与异常恢复

- **统一加载代次**：每次 `load`、`seek` 或 `stop` 均推进单调递增的代次标识（`load_token` / `generation`），原子取消在途网络流并丢弃旧代次工作线程回传的状态或事件，杜绝切歌竞态与旧曲复活。
- **设备热插拔与休眠恢复**：系统休眠唤醒、设备拔出或输出流异常时，通过 `reinitOutput` 重建输出流并保留当前曲目与播放位置，进入恢复暂停态而不误触发在线音源重拉或 `sourceError`。
- **独占模式自动降级**：Windows 下开启 WASAPI 独占模式但设备被占用或格式不兼容时，自动回退共享模式并抛出 `outputFallback` 事件提示上层，不中断播放。

---

## 5. 分阶段实施路线

### Phase 1 — 音频引擎解耦与独立交付（已完成）

已完成跨平台 Rust 原生音频引擎升级、主进程宿主与按需 FFT 直推接线，并将桌面端全面切换为唯一原生引擎（移除渲染层 HTML `<audio>` / Web Audio 播放链路及旧版 Automix / StemMixer 实现）。保留原有实施步骤记录如下：

1. **P1.1 原生引擎升级**
   - 将 `repo/frontend/apps/desktop/native/audio-engine` 升级为跨平台 FFmpeg + CPAL / WASAPI / PipeWire 引擎（保留 AGPL-3.0 与原作者版权声明）。
   - 打通 macOS 与 Windows 构建脚本（`pnpm --filter @scopify/desktop run audio:build`）及 Rust 单元测试。
2. **P1.2 主进程宿主与 IPC 接线**
   - 升级 `electron/main/service/audio/native/index.ts`、`shared/contract/` 及 Preload 暴露接口。
   - 改造 `electron/main/service/audio/featureBroker/` 接入原生按需 FFT 事件分发。
3. **P1.3 渲染层双轨并行验证**
   - 新增 `nativeAudioEngineAdapter`，在灰度期内与 `htmlAudioEngineAdapter` 并存并支持配置切换。
   - 完成网易云 / QQ 音乐在线流、本地文件、Seek、代理、EQ、响度均衡、设备热插拔、休眠唤醒、FFT 频谱驱动歌词/壁纸以及前后台 CPU 占用对比验证。
4. **P1.4 切换唯一默认引擎**
   - 验收达标后将原生引擎设为桌面端唯一默认播放源，解耦并清理渲染层 `<audio>` 播放控制与旧 Web Audio 时钟轮询。

### Phase 2 — 接入新一代 AutoMix（纯切歌混音服务）

- 在 Phase 1 已稳定的单输出流 `TransitionSource` 与 `signalsmith-stretch` 底座上，接入 HyPlayer 风格「纯 DSP 全曲持久分析 + 13 维 `MixScore` 规划 + `Biquad`/FDN/`MixGlide` 实时过渡 DSP + 可选轻量 ONNX 增强」切歌自动混音服务（不做实时四轨分轨分离）。
- 完整架构设计、底座接口盘点、跨进程契约与 P2.1–P2.5 分阶段实施计划见 [原生 AutoMix 架构与分阶段设计](./automix.md)。

### Phase 3 — 独立音频特效与调音台迁入（非 AutoMix）

- 单独评估原 `src/lib/player/audioPostEffectsGraph.ts` 中的特色音效（Drive、Bitcrush、Wow 抖动、黑胶底噪、Convolver 空间感、声场调节）及 4 轨分轨调音台的产品优先级。
- 需要保留的能力作为独立 Rust DSP 节点迁入 `native/audio-engine/src/dsp/`，与 AutoMix 保持严格解耦。

---

## 6. 验收标准与风险控制

### 6.1 Phase 1 验收清单

- macOS 与 Windows 双端原生模块编译及单元测试通过，打包产物可正常加载。
- 网易云与 QQ 音乐在线流播放、拖动进度、快速切歌、暂停/恢复渐变均稳定无卡死，旧请求可被即时取消。
- 主窗口隐藏或后台播放时，渲染进程 CPU 占用较原 `<audio>` + Web Audio 方案明显下降。
- 切换音频输出设备、拔插耳机及系统休眠唤醒后可自动恢复播放位置，不触发无效 URL 重拉。
- Windows WASAPI 独占模式在冲突场景下可平滑回退共享模式并正确上报事件。
- 开启歌词页或动态壁纸时，原生 FFT 频谱数据驱动正常；无订阅者时 FFT 自动关闭。
- 灰度期内可随时回退至 `htmlAudioEngineAdapter`。

### 6.2 主要风险与应对

| 风险 | 影响 | 应对措施 |
| --- | --- | --- |
| FFmpeg 跨平台链接与 CI 打包复杂度 | 本地开发或三端安装包构建失败 | 复用成熟的 `ffmpeg_audio` 构建与依赖配置，先在 macOS / Windows 本机验证后再接入打包 CI |
| 部分音乐 CDN 校验防盗链请求头 | 在线流返回 403 或无法起播 | 在 `ffmpeg_audio` HTTP 打开路径支持自定义 Header（`Referer` / `User-Agent` / `Cookie`）透传 |
| 开源许可证合规 | AGPL-3.0 义务缺失 | Scopify 原生模块与项目保持 AGPL-3.0 协议，完整保留上游版权与出处说明 |
| 迁入期播放链路回归 | 影响正常听歌体验 | Phase 1 采用 `nativeAudioEngineAdapter` 与 `htmlAudioEngineAdapter` 双轨并行灰度，验收通过后再切默认并删旧代码 |
