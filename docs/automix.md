# 原生 AutoMix 架构与分阶段设计

本文档定义 Scopify 桌面端第二阶段（Phase 2）原生 Rust **AutoMix（曲间自动混音）** 服务的完整架构、底座接口盘点、双层规划策略、跨进程契约以及 P2.1–P2.5 分阶段实施计划。底层音频播放引擎的解耦与职责边界见 [原生音频引擎解耦设计](./audio-engine.md)，本地文件分桶与租约淘汰机制见 [缓存与媒体存储架构](./cache.md)。

---

## 1. 概述、概念边界与能力分级

### 1.1 目标与背景

在 Phase 1 完成后，Scopify 桌面端已将解码、硬件输出、主播放时钟、基础 DSP 与按需 FFT 全面收拢至主进程 Rust `native/audio-engine`，并移除了渲染层双 `<audio>` 元素、Web Audio 播放图与旧版 Folia Automix 实现。原生引擎内部已编译并通过单元测试的单流无锁双槽位 `TransitionSource` 为样本级曲间混音提供了完整底座。

Phase 2 的目标是在该底座上构建一套**低 CPU、零起播抖动、内存可控、无模型亦可用**的新一代 AutoMix 服务：

1. 通过单条硬件输出回调完成样本级曲间交接，彻底杜绝双播放器时钟漂移与起播延迟。
2. 将高内存占用的 ONNX 推理隔离到短生命周期独立子进程，任务完成即退出并全量归还内存。
3. 提供「零模型纯 DSP 兜底 + AI 节拍与局部窗分轨完整模式」双层能力，确保未下载模型时同样开箱可用。

### 1.2 三类能力边界

| 能力模块 | 职责范围 | 触发时机 | 当前状态 / 归属 |
| --- | --- | --- | --- |
| **Audio Engine（核心音频引擎）** | 本地与网络流式解码、跨平台硬件输出与设备切换、精确主播放时钟、基础 DSP（10 段 EQ、前级增益、响度均衡、限幅、变速变调）、按需 128 频段 FFT、单流无锁 `TransitionSource` 底座 | 播放全生命周期常驻 | Phase 1 已完成，见 [audio-engine.md](./audio-engine.md) |
| **AutoMix（自动混音）** | **仅负责曲间自动混音衔接**：上一曲曲尾到下一曲曲头的本地预缓存、特征与结构分析、节拍/调性/人声规划、样本级对拍换手与逻辑切歌接管 | 仅在接近曲尾发生切歌过渡时生效 | 本文档定义（Phase 2） |
| **Audio Post Effects & Stem Mixer（音频特效与调音台）** | **非 AutoMix**：用户在常规听歌期间手动开启的声音特效、变音（Drive、Bitcrush、Wow 抖动、黑胶底噪、Convolver 空间感、声场宽窄）与 4 轨分轨推子 | 由用户手动开关，作用于常规播放过程 | 与 AutoMix 严格解耦，Phase 3 独立评估 |

### 1.3 过渡模式与双层能力分级

面向用户提供 4 种互斥的曲间过渡模式：

| 模式值 | 行为说明 | 依赖前置 |
| --- | --- | --- |
| `off` | 常规曲终切歌，不做预载与音频叠加 | 无 |
| `gapless` | 在源音频终点零间隙直接接续下一曲（配合 `analyzeTail` 可跳过确认的连续近静音拖尾） | 下一曲本地预缓存 + `prepareNext` |
| `crossfade` | 基于 50 ms 能量窗寻找低能量交接点，自动跳过下一曲最长 8 s 前导静音，等功率交叉淡化并附带柔性峰值保护 | 当前曲与下一曲本地缓存 + `prepareNext` |
| `automix` | 智能曲间混音，优先使用 **AI 节拍 + 局部窗分轨完整模式**；模型未就绪或不支持时自动回落至 **零模型纯 DSP 兜底**（也可按设置降级为 `crossfade` / `gapless`） | 同上；完整模式另需按需下载 `beat-this`、`htdemucs` 与 `automix-worker` 运行时 |

双层 AutoMix 能力对比如下：

- **零模型纯 DSP 兜底（开箱即用）**：借鉴 `HyPlayer` 思路，不依赖任何 ONNX 模型下载，直接消费 `native/audio-engine` 提供的 `analyzeAutoMix` 基础特征（100 ms RMS 电平、12 维音级色度、梅尔能量起振、首尾有效发声位置）与 `analyzeTail`，执行多候选窗口打分与平滑过渡，确保首次开启即可感知衔接提升。
- **AI 节拍 + 局部窗分轨完整模式（高阶体验）**：借鉴 `SPlayer-Next` 架构，通过独立 Rust 子进程 `native/automix-worker` 仅针对曲尾与曲头约 20–30 s 的有限窗口运行 **Beat This!**（节拍与重拍识别）与 **HT Demucs**（四轨局部窗分离），实现鼓、贝斯、人声、伴奏错开交接的对拍乐句融合。

---

## 2. 总体架构与切歌前瞻时序

### 2.1 四层协作架构

```mermaid
flowchart TD
    subgraph Renderer["Electron Renderer（视图与轻量控制层）"]
        UI["设置页 / Folia 舞台 / 过渡状态提示"]
        Hook["useAutoMixTransition（规划新增）"]
        Adapter["nativeAudioEngineAdapter（新增 adoptTransitionSource）"]
        Store["usePlayerStore / usePlaybackMediaSource"]
        UI <--> Hook
        Hook <--> Store
        Store <--> Adapter
    end

    subgraph Main["Electron Main（权威宿主与编排层）"]
        Cache["CacheHost · songs 文件桶（pin 租约与原子落盘）"]
        AutoMixSvc["AutoMixService（规划新增：预缓存调度 / 规划 / 取消）"]
        AiModels["AiModelsService（升级为 ONNX 模型与运行时管理）"]
        NativeHost["NativeAudioHost（electron/main/service/audio/native/index.ts）"]
        AutoMixSvc --> Cache
        AutoMixSvc --> AiModels
        AutoMixSvc --> NativeHost
    end

    subgraph Engine["Rust 原生播放引擎（native/audio-engine）"]
        Analysis["分析接口（analyzeTail / analyzeAutoMix / exportAutoMixWindow）"]
        Stems["局部声部窗口（installAutoMixStems）"]
        Stretch["变速变调（AutoMixStretch / signalsmith-stretch）"]
        Transition["单流过渡底座（TransitionSource 无锁双槽位 + KickSplit）"]
        Output["单一硬件输出流（cpal / WASAPI / PipeWire）"]
        Analysis --> Stems
        Stretch --> Transition
        Stems --> Transition
        Transition --> Output
    end

    subgraph Worker["独立 Rust 推理子进程（native/automix-worker，规划新增）"]
        ORT["ONNX Runtime（load-dynamic / 低优先级 / 完即退出）"]
        BeatModel["Beat This!（节拍与重拍推理）"]
        DemucsModel["HT Demucs（局部窗四轨分离）"]
        ORT --> BeatModel
        ORT --> DemucsModel
    end

    Adapter <-->|"Preload / IPC（shared/contract/）"| NativeHost
    Hook <-->|"Preload / IPC（automix:*）"| AutoMixSvc
    NativeHost <-->|"NAPI-RS（.node）与 transitionChanged 事件"| Transition
    AutoMixSvc <-->|"NAPI-RS 特征与窗口导出"| Analysis
    AutoMixSvc <-->|"JSON stdin/stdout + 临时二进制窗口文件"| Worker
```

### 2.2 单次切歌前瞻与无缝接管时序

```mermaid
sequenceDiagram
    participant R as Renderer（usePlayerStore / Adapter）
    participant M as Main（AutoMixService / CacheHost）
    participant W as automix-worker（独立子进程）
    participant E as Rust audio-engine（TransitionSource）

    Note over R,E: 当前曲距有效终点 30–40 秒触发前瞻
    R->>M: 通知当前曲与下一曲队列身份（含有效起止与模式）
    M->>M: 解析下一曲播放地址并写入 CacheHost songs 桶（.part 原子写 + pin 租约）
    opt 当前曲仍为远端 HTTP 流且需分析曲尾
        M->>M: 后台同步落盘当前曲至 songs 桶（+ pin 租约）
    end
    M->>E: analyzeTail / analyzeAutoMix（仅限本地或完整缓存路径）
    alt AI 模型与运行时就绪
        M->>W: 拉起低优先级子进程执行 Beat This!（曲尾与曲头窗口）
        W-->>M: 返回节拍/重拍预测并退出释放内存
        M->>M: planner 生成候选 + arrangement 计算 8 段声部包络 + vocals 复核
        M->>E: exportAutoMixWindow（导出 44.1 kHz 双声道临时 PCM）
        M->>W: 按需拉起执行 HT Demucs 局部窗四轨分离
        W-->>M: 写出有限声部窗口并退出释放内存
        M->>E: installAutoMixStems + prepareNext（携带 stems 与起始位置）
    else 模型未就绪或降级纯 DSP
        M->>M: dspFallback 基于 RMS / Chroma / 起振生成过渡计划
        M->>E: prepareNext（预解码下一曲至备用槽位）
    end
    M->>E: transitionToPrepared（提交计划与偏好参数）
    Note over E: 单一输出回调在精确样本点执行混音并完成双槽位换手
    E-->>M: transitionChanged（active=true，mode，reason，fadeSeconds）
    M-->>R: 转发 transition-changed 事件
    R->>R: adoptTransitionSource（同步曲目/歌词/Scrobble，禁止二次 load）
    E-->>M: transitionChanged（active=false，交接完成）
    M->>M: 释放旧曲 pin 租约与临时窗口文件
```

---

## 3. 底座能力盘点与约束

以下 NAPI 接口已在 `repo/frontend/apps/desktop/native/audio-engine/index.d.ts` 中编译并随 Phase 1 完成 Rust 单元测试（129 项通过），Phase 2 直接复用，无需重写底层混音回调：

### 3.1 已有 NAPI 接口清单

| 接口 / 事件 | 关键参数与返回值 | 职责说明 |
| --- | --- | --- |
| `AudioPlayer.prepareNext(id, source, startPosition?, stems?)` | 返回 `Promise<boolean>` | 在独立备用槽位提前打开本地文件并解码，不干扰当前播放，也不占用第二条输出流 |
| `AudioPlayer.cancelPrepared(id)` | 无返回值 | 按预载代次 `id` 精确取消，防止迟到的取消操作误清新的下一曲 |
| `AudioPlayer.transitionToPrepared(id, source, remainingSeconds, preference, nextEndSeconds?, currentEndSeconds?, automix?, gapless?)` | 返回 `Promise<JsMusicMetadata \| null>` | 在当前输出流提交 `gapless`、`crossfade` 或 `automix` 交接计划；槽位失效时返回 `null` |
| `AudioPlayer.analyzeTail(startSeconds, endSeconds)` | 返回 `Promise<number \| null>` | 后台检测当前本地音源的连续近静音拖尾，不改动实际时长或播放位置 |
| `analyzeAutoMix(source, startSeconds, endSeconds?, tail)` | 返回 `Promise<JsAutoMixFeatures>` | 在后台线程提取有限窗口的 `mel` 频谱、100 ms RMS `levels`、100 ms 12 维 `chroma` 以及 `firstAudibleSeconds` / `lastAudibleSeconds` |
| `exportAutoMixWindow(source, startSeconds, endSeconds?, tail, target)` | 返回 `Promise<number>` | 将有限窗口导出为 44.1 kHz 交错双声道 PCM 临时文件，返回帧数，避免大数组跨 IPC 拷贝 |
| `AudioPlayer.installAutoMixStems(id, source, window)` | 返回 `Promise<boolean>` | 向当前代次/音源绑定有限四轨分离窗口（`JsAutoMixStemWindow`） |
| `JsPlayerEvent` (`type: "transitionChanged"`) | `transitionActive`、`transitionMode`、`transitionReason`（`"quiet" \| "planned" \| "eof" \| "deadline"`）、`transitionFadeSeconds` | 推送实际交接起止、生效模式、触发原因与计划淡化时长 |

### 3.2 已验证的 Rust DSP 行为与不变量

核对自 `native/audio-engine/src/decoder/transition_source.rs`、`src/player/crossfade.rs`、`src/dsp/transition_mix.rs` 与 `src/dsp/automix_tempo.rs`：

- **无锁双槽位切换**：`TransitionSource` 通过容量为 `1` 的 `ArrayQueue<TransitionCommand>` 与 `ArrayQueue<RetiredSource>` 在控制线程与实时音频回调之间通信。音频回调内零内存分配、零阻塞、零析构，退役的旧读取器与效果缓冲统一交回控制线程 `drain_retired()` 回收。
- **Crossfade 偏好档位**：
  - `conservative`：最长淡化 `3.0 s`，低能量搜索窗口 `1.0 s`，能量阈值 `0.04`，需连续 `4` 个 50 ms 安静窗口。
  - `balanced`（默认）：最长淡化 `3.6 s`，低能量搜索窗口 `2.0 s`，能量阈值 `0.04`，需连续 `4` 个 50 ms 安静窗口。
  - `eager`：最长淡化 `5.0 s`，低能量搜索窗口 `3.0 s`，能量阈值 `0.06`，需连续 `3` 个 50 ms 安静窗口。
  - 自动跳过下一曲前导静音（最多 `8 s`），使用等功率交叉曲线并经过 `0.95` 阈值的柔性峰值保护 `soft_ceiling`，避免相关信号叠加削波。
- **AutoMix 计划硬校验约束（`arm_prepared_transition`）**：
  - `duration` 必须在 `[1.0, 18.0]` 秒之间；
  - `outgoingRate` 必须在 `[0.92, 1.08]` 之间（对应约 `±8%` 拍速调整，经 `AutoMixStretch` / `signalsmith-stretch` 保音调处理）；
  - `levelRatio` 必须在 `[0.5, 2.0]` 之间（从交接起点线性平滑回归原始增益）；
  - `envelopes` 必须恰好包含 `8` 个归一化区间 `[start, end] ⊆ [0, 1]` 且 `end > start`，顺序为 `[out_drums, out_bass, out_vocals, out_other, in_drums, in_bass, in_vocals, in_other]`。
- **声部混音与平滑取消**：
  - 鼓轨经过 `KickSplit` 150 Hz 二阶高通分频：下一曲踩镲等高频鼓可提前 2 小节平滑叠入（平方正弦曲线），150 Hz 以下底鼓与当前曲鼓轨在同一重拍精准换手，避免双底鼓打架。
  - 贝斯采用线性交叉交接，防止等功率曲线导致低频能量鼓包。
  - 过渡期间调用 `cancel()` 会以约 `50 ms`（`sample_rate / 20` 帧）平滑退回当前曲输出，不会产生爆音。

### 3.3 两条核心硬前置条件

1. **仅限本地文件或完整缓存文件**：`prepareNext`、`analyzeTail`、`analyzeAutoMix` 与 `exportAutoMixWindow` 均只接收本地文件路径或已完成下载的缓存文件路径，不直接面向未缓存的远端 HTTP 流工作。
2. **仅限正常倍速与原调**：`arm_prepared_transition` 严格校验 `|speed - 1.0| < 0.0001` 且 `pitch == 0`。用户调整倍速或升降调时，AutoMix 必须自动取消并降级为普通过渡或直接切歌。

---

## 4. 核心子系统设计

### 4.1 下一曲本地预缓存（激活 `CacheHost` `songs` 文件桶）

Scopify 在 [cache.md](./cache.md) 中已为音频本地缓存预留了 `songs` 文件桶（`<cacheDir>/songs/` + `media_blobs` 索引）。Phase 2 直接激活该分桶，避免另建独立缓存目录：

- **复用统一原子管道**：所有在线曲目预缓存必须走 `CacheHost.blobs.putFromStream(...)`，自动继承 `.part` 临时文件原子落盘、`inFlight` 并发去重、错误页 MIME / 首字节校验、LRU 容量淘汰及启动孤儿文件自愈。
- **租约保护（`pinnedFilenames`）**：正在播放、正在分析或已提交给 `prepareNext` 的曲目文件必须在内存中持有租约，触发 LRU 淘汰时强制跳过；待 `transitionChanged` 结束、取消或切歌完成后释放租约。
- **当前曲同步缓存**：当用户开启 `crossfade` 或 `automix` 且当前播放曲目仍为远端 HTTP 流时，主进程在后台同步将其完整落盘至 `songs` 桶（并持有租约），避免出现「下一曲已缓存但当前曲无法分析曲尾」的断链。
- **防盗链请求头兼容**：预缓存下载器与后续 `ffmpeg_audio` HTTP 打开路径统一透传各音源所需的自定义请求头（`Referer`、`User-Agent`、`Cookie`），确保网易云与 QQ 音乐全音质链路稳定落盘。
- **容量配置与清理联动**：在 `config/app.config.default.yml` 中新增 `cache.songs.maxSizeMB`（建议默认 `1024 MB`），并在「设置 → 存储与缓存」中复用既有分类统计与分项清理入口。

### 4.2 独立 ONNX 推理子进程（`native/automix-worker`）与 `aiModels` 迁移

为隔离 ONNX Runtime 与模型张量的峰值内存（避免常驻 Electron 主进程造成几百 MB 额外占用），参考 AGPL-3.0 协议的 `SPlayer-Next/native/automix-worker`（保留版权声明与 `SOURCE.md`），在 `repo/frontend/apps/desktop/native/automix-worker/` 引入独立的轻量子进程：

- **极简代码结构**：仅包含 4 个核心源文件：`src/main.rs`（协议与会话校验）、`src/beats.rs`（Beat This! 推理）、`src/demucs.rs`（HT Demucs 局部窗推理）、`src/spectral.rs`（STFT / 频谱构造）。
- **按需拉起、完即退出**：基于 `ort` 的 `load-dynamic` 特性动态加载平台对应的 `onnxruntime` 共享库（Windows `onnxruntime.dll`、macOS `libonnxruntime.dylib`、Linux `libonnxruntime.so`）。子进程以低调度优先级启动，串行处理完当前批次窗口后立即退出，将全部峰值物理内存 100% 归还操作系统。
- **紧凑协议与临时文件交换**：
  - stdin 接收单次 JSON 请求（上限 256 KB），字段包含 `kind`（`"beat" | "demucs"`）、`model` 路径、`windows: [{ input, output }]`、`cpuOnly`。
  - stdout 仅输出紧凑结果 JSON（`windows` 帧数与结构摘要、`backend`、`memoryMb`、`seconds`）；stderr 仅用于失败诊断。
  - 大体积 FP32 梅尔频谱、44.1 kHz PCM 与四轨分离结果全部通过受管临时目录内的二进制文件交换，任务完成或中止时在 `finally` 中强制清理。
- **硬件加速与数值自检**：每次创建 ONNX 会话时，使用与权重导出端一致的固定伪随机输入跑一次探针推理，与同目录 `.check.json` 中 128 个校验采样比对（绝对/相对容差 `0.001`）。Windows 默认优先尝试 `DirectML` GPU，校验失败或驱动异常时自动回退 `CPU`；macOS 与 Linux 默认 `CPU`（后续 P2.5 可评估 `CoreML` Execution Provider）。
- **复用并迁移现有 `aiModels` 设施**：
  - 当前仓库保留的 `repo/frontend/apps/desktop/electron/main/service/aiModels/manifest.ts` 仍指向旧 Folia WebGPU 的 WGSL 权重文件（`htdemucs-wgsl.bin`、`beat_this-wgsl.bin`）。
  - 在 **P2.2** 中，需将 `aiModels` 清单升级为新版 ONNX 模型包与平台推理运行时包（`beat-this.onnx` + `beat-this.check.json`、`htdemucs.onnx` + `htdemucs.check.json`、平台 `automix-worker` + `onnxruntime` 动态库），同时复用既有多镜像下载、SHA-256 校验、进度推送以及「设置 → AI 模型」管理界面，并清理不再使用的 WGSL 权重引用与残留文件。

### 4.3 双层规划策略（AI 完整编排 + 零模型纯 DSP 兜底）

#### 1) AI 完整编排（`planner` + `arrangement` + `vocals`）

- **有限窗口分析**：绝不做整曲分离，仅截取当前曲尾与下一曲头约 20–30 s 窗口；主进程维护紧凑 `AutoMixProfile` 内存 LRU（建议上限 `8` 条，键包含文件路径、`size`、`mtimeMs` 与 `ctimeMs`，不驻留频谱或 PCM）。
- **四档规划决策表**：

| 决策策略 | 触发条件 | 拍速比与时长约束 | 声部交接编排 |
| --- | --- | --- | --- |
| `phrase`（整句融合） | 两曲拍速稳定度 `>= 0.85`，存在可靠重拍网格，拍速差 `<= ±8%`，重叠段 12 维音级相似度 `>= 0.7` | 按 8 / 4 / 2 小节整句对齐，`duration ∈ [3.5 s, 18.0 s]`，`outgoingRate ∈ [0.92, 1.08]` | 下一曲踩镲提前 2 小节叠入，底鼓在重拍换手，贝斯线性交接，旋律整句融合 |
| `handoff`（紧收换手） | 拍速稳定度 `>= 0.85`，拍速差 `<= ±8%`，但调性相似度 `< 0.7` | 同上，优先更短交接窗口 | 鼓轨先对拍融合，贝斯与旋律紧贴换手点切换，避免不同调性伴奏长时间冲突 |
| `bridge`（原速桥接） | 拍速稳定度 `>= 0.85`，但拍速差在 `8% ~ 25%` 之间或无法可靠对齐重拍网格 | `outgoingRate = 1.0`，取整到小节，`duration >= max(3.5 s, 2 bars)` | 两套鼓与贝斯在下一曲重拍约 `250 ms` 内瞬时换手，仅旋律层短暂交错淡化 |
| **自动降级** | 拍速差 `> 25%`、节奏不稳定、曲目过短、模型未就绪，或用户开启倍速/变调 | 按配置执行 | 降级至零模型纯 DSP 兜底、`crossfade` 或 `gapless` |

- **人声复核与电平匹配**：基于局部窗分离输出的人声活动区间微调 `vocals` 包络，尽量避免双主唱长时间重叠；按重叠窗口 RMS 比值计算 `levelRatio`（限幅 `[0.5, 2.0]`）并提交原生引擎。

#### 2) 零模型纯 DSP 兜底（借鉴 `HyPlayer`）

当用户尚未下载 AI 模型、模型校验失败或当前环境无可用推理运行时时，若启用零模型兜底（默认开启），`dspFallback.ts` 将仅依赖 `native/audio-engine` 返回的 `JsAutoMixFeatures` 与 `analyzeTail` 完成选点：

- 使用 `firstAudibleSeconds` / `lastAudibleSeconds` 剥离无声头尾；
- 基于 100 ms RMS 电平包络定位曲尾能量自然回落区与曲头起振区；
- 利用 100 ms 12 维音级色度（`chroma`）计算多候选交接窗的和声亲和度与能量连续性，动态选择最佳过渡时长（短冲突 `3–5 s`、柔和匹配 `6–10 s`）并交由原生 `TransitionSource` 平滑执行。
- 后续 **P2.5** 可进一步在 `native/audio-engine/src/dsp/` 叠加 `FilterCut` 高通扫频、16 路 FDN 混响尾音与双轨 Tempo Glide 平滑变速，补齐拍速不兼容曲目的高级听感。

### 4.4 渲染层状态机与零二次 `load()` 接管协议

> **关键不变量**：目前 `repo/frontend/apps/desktop/src/hooks/player/usePlaybackMediaSource.ts` 会在 `playbackLoadRevision` 或 `currentSongUrl` 变化时自动调用 `audioEngine.setRemoteSource(...)`，进而触发 `nativeAudio.load()`。

在原生引擎通过 `transitionToPrepared` 完成换手后，底层音频流**已经在无缝播放下一曲**。如果渲染层照常更新 `currentTrack` 与 `playbackLoadRevision` 却未区分来源，将触发一次灾难性的二次 `load()`，导致正在平滑播放的下一曲被中断重开。

为此，Phase 2 必须在渲染层引入显式的**过渡接管协议**：

1. 在 `nativeAudioEngineAdapter.ts` 新增 `adoptTransitionSource(sourceUrl, revision, metadata)` 方法：同步更新 `currentSourceUrl`、`revision`、`activeLoadId`、`sample.durationMs`、`sample.positionMs` 与 `lastEmittedPaused = false`，不调用 `nativeAudio.load()` 或 `nativeAudio.stop()`。
2. 在 `usePlayerStore` 与 `usePlaybackMediaSource.ts` 中记录 `sourceChangeMode = "adopt-transition"`：当主进程上报 `transitionChanged` 且 `transitionActive === true` 对应已提交的预载槽位 `id` 时，以 `"adopt-transition"` 方式推进逻辑曲目、歌词加载、播放历史 / Scrobble 与 MediaSession，并同步对齐 `mediaSourceLoadRevisionRef.current = playbackLoadRevision`，跳过 `setRemoteSource(...)`。
3. **取消与抢占不变量**：以下任一事件发生时，必须立刻 `AbortController.abort()` 中止在途预缓存或推理任务，并调用 `cancelPrepared(id)`：
   - 用户手动切歌（上一首 / 下一首 / 点播队列曲目）
   - 用户拖动进度条（`seek`）
   - 播放队列变更导致「下一曲」身份改变，或切换为单曲循环
   - 用户修改播放倍速（`speed !== 1.0`）或音调（`pitch !== 0`）
   - 切换音频输出设备、触发 `reinitOutput` 或进入停止态
   - 暂停超过安全阈值（防止长时间挂起占用预解码内存与文件租约）

---

## 5. 跨进程契约、目录布局与配置设计

### 5.1 目标目录布局

以下带「规划新增 / 扩展」标记的文件将在 P2.1–P2.4 中逐步落地：

```text
repo/frontend/apps/desktop/
├── native/
│   ├── audio-engine/                              # 已完成（Phase 1）：TransitionSource 与分析 NAPI 底座
│   └── automix-worker/                            # （规划新增 P2.2）独立 Rust ONNX 推理子进程
│       ├── Cargo.toml
│       ├── SOURCE.md                              # AGPL-3.0 上游出处声明
│       └── src/
│           ├── main.rs                            # 协议解析、动态 ORT 加载、校验与峰值内存采样
│           ├── beats.rs                           # Beat This! 节拍/重拍推理
│           ├── demucs.rs                          # HT Demucs 局部窗四轨分离
│           └── spectral.rs                        # 频谱前处理与重建
├── shared/contract/
│   ├── automix.ts                                 # （规划新增）模式、配置、状态与过渡事件契约
│   ├── nativeAudio.ts                             # （扩展 P2.1）prepareNext/cancelPrepared/transitionToPrepared/analyzeTail 与 transition-changed 事件
│   ├── bridge.ts                                  # （扩展 P2.1/P2.3）暴露过渡接口与 "automix" 能力
│   ├── cache.ts                                   # （扩展 P2.1）启用 songs 文件桶限额配置
│   └── aiModels.ts                                # （迁移 P2.2）升级为 ONNX 模型与运行时包描述
├── electron/main/
│   ├── ipc/
│   │   ├── nativeAudio.ts                         # （扩展 P2.1）转发预载/过渡/尾音分析接口与事件
│   │   └── automix.ts                             # （规划新增 P2.3）AutoMix 配置同步、前瞻通知与状态查询 IPC
│   └── service/
│       ├── aiModels/                              # （迁移 P2.2）复用镜像下载与校验，切换至 ONNX + runtime 包
│       └── audio/
│           ├── native/index.ts                    # （扩展 P2.1）封装预载、过渡与 transitionChanged 映射
│           └── automix/                           # （规划新增 P2.1–P2.3）主进程 AutoMix 编排服务
│               ├── index.ts                       # 生命周期、取消控制与队列协调
│               ├── preloadCache.ts                # songs 桶预缓存下载、Header 透传与 pin 租约
│               ├── workerHost.ts                  # automix-worker 子进程启动、取消与临时目录管理
│               ├── analysisHost.ts                # analyzeAutoMix 调度与 AutoMixProfile LRU 缓存
│               ├── features.ts                    # 节拍网格、稳定度、能量主体段提取
│               ├── planner.ts                     # phrase / handoff / bridge 选点与评分
│               ├── arrangement.ts                 # 8 段声部包络生成
│               ├── vocals.ts                      # 人声冲突区间复核
│               └── dspFallback.ts                 # 零模型纯 DSP 兜底规划器
└── src/
    ├── store/module/automix.ts                    # （规划新增 P2.4）过渡模式与状态 store
    ├── hooks/player/useAutoMixTransition.ts       # （规划新增 P2.1/P2.4）前瞻触发与 adopt-transition 接管
    └── lib/player/adapters/nativeAudioEngineAdapter.ts  # （扩展 P2.1）新增 adoptTransitionSource
```

### 5.2 新增契约与配置项

- **原生音频契约扩展（`shared/contract/nativeAudio.ts`）**：
  - 指令：`prepareNext`、`cancelPrepared`、`transitionToPrepared`、`analyzeTail`。
  - 事件：`{ type: "transition-changed"; active: boolean; mode?: "gapless" | "crossfade" | "automix"; reason?: "quiet" | "planned" | "eof" | "deadline"; fadeSeconds?: number; preparedId?: string; snapshot: NativeAudioSnapshot }`。
- **AutoMix 服务契约（`shared/contract/automix.ts`，规划新增）**：
  - 指令：`automix:update-config`、`automix:sync-lookahead`、`automix:cancel`、`automix:get-status`。
  - 事件：`automix:status-changed`（包含当前前瞻阶段：`idle | caching | analyzing | ready | fallback | error`，供 UI 轻量展示，绝不暴露本地绝对路径或签名 URL）。
- **配置字段（`config/app.config.default.yml`）**：

```yaml
cache:
  songs:
    maxSizeMB: 1024 # 预缓存音频文件桶 LRU 上限

automix:
  mode: automix # off | gapless | crossfade | automix
  crossfadePreference: balanced # conservative | balanced | eager
  allowZeroModelFallback: true # AI 模型未就绪时启用零模型纯 DSP 兜底
```

---

## 6. 详细分阶段实施计划（P2.1 – P2.5）

### P2.1 — 下一曲本地预缓存 + 原生 Gapless / Crossfade（零模型，最先可听）

- **目标**：激活 `CacheHost` `songs` 文件桶，打通 `prepareNext` / `transitionToPrepared` / `transitionChanged` 全链路以及渲染层零二次 `load()` 接管，让 Gapless 与 Crossfade 率先落地可听。
- **依赖**：Phase 1（已完成）。
- **核心改动清单**：
  1. 激活 `CacheHost` `songs` 分桶：实现 `electron/main/service/audio/automix/preloadCache.ts`，支持自定义请求头透传、`inFlight` 去重与 `pinnedFilenames` 租约管理；确认 `cache.songs.maxSizeMB` 配置与清理页统计展示。
  2. 扩展 `shared/contract/nativeAudio.ts`、`electron/main/service/audio/native/index.ts`、`electron/main/ipc/nativeAudio.ts`、`electron/preload/index.ts` 与 `src/lib/runtime/`，暴露 `prepareNext`、`cancelPrepared`、`transitionToPrepared`、`analyzeTail` 并转发 `transitionChanged` 事件。
  3. 在 `nativeAudioEngineAdapter.ts` 增加 `adoptTransitionSource(...)`，在 `usePlayerStore` / `usePlaybackMediaSource.ts` 接入 `"adopt-transition"` 切歌路径，确保无缝切歌不触发二次 `load()`。
  4. 新增轻量前瞻调度 hook（距离曲尾约 20–40 s 触发预缓存与预载），覆盖手动切歌、`seek`、改队列、单曲循环、调速与切设备等全部取消路径。
- **交付验收标准**：
  - 真实 Electron Layer-1 双 WAV 文件测试（`volume = 0`）通过：Gapless 零间隙接续、Crossfade 触发 `"quiet"` / `"deadline"` 过渡事件、Seek 取消不误切歌、全程无二次 `load()`。
  - 真机验证网易云 / QQ 音乐在线流在下一曲预缓存完成后平滑切歌，歌词、进度条、MediaSession 与 Scrobble 正确推进，旧曲缓存文件租约正常释放。

### P2.2 — 独立 Rust ONNX 推理子进程（`native/automix-worker`）与 `aiModels` 升级

- **目标**：构建可跨平台编译打包的 `automix-worker` 推理子进程，并将既有 `aiModels` 基础设施从旧 WGSL 权重平稳升级至 ONNX 模型与运行时包。
- **依赖**：可与 P2.1 并行准备，联调依赖 `electron/main/service/aiModels/`。
- **核心改动清单**：
  1. 移植适配 `SPlayer-Next/native/automix-worker` 至 `repo/frontend/apps/desktop/native/automix-worker/`（附 `SOURCE.md` AGPL-3.0 声明），打通构建脚本与 `electron-builder.config.ts` 产物打包配置。
  2. 实现 `electron/main/service/audio/automix/workerHost.ts`：低优先级拉起、超时与 `AbortSignal` 强杀回收、受管临时目录自动清理、峰值内存与后端日志记录。
  3. 升级 `electron/main/service/aiModels/manifest.ts` 与 `shared/contract/aiModels.ts`：替换废弃的 `htdemucs-wgsl.bin` / `beat_this-wgsl.bin` 为 `beat-this.onnx`（含 `.check.json`）、`htdemucs.onnx`（含 `.check.json`）以及按平台分发的 `automix-worker` 运行时包，保留镜像下载与 SHA-256 校验流程，并清理旧 WGSL 引用。
- **交付验收标准**：
  - macOS（`darwin-arm64`）成功编译/运行 `automix-worker`，通过 `.check.json` 固定探针数值校验，推理完毕子进程退出且无僵尸进程或残留临时文件。
  - 在「设置 → AI 模型」可完整下载、校验、显示状态与删除新版模型及运行时组件。

### P2.3 — 主进程 AutoMix 规划器（AI 分轨编排 + 零模型纯 DSP 兜底）

- **目标**：完成主进程侧特征提取、规划打分、8 段声部包络生成、人声复核与零模型兜底，实现完整的智能曲间混音链路。
- **依赖**：P2.1、P2.2。
- **核心改动清单**：
  1. 实现 `analysisHost.ts`（`analyzeAutoMix` 调度 + 8 条 `AutoMixProfile` LRU）、`features.ts`、`planner.ts`（`phrase` / `handoff` / `bridge` 策略）、`arrangement.ts`（8 段声部包络）与 `vocals.ts`（人声冲突微调）。
  2. 实现 `dspFallback.ts`（零模型纯 DSP 兜底），在模型未下载或推理异常时基于 `JsAutoMixFeatures` 完成能量与色度评分过渡。
  3. 串联 `exportAutoMixWindow` → `workerHost`（HT Demucs 局部窗）→ `installAutoMixStems` → `prepareNext` → `transitionToPrepared`，并在任何校验不满足或用户调速/变调时优雅降级。
  4. 补充 `electron/main/ipc/automix.ts` 与 `shared/contract/automix.ts`。
- **交付验收标准**：
  - 单元测试覆盖 `phrase` / `handoff` / `bridge` / 降级全部分支、8 段包络合法性校验与 `dspFallback` 多候选打分。
  - Electron Layer-1 验证携带合法 `JsAutoMixPlan` 与 8 段包络的端到端过渡，以及模型缺失时的纯 DSP 兜底切换。

### P2.4 — 轻量设置页、Folia 舞台入口与原生过渡状态提示

- **目标**：提供克制、清晰的模式控制与过渡状态反馈，所有状态完全由主进程事件驱动，绝不引入前端定时器或额外音频逻辑。
- **依赖**：P2.1（可先接模式）、P2.3（完整状态）。
- **核心改动清单**：
  1. 新增 `src/store/module/automix.ts`，持久化 `mode`、`crossfadePreference`、`allowZeroModelFallback`。
  2. 在「设置 → 音频 / 播放」接入模式选择、Crossfade 偏好档位、零模型兜底开关及前往「设置 → AI 模型」组件管理的快捷入口。
  3. 在 Folia 沉浸舞台保留轻量化切换与原生 `transition-changed` 触发的过渡状态提示（区分 `gapless` / `crossfade` / `automix` 与实际降级原因）。
  4. 同步补齐 `zh-CN` / `zh-TW` / `en-US` 多语言文案并重新生成 `src/types/i18n/resources.generated.d.ts`。
- **交付验收标准**：
  - 切换模式与偏好即时生效且重启持久化；未下载模型时界面清晰区分「零模型兜底可用」与「AI 增强未安装」。
  - `x18n check --strict` 与增量 `typecheck` 零错误。

### P2.5（可选增强）— HyPlayer 风格高级 DSP 与 macOS CoreML 加速评估

- **目标**：在 P2.1–P2.4 主链路稳定后，按听感收益独立评估高级效果与推理加速。
- **候选项**：
  1. 在 `native/audio-engine/src/dsp/` 评估增加 `FilterCut` 高通扫频滤波与 **16 路 FDN 混响尾音**，优化大拍速差（`> 25%`）曲目的平滑收尾。
  2. 评估双轨 **Tempo Glide**（在过渡窗口内平滑斜坡过渡 BPM 而非固定倍速跳变）。
  3. 评估在 macOS arm64 为 `automix-worker` 启用 `CoreML` Execution Provider，对比 CPU 推理耗时与峰值内存。

---

## 7. 测试验证方案与风险控制

### 7.1 分层测试方案

| 验证层级 | 验证内容 | 安全与运行约束 |
| --- | --- | --- |
| **Vitest 单元测试** | `planner`（`phrase` / `handoff` / `bridge` 边界与降级）、`arrangement`（8 段包络合法性）、`dspFallback`、`preloadCache`（并发去重/租约保护/失败清理）、`nativeAudioEngineAdapter`（`adoptTransitionSource` 状态机与无二次 `load()` 断言） | 纯逻辑小范围执行 |
| **Electron Layer-1 真实 ABI 测试** | 复用 Phase 1 的 `scratch/test-native-audio.mjs` 测试思路，使用双本地 WAV 验证：`Gapless` 接续、`Crossfade` 触发 `transitionChanged`、`AutoMix` 计划校验、`seek`/取消抢占、临时文件清理与 `automix-worker` 退出内存回收 | **强制 `volume = 0`**，避免向用户输出测试音 |
| **真机听感回归清单** | 网易云与 QQ 音乐在线流切歌、大码率 FLAC 未下完兜底、同专辑连续音轨 Gapless、不同 BPM 曲目降级、调速/变调自动跳过 AutoMix、切换耳机/休眠唤醒恢复 | 人工抽检不同曲风 |

### 7.2 主要风险与应对措施

| 风险 | 影响 | 应对措施 |
| --- | --- | --- |
| **CDN 防盗链请求头缺失** | 网易云 / QQ 音乐部分音质预缓存返回 403，导致无法提前落盘 | 在 `preloadCache` 与 `ffmpeg_audio` HTTP 打开路径透传 `Referer` / `User-Agent` / `Cookie` |
| **大码率曲目在曲尾前未缓存完成** | FLAC / 无损音频在弱网下错过 30–40 s 规划窗口 | 按网络进度自适应回退：未落盘完成则本次跳过 `prepareNext`，由原生引擎常规曲终接续，绝不阻塞或卡断当前播放 |
| **ONNX 模型下载失败或 DirectML 数值异常** | AI 完整模式不可用或产生畸变分离声部 | 沿用多镜像 + SHA-256 校验；每次会话强制跑 `.check.json` 128 点探针自检，DirectML 失败自动降级 CPU，运行时异常自动回落零模型纯 DSP 兜底 |
| **逻辑切歌与歌词 / 播放统计竞态** | 误触发二次 `load()`、歌词错位或重复上报 Scrobble | 严格执行 `adoptTransitionSource` + `"adopt-transition"` 单一路径，并绑定 `preparedId` 与 `playbackLoadRevision` 校验 |
| **AGPL-3.0 协议与跨平台打包** | 开源合规缺失或 Windows/Linux 构建异常 | 在 `native/automix-worker/SOURCE.md` 完整保留 `SPlayer-Next` 上游版权声明；Windows / Linux 的运行时与打包产物须在对应平台/CI 单独验证 |
