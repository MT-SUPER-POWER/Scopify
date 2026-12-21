# 原生 AutoMix 架构与分阶段设计

本文档定义 Scopify 桌面端第二阶段（Phase 2）**HyPlayer 风格原生 AutoMix（曲间自动混音）** 架构、底座接口盘点、全曲分析与持久化模型、13 维音乐性评分规划、Rust 实时过渡 DSP 扩展、可选轻量 ONNX 增强以及 P2.1–P2.5 分阶段实施计划。底层播放引擎的解耦与职责边界见 [原生音频引擎解耦设计](./audio-engine.md)，本地文件分桶、`kv_cache` 索引与租约淘汰机制见 [缓存与媒体存储架构](./cache.md)。

---

## 1. 概述、概念边界与架构选型

### 1.1 目标与核心选型

Phase 1 已将解码、硬件输出、主播放时钟、基础 DSP（10 段 EQ、前级增益、响度均衡、限幅、变速变调）、按需 128 频段 FFT 以及单流无锁双槽位 `TransitionSource` 全面收拢至基于 `SPlayer-Next` 演进的 Rust `native/audio-engine`，该播放引擎底座在 Phase 2 保持完全不变。

在此底座之上，Phase 2 的 AutoMix 采用 **HyPlayer 风格架构**（**不引入 `HT Demucs` 实时四轨分轨分离**），核心设计原则如下：

1. **开箱即用，零模型亦可完整工作**：以纯 DSP 全曲分析为默认核心路径，无需下载任何 AI 模型即可完成节拍网格、稳定拍速段、音乐段落、调性、尾音类型、响度包络与人声冲突检测，覆盖完整选点与过渡能力。
2. **单曲分析一次，SQLite 持久复用**：全曲 `TrackAnalysis` 持久化到 `CacheHost` 的 `kv_cache`（`scope = "playback"`，`category = "automix-profile"`），后续重播或再次进入队列直接命中，避免重复解码与重复计算。
3. **音乐性驱动的多候选决策**：基于 13 维 `MixScore` 对候选「曲尾 × 曲头」配对进行联合评分，并叠加防重复惩罚（Anti-Repetition Penalty），在 4 种过渡技术与 7 种过渡形态之间动态选择最契合当前曲对的衔接方案。
4. **表达力来自实时 DSP，而非重型分轨**：在 Rust `TransitionSource` 控制线程预分配状态的前提下，以零分配、零丢帧的无锁音频回调方式扩展 `Biquad` 扫频滤波器、16 通道 FDN 混响尾音（`ReverbTail`）以及双轨 `MixGlide` 平滑变速与交接后 `RampBack` 回归，消除大拍速差与硬切曲尾的生硬感。
5. **歌词时间线与人声检测融合**：利用 Scopify 原生解析的逐行/逐字歌词时间戳与 DSP 人声频段能量（或可选 UVR 人声曲线）做融合判定，精确规避双人声打架。
6. **可选轻量 ONNX 增强（严格按需）**：仅在 P2.5 提供可选的轻量模型下载（`Beat This!`、`SKey`、`UVR MDX-Net` 人声活动曲线），且 `UVR MDX-Net` **仅提取人声活动时间线曲线写入 `TrackAnalysis`**，不参与实时四轨播放分离。

### 1.2 三类能力边界

| 能力模块 | 职责范围 | 触发时机 | 当前状态 / 归属 |
| --- | --- | --- | --- |
| **Audio Engine（核心音频引擎）** | 本地与网络流式解码、跨平台硬件输出与设备切换、精确主播放时钟、10 段 EQ、前级增益、响度均衡、限幅、变速变调、按需 128 频段 FFT、单流无锁 `TransitionSource` 底座 | 播放全生命周期常驻 | Phase 1 已完成且保持不变，见 [audio-engine.md](./audio-engine.md) |
| **AutoMix（自动混音）** | **仅负责曲间自动混音衔接**：下一曲 `songs` 桶预缓存、全曲 `TrackAnalysis` 与 SQLite 持久化、歌词融合人声检测、13 维 `MixScore` 规划、`Biquad`/FDN/`MixGlide` 实时过渡执行与零二次 `load()` 接管 | 仅在接近曲尾发生切歌过渡时生效 | 本文档定义（Phase 2） |
| **Audio Post Effects & Stem Mixer（音频特效与调音台）** | **非 AutoMix**：常规听歌期间手动开启的声音特效（Drive、Bitcrush、Wow 抖动、黑胶底噪、Convolver 空间感、声场宽窄）与 4 轨分轨推子 | 由用户手动开关，作用于常规播放过程 | 与 AutoMix 严格解耦，Phase 3 独立评估 |

### 1.3 过渡模式与能力层级

面向用户提供 4 种互斥的曲间过渡模式：

| 模式值 | 行为说明 | 依赖前置 |
| --- | --- | --- |
| `off` | 常规曲终切歌，不做预载与音频叠加 | 无 |
| `gapless` | 在源音频终点零间隙直接接续下一曲（配合 `analyzeTail` 可跳过确认的连续近静音拖尾） | 下一曲本地预缓存 + `prepareNext` |
| `crossfade` | 基于 50 ms 能量窗寻找低能量交接点，自动跳过下一曲最长 8 s 前导静音，等功率交叉淡化并附带柔性峰值保护 | 当前曲与下一曲本地缓存 + `prepareNext` |
| `automix` | 基于全曲 `TrackAnalysis`、歌词人声融合、13 维 `MixScore` 与实时 DSP 扩展执行智能混音；在未安装任何 ONNX 模型时仍完整运行全部 4 种技术与 7 种形态 | 本地缓存 + `TrackAnalysis`（可选 ONNX 增强精度） |

---

## 2. 总体架构与切歌前瞻时序

### 2.1 四层协作架构

```mermaid
flowchart TD
    subgraph Renderer["Electron Renderer (视图与轻量控制层)"]
        UI["设置页 / Folia 舞台 / 过渡状态指示器"]
        Hook["useAutoMixTransition (前瞻调度与取消)"]
        Adapter["nativeAudioEngineAdapter (adoptTransitionSource)"]
        Store["usePlayerStore / usePlaybackMediaSource"]
        Lyrics["已解析歌词时间戳 (逐行 / 逐字)"]
        UI <--> Hook
        Hook <--> Store
        Lyrics -.->|"歌词人声区间提示"| Hook
        Store <--> Adapter
    end

    subgraph Main["Electron Main (权威宿主与编排层)"]
        Cache["CacheHost (songs 文件桶 + kv_cache: automix-profile)"]
        AutoMixSvc["AutoMixService (编排 / 预缓存 / 历史防重复)"]
        Analyzer["Pure-DSP TrackAnalysis 引擎 (BPM / TempoRuns / Sections / Key / MixEnding)"]
        Planner["13-Dim MixScore 规划器 (4 技术 / 7 形态 / Anti-Repetition)"]
        AiModels["AiModelsService (P2.5 可选轻量 ONNX 管理)"]
        NativeHost["NativeAudioHost (electron/main/service/audio/native/index.ts)"]
        AutoMixSvc --> Cache
        AutoMixSvc --> Analyzer
        Analyzer --> Cache
        AutoMixSvc --> Planner
        AutoMixSvc -.->|"按需增强 (可选)"| AiModels
        AutoMixSvc --> NativeHost
    end

    subgraph Engine["Rust 原生播放引擎 (native/audio-engine)"]
        BaseAnalysis["基础分析 NAPI (analyzeTail / analyzeAutoMix)"]
        Transition["TransitionSource (无锁双槽位 + 柔性限幅)"]
        DspExt["P2.2 实时过渡 DSP (Biquad 扫频 / 16ch FDN / MixGlide + RampBack)"]
        Output["单一硬件输出流 (cpal / WASAPI / PipeWire / CoreAudio)"]
        BaseAnalysis --> DspExt
        DspExt --> Transition
        Transition --> Output
    end

    subgraph OptionalWorker["可选轻量 ONNX 子进程 (P2.5, 按需拉起完即退出)"]
        BeatThis["Beat This! (节拍与重拍细化)"]
        SKey["SKey (~320 KB 调性识别)"]
        UVR["UVR MDX-Net (仅提取人声活动曲线)"]
    end

    Adapter <-->|"Preload / IPC (shared/contract/)"| NativeHost
    Hook <-->|"Preload / IPC (automix:*)"| AutoMixSvc
    NativeHost <-->|"NAPI-RS (.node) 与 transitionChanged 事件"| Transition
    Analyzer <-->|"NAPI-RS 特征提取"| BaseAnalysis
    AiModels -.->|"stdin/stdout JSON + 临时曲线"| OptionalWorker
    OptionalWorker -.->|"回填 TrackAnalysis 字段"| Cache
```

### 2.2 单次切歌前瞻、持久分析与无缝接管时序

```mermaid
sequenceDiagram
    participant R as Renderer (usePlayerStore / Adapter)
    participant M as Main (AutoMixService / CacheHost)
    participant A as TrackAnalysis / MixScore Planner
    participant E as Rust audio-engine (TransitionSource)
    participant W as Optional ONNX Worker (P2.5)

    Note over R,E: 当前曲距有效终点 30–40 秒触发前瞻
    R->>M: 同步当前曲/下一曲身份、已解析歌词时间线与过渡模式
    M->>M: 预缓存下一曲至 CacheHost songs 桶 (.part 原子写 + pin 租约)
    opt 当前曲仍为远端 HTTP 流且需要尾部分析
        M->>M: 后台落盘当前曲至 songs 桶 (+ pin 租约)
    end
    M->>A: 查询 kv_cache (playback:automix-profile)
    alt 缓存未命中
        A->>E: 读取本地完整音频 / analyzeAutoMix / analyzeTail
        A->>A: 提取 BPM / TempoRuns / Sections / Key / MixEnding / 能量 / 人声频段
        opt 用户已按需安装可选 ONNX 模型 (P2.5)
            A->>W: 低优先级拉起 Beat This! / SKey / UVR MDX-Net
            W-->>A: 返回节拍、调性或人声活动曲线并立即退出释放内存
        end
        A->>M: 持久化完整 TrackAnalysis 至 kv_cache
    end
    A->>A: 融合歌词时间线与人声曲线 -> 计算 13 维 MixScore + 防重复惩罚
    A-->>M: 输出过渡技术 (4 选 1)、形态 (7 选 1) 与参数化 TransitionPlan
    M->>E: prepareNext (预解码下一曲至备用槽位)
    M->>E: transitionToPrepared (提交 Biquad / FDN / MixGlide + RampBack 计划)
    Note over E: 单一无锁音频回调在精确样本点执行过渡与双槽位换手
    E-->>M: transitionChanged (active=true, mode, reason, fadeSeconds)
    M-->>R: 转发 transition-changed 事件
    R->>R: adoptTransitionSource (推进曲目/歌词/Scrobble，禁止二次 load)
    opt MixGlide 发生临时变速
        Note over E: 交接后按 RampBack 曲线平滑回归目标原速
    end
    E-->>M: transitionChanged (active=false, 交接完成)
    M->>M: 释放旧曲 pin 租约并记录本次形态供防重复惩罚使用
```

---

## 3. 底座能力盘点与约束

以下能力已在 `repo/frontend/apps/desktop/native/audio-engine`（Phase 1）中实现并保留不变，接口定义源头位于 `src/bindings/analysis.rs`、`src/bindings/player/types.rs` 与 `src/bindings/player/transition.rs`：

### 3.1 已有 NAPI 接口清单

| 接口 / 事件 | 关键参数与返回值 | 职责说明 |
| --- | --- | --- |
| `AudioPlayer.prepareNext(id, source, startPosition?, stems?)` | 返回 `Promise<boolean>` | 在独立备用槽位提前打开本地文件并解码，不干扰当前播放，也不占用第二条输出流 |
| `AudioPlayer.cancelPrepared(id)` | 无返回值 | 按预载代次 `id` 精确取消，防止迟到的取消操作误清新的下一曲 |
| `AudioPlayer.transitionToPrepared(id, source, remainingSeconds, preference, nextEndSeconds?, currentEndSeconds?, automix?, gapless?)` | 返回 `Promise<JsMusicMetadata \| null>` | 在当前输出流提交 `gapless`、`crossfade` 或 `automix` 交接计划；槽位失效时返回 `null` |
| `AudioPlayer.analyzeTail(startSeconds, endSeconds)` | 返回 `Promise<number \| null>` | 后台检测当前本地音源的连续近静音拖尾，不改动实际时长或播放位置 |
| `analyzeAutoMix(source, startSeconds, endSeconds?, tail)` | 返回 `Promise<JsAutoMixFeatures>` | 在后台线程提取窗口的 `mel` 频谱、100 ms RMS `levels`、100 ms 12 维 `chroma` 以及 `firstAudibleSeconds` / `lastAudibleSeconds` |
| `JsPlayerEvent` (`type: "transitionChanged"`) | `transitionActive`、`transitionMode`、`transitionReason`（`"quiet" \| "planned" \| "eof" \| "deadline"`）、`transitionFadeSeconds` | 推送实际交接起止、生效模式、触发原因与计划淡化时长 |

### 3.2 已验证的 Rust 回调不变量

核对自 `native/audio-engine/src/decoder/transition_source.rs`、`src/player/crossfade.rs` 与 `src/dsp/automix_tempo.rs`：

- **无锁双槽位切换**：`TransitionSource` 通过容量为 `1` 的 `ArrayQueue<TransitionCommand>` 与 `ArrayQueue<RetiredSource>` 在控制线程与实时音频回调之间通信。音频回调内零内存分配、零阻塞、零析构，退役读取器与效果缓冲统一交回控制线程 `drain_retired()` 回收。
- **Crossfade 偏好档位**：
  - `conservative`：最长淡化 `3.0 s`，低能量搜索窗口 `1.0 s`，能量阈值 `0.04`，需连续 `4` 个 50 ms 安静窗口。
  - `balanced`（默认）：最长淡化 `3.6 s`，低能量搜索窗口 `2.0 s`，能量阈值 `0.04`，需连续 `4` 个 50 ms 安静窗口。
  - `eager`：最长淡化 `5.0 s`，低能量搜索窗口 `3.0 s`，能量阈值 `0.06`，需连续 `3` 个 50 ms 安静窗口。
  - 自动跳过下一曲前导静音（最多 `8 s`），使用等功率交叉曲线并经过 `0.95` 阈值的柔性峰值保护 `soft_ceiling`。
- **平滑取消与看门狗**：过渡期间调用 `cancel()` 会以约 `50 ms`（`sample_rate / 20` 帧）平滑退回当前曲输出，避免爆音；`TransitionWatchdog` 仅在持续无播放与无消费进展超过 `10 s` 时触发超时中止，暂停与倍速变化不消耗预算。
- **现有基线约束**：当前 `arm_prepared_transition` 对 `automix` 计划校验 `duration ∈ [1.0, 18.0] s`、`outgoingRate ∈ [0.92, 1.08]`、`levelRatio ∈ [0.5, 2.0]`。P2.2 扩展 `Biquad` / FDN / `MixGlide` 计划参数时，需在控制线程同步完成全部边界与有限数（`is_finite()`）校验。
- **两条硬前置条件**：
  1. **仅限本地文件或完整缓存文件**：`prepareNext`、`analyzeTail` 与 `analyzeAutoMix` 均只接收本地文件路径或已完成落盘的缓存文件路径，不直接面向未缓存的远端 HTTP 流工作。
  2. **仅限正常倍速与原调**：`arm_prepared_transition` 严格校验 `|speed - 1.0| < 0.0001` 且 `pitch == 0`。用户调整倍速或升降调时，AutoMix 自动取消并降级为常规切歌或普通过渡。

> 说明：Phase 1 保留在 `transition_source.rs` / `transition_mix.rs` 中的 `KickSplit` 与 `envelopes` 逻辑属于原有底座接口，HyPlayer 风格 Phase 2 规划器不依赖四轨分离声部包络，相关参数将在 P2.2 按新契约向后兼容地扩展或标记为可选。

---

## 4. 核心子系统设计

### 4.1 下一曲本地预缓存（`CacheHost` `songs` 文件桶）

沿用 [cache.md](./cache.md) 预留的 `songs` 文件桶（`<cacheDir>/songs/` + `media_blobs` 索引），避免另建缓存目录：

- **统一原子管道**：在线曲目预缓存经 `CacheHost.blobs.putFromStream(...)` 写入，继承 `.part` 原子落盘、`inFlight` 并发去重、脏 MIME / 首字节拦截、LRU 淘汰与启动孤儿清理。
- **租约保护（`pinnedFilenames`）**：正在播放、分析或已提交 `prepareNext` 的文件在内存中持有租约，淘汰时强制跳过，待过渡结束或取消后释放。
- **当前曲同步缓存**：开启 `crossfade` 或 `automix` 且当前曲仍为远端 HTTP 流时，主进程后台将其落盘至 `songs` 桶（+ 租约），确保曲尾分析可用。
- **防盗链请求头兼容**：透传 `Referer`、`User-Agent` 与 `Cookie`，保障网易云与 QQ 音乐全音质链路稳定缓存。
- **容量配置**：在 `config/app.config.default.yml` 中配置 `cache.songs.maxSizeMB`（默认 `1024 MB`），并在「设置 → 存储与缓存」复用既有统计与清理入口。

### 4.2 全曲 `TrackAnalysis` 与 SQLite 持久化

区别于只切取 20–30 秒局部窗的思路，HyPlayer 风格架构对单曲执行**一次完整全曲分析**并持久化缓存，以获得准确的段落结构、稳定拍速段与尾音分类：

- **持久化位置**：写入 `CacheHost` 既有 `kv_cache` 表，采用 `scope = "playback"`、`category = "automix-profile"`（将在 P2.3 注册到 `shared/contract/cache.ts` 与 `kvStore.ts`），键包含曲目唯一身份与算法版本号（`automix-profile:v1:<trackKey>`），以便算法升级后自动失效重算。
- **分析产物字段（`TrackAnalysis`）**：

| 字段模块 | 核心内容 | 用途 |
| --- | --- | --- |
| **BPM 与节拍网格** | 全局主 BPM、置信度、节拍与重拍时间序列（纯 DSP 起振/自相关提取；P2.5 可由 `Beat This!` 细化） | `BeatMix` / `BeatBlend` / `FilterBeats` 对拍与小节对齐 |
| **`TempoRuns`（稳定拍速段）** | 将整曲切分为拍速漂移受控的连续稳定区间 `[startSec, endSec, bpm, stability]` | 排除自由拍前奏/尾奏（Rubato）的误对拍，决定 `MixGlide` 安全范围 |
| **`Sections`（音乐段落）** | 基于能量与色度新颖度曲线分割的前奏、主歌、副歌、桥段、尾奏候选区 | 识别自然乐句边界与高能量/低能量切入切出点 |
| **调性（Key / Camelot）** | 12 维平均与局部色度模板匹配得到的调性及 Camelot 轮位（P2.5 可由 `SKey` ~320 KB 模型细化） | 评估同调、相邻五度与相对大小调和声兼容性 |
| **`MixEnding`（尾音分类）** | 将曲尾归类为 **`Hard`**（骤停/鼓点干脆收尾）、**`RingOut`**（自然混响/乐器延音衰退）或 **`FadeOut`**（人为渐弱淡出） | 决定 `PlayOut`、`ReverbTail`、`Gapless` 或 `FilterCut` 适用性 |
| **响度与能量剖面** | 全曲综合响度、曲头/曲尾局部 RMS 与动态范围曲线 | 电平匹配与等能量衔接控制 |
| **有效发声边界** | `firstAudibleSeconds` / `lastAudibleSeconds` 及静音拖尾长度 | 跳过无效前导/尾部静音，驱动 `Gapless` 零间隙接续 |
| **人声活动曲线（融合输出）** | 融合 Scopify 已解析歌词时间戳 + DSP 中高频人声带能量比率（P2.5 可由 `UVR MDX-Net` 曲线替换或加权） | 精准规避双主唱叠加与副歌歌词截断 |

### 4.3 歌词时间线 + 人声活动检测融合

Scopify 已具备成熟的网易云 / QQ 音乐多格式歌词解析能力（逐行 / 逐字时间戳）。AutoMix 直接将这份高质量先验与信号层检测融合：

1. **歌词先验映射**：将渲染层同步过来的已解析歌词行（排除纯制作信息头，如作词/作曲/编曲元信息）映射为布尔与软过渡置信度区间，明确标注「有唱词段」与「前奏/间奏/尾奏无人声空窗」。
2. **DSP 人声频段检测**：在纯 DSP 分析阶段计算 300 Hz–3.4 kHz 语音频段相对总能量的占比、谱平坦度与瞬态特征，生成与 100 ms 帧网格对齐的人声概率曲线（用于捕捉吟唱、和声以及无歌词曲目）。
3. **可选 UVR 曲线覆盖（P2.5）**：若用户安装了可选的 `UVR MDX-Net` 模型，仅离线提取人声活动概率时间线曲线写入 `TrackAnalysis`，替代基础 DSP 频段估算（不输出或实时混音 4 轨分轨音频）。
4. **融合与冲突规避**：曲尾唱词未结束时提高交接惩罚，优先将切出点推迟到最后一句唱词结束后的呼吸/延音区间；若下一曲开篇即为主歌人声，则自动缩短重叠时长或切换至 `FilterCut` / `ReverbTail` / `Gapless`。

### 4.4 13 维音乐性多候选评分（`MixScore`）与形态映射

规划器在当前曲尾可用窗口与下一曲头可用窗口内生成多组候选「出点 × 入点」配对，在 **13 个音乐性维度** 上计算加权综合分 `MixScore`，并减去基于近期过渡历史的**防重复惩罚（Anti-Repetition Penalty）**，防止连续多首歌机械重复同一种转场形态：

| 编号 | 评分维度（`MixScore`） | 评估内容 |
| --- | --- | --- |
| 1 | **拍速兼容性（Tempo Compatibility）** | 比较尾段与头段 `TempoRuns` 的 BPM 差值及半倍/倍速关系 |
| 2 | **拍速稳定性（Tempo Stability）** | 双方锚点所在 `TempoRuns` 的节奏方差与节拍置信度 |
| 3 | **调性亲和度（Harmonic / Camelot）** | 基于调性与 Camelot 轮盘距离评估和声冲突风险 |
| 4 | **节拍/重拍相位对齐（Beat/Downbeat Grid）** | 候选点是否落在可靠强拍或 4/8 小节乐句边界 |
| 5 | **人声冲突规避（Vocal Clash Avoidance）** | 基于歌词 + DSP/UVR 融合曲线量化重叠窗内双人声重叠占比 |
| 6 | **尾音类型适配（MixEnding Match）** | `Hard` / `RingOut` / `FadeOut` 与候选过渡技术的结构匹配度 |
| 7 | **能量连续性（Energy Continuity）** | 曲尾退场能量与曲头入场能量的平滑程度，避免骤降或炸响 |
| 8 | **响度差可控性（Loudness Match）** | 双方过渡窗口响度差及所需增益补偿幅度 |
| 9 | **乐句与段落边界（Section Boundary）** | 出点是否贴近尾奏/段落收束，入点是否避开主歌半句切入 |
| 10 | **频谱亮度衔接（Spectral Balance）** | 高低频质心差异，评估是否需要 `Biquad` 扫频滤除低频拥堵 |
| 11 | **过渡时长适宜度（Duration Fit）** | 重叠时长是否落在对应曲风与拍速下的自然区间 |
| 12 | **动态与起振形态（Onset / Attack Profile）** | 评估曲头是柔和渐入还是鼓点突入，避免双冲击瞬态相撞 |
| 13 | **防重复多样性（Anti-Repetition Penalty）** | 对与最近若干次过渡相同的技术/形态施加衰减惩罚，鼓励听感变化 |

#### 4 种过渡技术 × 7 种过渡形态

| 过渡技术（4 种） | 对应过渡形态（7 种） | 适用场景与音频处理特征 |
| --- | --- | --- |
| **`Gapless`** | **`Gapless`** | 同专辑连续音轨、现场演出或 `Hard` 骤停接突入开篇，跳过静音拖尾后零间隙直连 |
| **`Crossfade`** | **`Crossfade`** | 拍速不可靠、无明显节拍或低能量环境/古典曲目，采用等功率曲线与 50 ms 安静窗寻点平滑淡化 |
| **`Crossfade`** | **`PlayOut`** | 曲尾属于 `FadeOut` 或长 `RingOut` 且节奏不适合叠加，尽量完整保留当前曲自然收尾后再接入下一曲 |
| **`BeatMix`** | **`BeatBlend`** | 双方 `TempoRuns` 稳定、拍速差可控且和声友好，对齐小节重拍并用 `MixGlide` 平滑拉齐 BPM 后融合过渡 |
| **`FilterCut`** | **`FilterBlend`** | 双方拍速接近但调性或低频密度易冲突，叠加 `Biquad` 高通/低通扫频让出中低频空间后交叉融合 |
| **`FilterCut`** | **`FilterBeats`** | 节奏清晰但拍速差较大或能量切换强烈，按节拍推进 `Biquad` 扫频并在强拍完成切换 |
| **`FilterCut`** | **`ReverbTail`** | 曲尾为 `Hard` 或能量突收且不宜硬叠下一曲，借助 16 通道 FDN 混响尾音自然延展余韵并托起下一曲开篇 |

### 4.5 Rust `TransitionSource` 实时 DSP 扩展（P2.2）

在 `repo/frontend/apps/desktop/native/audio-engine/src/dsp/` 与 `src/decoder/transition_source.rs` 中新增三项轻量级实时 DSP 节点。**所有滤波器系数、延迟线缓冲与工作数组必须在控制线程（`TransitionControl::queue`）预分配完成，实时音频回调保持零堆分配、零锁阻塞、零丢帧**：

1. **`Biquad` 扫频滤波器（`FilterCut` / `FilterBlend` / `FilterBeats`）**
   - 双声道独立二阶 IIR 状态，支持按过渡进度 `progress ∈ [0, 1]` 在音频帧边界平滑更新截止频率与 Q 值，执行高通（HPF，逐步掏空旧曲低频给新曲底鼓让位）与低通（LPF，柔和引入或收束高频）扫频。
   - 系数更新采用平滑插值并限制归一化截止频率在安全 Nyquist 区间内，杜绝扫频爆音与数值发散。
2. **16 通道 FDN 混响 / 回声尾音（`ReverbTail`）**
   - 16 路反馈延迟网络（Feedback Delay Network）搭配互素延迟长度、正交反馈矩阵（如 Hadamard 快速变换，零额外乘法开销）及高频阻尼滤波，用于承接旧曲尾声并自然衰减到新曲之中。
   - 全部延迟线环缓冲在控制线程按采样率一次性预分配，混响尾音结束后随 `RetiredSource` 交回控制线程释放。
3. **双轨 `MixGlide` 平滑变速与交接后 `RampBack`**
   - 替换过渡期内静态单一倍率跳转，在重叠窗口内以平滑曲线对旧曲（及可选对新曲起始段）执行小幅 BPM 牵引（`MixGlide`），对齐节拍相位。
   - 槽位换手完成进入下一曲独立播放后，若新曲在交接点带有临时变速偏移，按平滑 `RampBack` 包络在数拍或数秒内无感回归 `1.0×` 原始速度（依托既有保音调 `signalsmith-stretch` 链路）。

### 4.6 可选轻量 ONNX 增强（P2.5，严格按需）

完整 AutoMix 在零模型状态下即可正常运行全部 4 种技术与 7 种形态。P2.5 仅作为可选增强，在「设置 → AI 模型」提供按需下载与一键移除，并通过独立低优先级推理子进程运行、任务结束立即退出释放内存：

| 可选模型 | 职责边界 | 说明 |
| --- | --- | --- |
| **`Beat This!`** | 细化节拍与强拍网格，写入 `TrackAnalysis` | 提升复杂节奏、弱起拍与变拍曲目的 `BeatMix` / `FilterBeats` 对齐精度 |
| **`SKey`**（约 320 KB） | 音乐调性检测，写入 `TrackAnalysis` | 极小体积，提升 Camelot 和声评分准确性 |
| **`UVR MDX-Net`** | **仅提取人声活动时间线曲线写入 `TrackAnalysis`** | 不做实时 4 轨分轨播放，不常驻显存/内存，仅与歌词时间戳融合提升人声避让精度 |

> 当前 `repo/frontend/apps/desktop/electron/main/service/aiModels/manifest.ts` 仍保留旧版 Folia WGSL 模型清单（`htdemucs-wgsl.bin`、`beat_this-wgsl.bin`），将在 **P2.5** 中统一迁移为上述三个轻量可选 ONNX 模型并清理废弃 WGSL 引用。

### 4.7 渲染层状态机与零二次 `load()` 接管协议

`repo/frontend/apps/desktop/src/hooks/player/usePlaybackMediaSource.ts` 会在 `playbackLoadRevision` 或 `currentSongUrl` 变化时自动调用 `audioEngine.setRemoteSource(...)`（触发 `nativeAudio.load()`）。而原生引擎完成双槽位换手时，底层输出流**已经在播放下一曲**，若未区分来源将触发灾难性的二次 `load()`。

Phase 2 强制执行以下接管与取消不变量：

1. **`adoptTransitionSource` 零重载接管**：在 `nativeAudioEngineAdapter.ts` 新增 `adoptTransitionSource(sourceUrl, revision, metadata)`，同步更新 `currentSourceUrl`、`revision`、`activeLoadId` 与播放快照，绝不调用 `nativeAudio.load()` 或 `nativeAudio.stop()`。
2. **`sourceChangeMode = "adopt-transition"`**：当主进程上报 `transitionChanged` 且 `active === true` 匹配当前 `preparedId` 时，推进逻辑曲目、歌词加载、历史 / Scrobble 与 MediaSession，并同步对齐 `mediaSourceLoadRevisionRef.current = playbackLoadRevision`，跳过 `setRemoteSource(...)`。
3. **抢占与取消**：手动切歌、拖动进度（`seek`）、队列变更导致下一曲改变、切换单曲循环、调整倍速（`speed !== 1.0`）或升降调（`pitch !== 0`）、切换音频设备 / `reinitOutput` / 停止，以及长时间暂停时，必须立即 `AbortController.abort()` 并调用 `cancelPrepared(id)` 释放租约。

---

## 5. 跨进程契约、目录布局与配置

### 5.1 目标目录布局

```text
repo/frontend/apps/desktop/
├── native/
│   └── audio-engine/                              # Phase 1 底座保留 + P2.2 DSP 扩展
│       └── src/
│           ├── decoder/transition_source.rs       # （扩展 P2.2）接入 Biquad / FDN / MixGlide + RampBack
│           ├── dsp/
│           │   ├── sweep_filter.rs                # （规划新增 P2.2）零分配双声道 Biquad 扫频滤波器
│           │   ├── fdn_reverb.rs                  # （规划新增 P2.2）预分配 16 通道 FDN 混响尾音
│           │   └── mix_glide.rs                   # （规划新增 P2.2）双轨 MixGlide 与交接后 RampBack
│           └── bindings/player/                   # （扩展 P2.2）暴露 DSP 过渡计划字段与边界校验
├── shared/contract/
│   ├── nativeAudio.ts                             # （扩展 P2.1/P2.2）过渡指令、事件与 DSP 计划契约
│   ├── automix.ts                                 # （规划新增 P2.3）TrackAnalysis、MixScore、技术与形态契约
│   ├── cache.ts                                   # （扩展 P2.1/P2.3）启用 songs 桶限额与 automix-profile 类别
│   ├── bridge.ts                                  # （扩展 P2.1/P2.4）暴露过渡接口与 automix 能力
│   └── aiModels.ts                                # （迁移 P2.5）可选轻量 ONNX 清单（Beat This! / SKey / UVR 曲线）
├── electron/main/
│   ├── ipc/
│   │   ├── nativeAudio.ts                         # （扩展 P2.1）转发预载、过渡与尾音分析接口/事件
│   │   └── automix.ts                             # （规划新增 P2.4）配置同步、歌词时间线传入、前瞻与状态 IPC
│   └── service/
│       ├── aiModels/                              # （迁移 P2.5）按需下载 Beat This! / SKey / UVR 曲线模型
│       └── audio/
│           ├── native/index.ts                    # （扩展 P2.1/P2.2）封装过渡控制与 transition-changed 映射
│           └── automix/                           # （规划新增 P2.1–P2.4）HyPlayer 风格主进程编排与纯 DSP 分析
│               ├── preloadCache.ts                # （P2.1）songs 桶预缓存、Header 透传与 pin 租约
│               ├── trackAnalysis.ts               # （P2.3）全曲分析（BPM/TempoRuns/Sections/Key/MixEnding/能量）
│               ├── profileStore.ts                # （P2.3）CacheHost kv_cache（playback:automix-profile）持久化
│               ├── vocalFusion.ts                 # （P2.3）歌词时间戳 + DSP 人声带能量 / 可选 UVR 曲线融合
│               ├── mixScore.ts                    # （P2.3）13 维评分器 + 防重复惩罚（4 技术 / 7 形态）
│               ├── index.ts                       # （P2.4）AutoMixService 生命周期、调度与抢占取消
│               └── optionalWorker.ts              # （P2.5）可选轻量 ONNX 子进程调用封装
└── src/
    ├── store/module/automix.ts                    # （规划新增 P2.4）模式、偏好与状态 store
    ├── hooks/player/useAutoMixTransition.ts       # （规划新增 P2.1/P2.4）前瞻触发、歌词同步与 adopt-transition 接管
    └── lib/player/adapters/nativeAudioEngineAdapter.ts  # （扩展 P2.1）adoptTransitionSource
```

### 5.2 配置项（`config/app.config.default.yml`）

```yaml
cache:
  songs:
    maxSizeMB: 1024 # 预缓存音频文件桶 LRU 上限

automix:
  mode: automix # off | gapless | crossfade | automix
  crossfadePreference: balanced # conservative | balanced | eager
  allowZeroModelFallback: true # 纯 DSP 默认完整运行，保持字段向后兼容
```

---

## 6. 分阶段实施计划（P2.1 – P2.5）

### P2.1 — 本地预缓存 + 原生过渡 IPC + 零二次 `load()` 接管（进行中，完整保留）

- **目标**：激活 `CacheHost` `songs` 文件桶，打通 `prepareNext` / `cancelPrepared` / `transitionToPrepared` / `analyzeTail` / `transitionChanged` 跨进程链路与渲染层 `adoptTransitionSource` 无缝接管，让 Gapless 与 Crossfade 率先落地可听。
- **核心改动**：
  1. 在 `config/app.config.default.yml`、`shared/contract/config.ts` 与 `electron/main/service/cache/host.ts` 启用 `cache.songs.maxSizeMB`（默认 `1024 MB`）与 `automix` 基础配置。
  2. 实现 `electron/main/service/audio/automix/preloadCache.ts`（`pin`/`unpin` 租约、请求头透传、`AbortSignal` 与本地路径解析）。
  3. 扩展 `shared/contract/nativeAudio.ts`、`native/index.ts`、`ipc/nativeAudio.ts`、`preload/index.ts` 与 `src/lib/runtime/`，完整打通过渡控制与 `transition-changed` 事件（脱敏 URL 与绝对路径）。
  4. 在 `nativeAudioEngineAdapter.ts`、`usePlayerStore`、`usePlaybackMediaSource.ts` 与 `useAutoMixTransition.ts` 落地 `"adopt-transition"` 零重载接管及全场景取消逻辑。
- **交付验收**：
  - 单元测试覆盖 `preloadCache` 与 `nativeAudioEngineAdapter`（无二次 `load()` 断言）以及增量 `typecheck` 通过。
  - Electron Layer-1 双 WAV 测试（`volume = 0`）验证 Gapless、Crossfade 事件与 Seek 取消安全。

### P2.2 — Rust `TransitionSource` 实时过渡 DSP 扩展

- **目标**：在不破坏单流无锁零分配音频回调的前提下，为 `native/audio-engine` 补充 HyPlayer 风格核心过渡 DSP 与对应 NAPI 计划契约。
- **依赖**：Phase 1（已完成）；可与 P2.1 并行或紧随合入。
- **核心改动**：
  1. 在 `native/audio-engine/src/dsp/` 新增 `sweep_filter.rs`（双声道 `Biquad` HPF/LPF 扫频）、`fdn_reverb.rs`（预分配 16 通道 FDN 混响尾音）与 `mix_glide.rs`（双轨 `MixGlide` 平滑变速与交接后 `RampBack` 回归）。
  2. 在 `src/decoder/transition_source.rs` 集成上述 DSP 状态（全部在 `TransitionControl::queue` 控制线程预分配，通过 `RetiredSource` 回收）。
  3. 扩展 `src/bindings/player/types.rs` 与 `src/player/crossfade.rs` 计划参数与严格边界校验，保持对 P2.1 Gapless / Crossfade 调用向后兼容。
- **交付验收**：
  - 编写并运行 Rust 单元测试，覆盖 `Biquad` 频响与扫频连续性、16 通道 FDN 稳定性/衰减收敛、`MixGlide` + `RampBack` 速率回归与音频回调无异常峰值/NaN。

### P2.3 — 纯 DSP 全曲 `TrackAnalysis`、SQLite 持久化与 13 维 `MixScore` 规划器

- **目标**：构建开箱即用、零模型依赖的全曲分析引擎、持久缓存层、歌词人声融合器与 13 维多候选评分规划器。
- **依赖**：P2.1（缓存与基础分析契约）、P2.2（DSP 计划形态定义）。
- **核心改动**：
  1. 在 `shared/contract/automix.ts` 定义 `TrackAnalysis`、`TempoRun`、`Section`、`MixEnding`（`Hard` / `RingOut` / `FadeOut`）、`MixTechnique`（4 种）、`MixForm`（7 种）、`MixScoreBreakdown`（13 维）与过渡计划契约。
  2. 在 `shared/contract/cache.ts` 与 `kvStore.ts` 注册 `playback:automix-profile` 类别，实现 `profileStore.ts` 读写、版本失效与统计清理联动。
  3. 实现 `trackAnalysis.ts`（BPM 与节拍网格、`TempoRuns`、`Sections`、chroma/Camelot 调性、`MixEnding`、响度能量与有效边界）与 `vocalFusion.ts`（歌词时间戳 + DSP 人声频段能量融合）。
  4. 实现 `mixScore.ts`：多候选「出点 × 入点」笛卡尔评估、13 维评分与近期过渡历史防重复惩罚，输出 4 种技术 / 7 种形态的可执行过渡计划。
- **交付验收**：
  - Vitest 单元测试覆盖 `TempoRuns`、`MixEnding` 三类分类、歌词人声避让、13 维 `MixScore` 边界、防重复惩罚生效以及 7 种过渡形态映射。

### P2.4 — 主进程 `AutoMixService` 编排、设置页与 Folia 舞台状态 UI

- **目标**：完成主进程端到端编排闭环与轻量、克制的 UI 控制和状态反馈，完全由主进程事件驱动。
- **依赖**：P2.1、P2.2、P2.3。
- **核心改动**：
  1. 实现 `electron/main/service/audio/automix/index.ts` 与 `electron/main/ipc/automix.ts`，串联预缓存、持久分析读取、歌词时间戳注入、13 维规划、防重复历史记录、抢占取消与 `TransitionSource` 提交。
  2. 新增 `src/store/module/automix.ts` 持久化用户配置，接入「设置 → 音频 / 播放」模式切换与 Crossfade 偏好控制。
  3. 在 Folia 沉浸舞台增加轻量切换入口与基于原生 `transition-changed` 的过渡状态指示器（展示当前生效技术/形态与触发原因）。
  4. 同步补齐 `zh-CN` / `zh-TW` / `en-US` 多语言文案并重新生成 `src/types/i18n/resources.generated.d.ts`。
- **交付验收**：
  - 切换模式与偏好即时生效且重启持久化；真机播放可观测到不同曲对触发不同过渡形态且无二次 `load()`。
  - `x18n check --strict` 与受影响工作区增量 `typecheck` 零错误。

### P2.5 — 可选轻量 ONNX 增强（`Beat This!` / `SKey` / `UVR MDX-Net` 人声曲线）

- **目标**：在不影响默认零模型完整体验的前提下，提供按需安装、完即退出的轻量模型增强能力，进一步提升节拍网格、调性与人声避让准确度。
- **依赖**：P2.3、P2.4。
- **核心改动**：
  1. 迁移 `shared/contract/aiModels.ts` 与 `electron/main/service/aiModels/manifest.ts`：移除旧版 Folia WGSL 清单（`htdemucs-wgsl.bin`、`beat_this-wgsl.bin`），替换为 `Beat This!`、`SKey`（~320 KB）与 `UVR MDX-Net`（仅输出人声活动曲线）的按需下载、SHA-256 校验与清理逻辑。
  2. 实现 `optionalWorker.ts` 轻量低优先级子进程宿主（任务完成立即退出释放全部物理内存，超时或 `AbortSignal` 强杀并清理临时文件）。
  3. 将可选增强结果回填至 `kv_cache`（`playback:automix-profile`）的对应字段，不改动实时音频输出路径，不引入四轨实时分离。
- **交付验收**：
  - 未安装任何模型时 AutoMix 100% 正常运作；按需安装单个或多个模型后 `TrackAnalysis` 精度标记更新且分析结束后无常驻推理进程或残留临时文件。

---

## 7. 测试验证与风险控制

### 7.1 分层测试矩阵

| 验证层级 | 核心验证项 | 约束 |
| --- | --- | --- |
| **Rust 单元测试（P2.2）** | `Biquad` HPF/LPF 扫频响应与无爆音连续性、16 通道 FDN 衰减与稳定性、`MixGlide` + `RampBack` 速率回归曲线、控制线程边界校验与无 NaN/无限值保证 | `cargo test` 小范围覆盖新增 DSP 模块 |
| **Vitest 单元测试（P2.1 / P2.3）** | `preloadCache`（并发去重/租约保护/Header 透传）、`nativeAudioEngineAdapter`（`adoptTransitionSource` 零二次 `load()`）、`trackAnalysis`、`vocalFusion`、`mixScore`（13 维评分与防重复惩罚、7 种形态映射）、`profileStore` | 纯逻辑针对性执行 |
| **Electron Layer-1 真实 ABI 测试** | 双本地 WAV 文件（**强制 `volume = 0`**）验证 Gapless、Crossfade、`FilterCut`/`ReverbTail`/`BeatMix` 计划执行、Seek/调速取消与 `transitionChanged` 顺序 | 禁止向设备输出测试音 |
| **真机听感回归** | 网易云 / QQ 音乐在线流切歌、大码率 FLAC 未及时缓存降级、同专辑连播 Gapless、硬收尾曲目 `ReverbTail`、高冲突曲对 `FilterBlend`/`FilterBeats`、调速/变调自动跳过、歌词人声避让 | 覆盖多种曲风与网络条件 |

### 7.2 关键风险与应对

| 风险 | 影响 | 应对措施 |
| --- | --- | --- |
| **实时音频回调引入延迟或抖动** | 过渡瞬间出现爆音、断音或 drop | 全部 `Biquad` / 16 通道 FDN / `MixGlide` 缓冲区必须在控制线程预分配；回调内零分配、零锁、零日志 |
| **CDN 防盗链请求头缺失** | 网易云 / QQ 音乐预缓存返回 403 | 在 `preloadCache` 与下载通道统一透传 `Referer` / `User-Agent` / `Cookie` |
| **大码率无损文件未在曲尾前落盘完成** | 错过 30–40 s 规划窗口 | 按缓存进度自适应放弃本次 `prepareNext` 与复杂混音，交由原生引擎常规曲终接续，不阻塞播放 |
| **逻辑切歌与歌词 / Scrobble 竞态** | 误触发二次 `load()`、歌词错位或重复上报 | 严格通过 `adoptTransitionSource` + `"adopt-transition"` 单一路径，并绑定 `preparedId` 与 `playbackLoadRevision` 校验 |
| **算法迭代导致旧缓存字段不兼容** | 读取到过时 `TrackAnalysis` 造成异常规划 | `kv_cache` 键显式携带版本前缀（如 `automix-profile:v1:`），并做反序列化结构校验，失败即丢弃重算 |
| **可选 ONNX 子进程异常或驻留内存** | 影响主进程稳定性或额外占用数百 MB 内存 | 推理隔离在短生命周期低优先级子进程，任务完成即退出；失败自动回退纯 DSP 分析结果 |
