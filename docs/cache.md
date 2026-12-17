# 缓存与媒体存储架构

本文档记录 Scopify 桌面端的**统一缓存与媒体存储架构**，涵盖用户持久化数据隔离、`CacheHost` 单例底座（SQLite WAL + 异步文件分桶）、`scopify-cache://` 流式协议以及 **Apple Music + 网易云双源动态封面**的完整设计与运维约定。

---

## 1. 架构背景与演进目标

Scopify 已全面收敛为纯桌面 Electron 架构（`repo/frontend/apps/desktop/src/lib/runtime/adapters/` 下仅保留 `electron.ts`，`RuntimeKind` 为 `"desktop"`）。早期的 JSON 单文件缓存方案在性能、数据安全与媒体扩展性上存在显著短板，本架构针对以下 6 项问题进行了彻底重构：

1. **消除同步全盘 I/O 阻塞**：旧版 `pageCache.ts` 每次统计容量或淘汰都同步遍历与解析目录下全部 JSON 文件；现行架构全部收敛为 SQLite 索引聚合与异步文件 I/O，避免拖慢主进程事件循环。
2. **主进程单例生命周期**：所有缓存与持久化能力收敛到随应用启动初始化、随 `shutdown` 优雅释放的主进程单例（`UserDataStore`、`CacheHost`、`MotionCoverService`），不再在每次 IPC 请求时重建存储实例。
3. **用户数据与可再生缓存隔离**：将手动匹配歌词、导入歌词与歌词源偏好（`lyric-match`、`imported-lyric`、`lyric-source`）彻底迁出缓存体系，落入独立库 `userData/data/user-data.db`，确保清理缓存或切换缓存目录永远安全（清理页不再需要不可恢复警告兜底）。
4. **二进制大文件缓存与流式媒体协议**：提供 `media_blobs` 统一索引、`blobStore` 异步原子写入管道及 `scopify-cache://` 自定义协议，原生支持 `<video>` / `<audio>` 的 HTTP Range 流式播放。
5. **真 LRU 淘汰与防写放大**：`kv_cache` 与 `media_blobs` 均在读命中时刷新访问时间戳（带 60 秒节流防写放大），并基于访问时间顺序执行批量 LRU 淘汰，避免退化为 FIFO。
6. **Stale-While-Error 容错回退**：对在线歌词等弱时效缓存保留过期记录而非读即删除，在离线或上游请求异常时自动回退最近一次可用缓存（并清理历史 Web / IndexedDB 冗余注释与抽象）。

---

## 2. 总体分层架构

架构将**用户持久化数据**彻底从缓存体系剥离，缓存底层按介质分为 **SQLite 结构化缓存/索引（`db`）** 与 **磁盘大文件分桶（`file`）**，统一由主进程单例 `CacheHost` 托管并接入 `core/index.ts` 与 `core/shutdown.ts` 生命周期。

```mermaid
flowchart TB
    subgraph Renderer["Renderer 渲染层 (React 19)"]
        RQ["React Query Persister · src/lib/query/persister.ts"]
        BizCache["页面与播放业务缓存 · pageCache / playbackCache"]
        LyricUser["用户歌词覆盖读写 · src/lib/storage/lyricOverrides.ts"]
        DynCoverUI["动态封面组件 · NowPlayingDynamicCover 等"]
        CacheUI["缓存与存储管理设置页 · setting/_panel/cache/"]
    end

    subgraph Bridge["契约与 IPC 桥接层"]
        Adapter["Runtime Adapter · src/lib/runtime/adapters/electron.ts"]
        Preload["Preload Bridge · electron/preload/index.ts"]
        Contract["Shared Contract 与 IPC · shared/contract/cache.ts 与 ipc/cache.ts"]
    end

    subgraph Main["Main 进程单例服务层 (core/index.ts 与 core/shutdown.ts)"]
        UserData["UserDataStore · 用户持久化数据（不进缓存清理桶）"]
        CacheHost["CacheHost 单例 · SQLite WAL 与 categoryHandlers 注册表"]
        Protocol["scopify-cache:// 协议处理器 · Range 流式转发与防逃逸"]
        MotionSvc["MotionCoverService · NCM + Apple Music 双源解析与下载"]
    end

    subgraph Storage["持久化与缓存存储介质层"]
        UserDB["userData/data/user-data.db · 用户歌词匹配与偏好"]
        CacheDB["{cacheDir}/cache.db · kv_cache / motion_cover_map / media_blobs"]
        MotionDir["{cacheDir}/motion-covers/ · 动态封面 fMP4（首期落地）"]
        ReservedDir["{cacheDir}/songs/ 与 covers/ · 音频与图片分桶（架构预留）"]
    end

    RQ --> BizCache
    BizCache --> Adapter
    LyricUser --> Adapter
    CacheUI --> Adapter
    DynCoverUI --> Adapter
    DynCoverUI -.->|"scopify-cache://motion-covers/..."| Protocol

    Adapter --> Preload
    Preload --> Contract
    Contract --> UserData
    Contract --> CacheHost
    Contract --> MotionSvc

    UserData --> UserDB
    CacheHost --> CacheDB
    CacheHost --> MotionDir
    CacheHost --> ReservedDir
    MotionSvc --> CacheHost
    Protocol --> CacheHost
    Protocol --> MotionDir
    Protocol --> ReservedDir
```

---

## 3. 存储引擎选型与数据归属划分

### 3.1 SQLite 引擎选型

Scopify 桌面端运行于 **Electron 45（内置 Node 24）**，本地验证当前 Node 环境已原生提供 `node:sqlite`（`DatabaseSync`、`StatementSync`）：

- **优先采用内置 `node:sqlite` + `PRAGMA journal_mode = WAL`**：零 C++ 原生插件编译，避免增加 `electron-builder` 跨平台（Windows x64/arm64、macOS universal）构建与 `asarUnpack` 维护成本。
- **薄驱动隔离层**：在 `electron/main/service/cache/db.ts` 封装统一的轻量数据库接口（初始化、WAL 开启、预编译语句与事务封装），业务代码不直接耦合具体驱动 API。已在 Electron 45（内置 Node 24）运行时与 Vitest 下验证通过；若未来特定平台运行时受限，仍可沿同一封装层切换至 `better-sqlite3`。
- **同步点查 vs 异步文件 I/O 边界**：开启 WAL 模式后，主进程对索引/KV 的点查、写入与 `SUM(size_bytes)` 聚合均为微秒到毫秒级，可安全通过预编译 SQL 执行；**所有大文件下载、流式写盘、删除与目录扫描必须全异步（`node:fs/promises` 与 `node:stream/promises`）**，严禁再在主进程使用阻塞式文件遍历。

### 3.2 三大介质与数据归属

| 介质类型 | 类别标识 | 物理存储位置 | 典型数据 | 清理 / 迁移行为 |
| --- | --- | --- | --- | --- |
| **`persistent`**（用户数据） | `user-lyric-overrides` | `userData/data/user-data.db` | 手动匹配歌词、导入歌词、歌词源选择 | **永不进缓存清理桶**；切换 `cache.dir` 时原地保留、不受影响 |
| **`db`**（数据库类缓存） | `page` | `<cacheDir>/cache.db` (`kv_cache`) | 歌单/专辑/歌手/每日推荐/搜索结果、React Query 持久化快照 | 可按分类或整桶清理；支持真 LRU 淘汰 |
| **`db`**（数据库类缓存） | `play-url` | `<cacheDir>/cache.db` (`kv_cache`) | 歌曲播放直链与 ReplayGain 缓存 | 可清理；短 TTL（默认 30 分钟） |
| **`db`**（数据库类缓存） | `online-lyric` | `<cacheDir>/cache.db` (`kv_cache`) | 在线歌词原文/翻译/逐字/罗马音 | 可清理；支持 **stale-while-error**（过期拉新失败时回退旧值） |
| **`db`**（数据库类缓存） | `motion-cover-map` | `<cacheDir>/cache.db` (`motion_cover_map`) | 曲目/专辑到 Apple Music 动封主列表映射（含未命中负缓存） | 与 `motion-covers` 联动清理，也可单独重置重新匹配 |
| **`file`**（大文件分桶） | `motion-covers` | `<cacheDir>/motion-covers/*.mp4` + `media_blobs` | Apple Music 动封 fMP4 视频文件 | **首期落地**；LRU 上限默认 300MB |
| **`file`**（大文件分桶） | `songs` / `covers` | `<cacheDir>/songs/`、`<cacheDir>/covers/` + `media_blobs` | 音频流本地缓存、封面缩略图缓存 | **架构预留**（统一注册于 `categoryHandlers` 与 `media_blobs`） |

---

## 4. SQLite Schema 与淘汰 / 容错策略

### 4.1 用户持久化库：`userData/data/user-data.db`

```sql
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS user_lyric_overrides (
  song_key         TEXT PRIMARY KEY,          -- 规范化曲目键（如 netease:123456）
  match_json       TEXT,                      -- 手动匹配歌词元信息 (LyricMatchOverride)
  imported_json    TEXT,                      -- 本地导入歌词内容 (ImportedLyricOverride)
  source_selection TEXT,                      -- 歌词源偏好 (LyricSourceSelection)
  updated_at       INTEGER NOT NULL           -- 最近更新时间戳 (ms)
);
```

### 4.2 缓存库：`<cacheDir>/cache.db`

```sql
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;

-- 1. 结构化 KV 缓存（替代旧 page/ 与 playback/ 下 JSON 单文件）
CREATE TABLE IF NOT EXISTS kv_cache (
  scope            TEXT NOT NULL,             -- "page" | "playback"
  cache_key        TEXT NOT NULL,
  category         TEXT NOT NULL,             -- album | artist | daily | playlist | search | play-url | online-lyric | other
  value_json       TEXT NOT NULL,
  size_bytes       INTEGER NOT NULL,          -- UTF-8 字节长度，供 O(1) 容量统计与 LRU
  created_at       INTEGER NOT NULL,
  expires_at       INTEGER NOT NULL,
  last_accessed_at INTEGER NOT NULL,
  PRIMARY KEY (scope, cache_key)
);

CREATE INDEX IF NOT EXISTS idx_kv_cache_lru
  ON kv_cache(scope, last_accessed_at ASC);

CREATE INDEX IF NOT EXISTS idx_kv_cache_category
  ON kv_cache(scope, category);

-- 2. 动态封面匹配映射缓存（含专辑级去重与未命中负缓存）
CREATE TABLE IF NOT EXISTS motion_cover_map (
  lookup_key  TEXT PRIMARY KEY,               -- track:<fp> | collection:<sf>:<id> | album:<normAlbum>|<normArtist>
  video_url   TEXT,                           -- AM 主 m3u8 地址；NULL 表示已确认无动态封面
  storefront  TEXT,                           -- 命中的区域（hk / tw / us）
  matched_at  INTEGER NOT NULL                -- 匹配时间戳 (ms)
);

-- 3. 二进制大文件统一索引（彻底消除统计/淘汰时的全目录 stat 扫描）
CREATE TABLE IF NOT EXISTS media_blobs (
  bucket       TEXT NOT NULL,                 -- "motion-covers" | "songs" | "covers"
  blob_key     TEXT NOT NULL,                 -- 逻辑键（如 sha1(videoUrl) 或曲目缓存键）
  filename     TEXT NOT NULL,                 -- 桶内相对文件名（如 a1b2c3d4e5.mp4）
  size_bytes   INTEGER NOT NULL,
  mime         TEXT,
  cached_at    INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL,
  PRIMARY KEY (bucket, blob_key),
  UNIQUE (bucket, filename)
);

CREATE INDEX IF NOT EXISTS idx_media_blobs_lru
  ON media_blobs(bucket, last_used_at ASC);
```

### 4.3 淘汰与容错核心规则

1. **真 LRU 刷新（带节流防写放大）**：
   - `kv_cache` 与 `media_blobs` 命中读取时刷新 `last_accessed_at` / `last_used_at`。
   - 为避免短时间内高频读取同一条缓存触发 SQLite 频繁写事务，设置**访问时间刷新阈值（默认 60 秒）**：仅当 `now - last_accessed_at >= 60_000` 时才执行 `UPDATE` 写盘。
2. **Stale-While-Error 容错回退（不立即物理删除过期项）**：
   - `kv_cache` 读取接口提供 `getScoped(scope, key)` 与 `getScopedWithStale(scope, key)` 两种模式：
     - 常规查询过期时返回 `null`（对于强时效如 `play-url` 可按需清理）；
     - 弱时效数据（如 `online-lyric`）即使过期也保留底层行记录，仅向上层返回 `{ value, fresh: false }`。上层重新请求上游成功则覆盖写入，**若上游失败或离线则回退使用过期缓存**，避免无词可看。
3. **基于 SQLite 索引的容量统计与真 LRU 批量淘汰**：
   - 统计容量直接执行 `SELECT category, COUNT(*), COALESCE(SUM(size_bytes), 0) FROM kv_cache WHERE scope = ? GROUP BY category` 与 `SELECT COALESCE(SUM(size_bytes), 0) FROM media_blobs WHERE bucket = ?`，无需遍历目录。
   - 写入后超限（超过 `maxSizeMB` 或 `maxEntries`）时，按 `last_accessed_at ASC` / `last_used_at ASC` 批量取最久未用批次淘汰；`media_blobs` 淘汰前先检查内存租约集合 `pinnedFilenames`，**跳过正在播放或预载中的文件**。
4. **动封映射三级去重与分级 TTL**：
   - 查曲目先查 `track:<fingerprint>`，未命中时再查 `album:<normAlbum>|<normArtist>`，匹配到 iTunes `collectionId` 时查 `collection:<storefront>:<collectionId>`；**仅当候选专辑归一化名称与曲目专辑名一致时才写回 `album:` 键**，防止单曲误匹配污染整张专辑。
   - 命中记录（`video_url IS NOT NULL`）TTL 为 **30 天**；确认无动态封面（`video_url IS NULL`）TTL 为 **7 天**；网络超时、HTTP 非 2xx 或专辑页 HTML 结构解析失败**直接抛错且不写 `NULL`**，避免临时故障被误记为 7 天无动封。

---

## 5. 自定义协议 `scopify-cache://` 设计

为使渲染层的 `<video>` / `<audio>` / `<img>` 能够直接流式读取主进程落盘的媒体缓存文件（并原生支持 Seek / HTTP Range），主进程注册统一的自定义协议 `scopify-cache://`。

- **Scheme 常量**：在 `electron/main/constants.ts` 定义 `export const CACHE_SCHEME = "scopify-cache";`，与现有 `RENDERER_SCHEME = "scopify"` 命名体系保持一致。
- **Privileged 注册（`app.whenReady()` 之前）**：在 `electron/main/core/index.ts` 调用 `protocol.registerSchemesAsPrivileged`：
  ```ts
  protocol.registerSchemesAsPrivileged([
    {
      scheme: CACHE_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        corsEnabled: true,
        supportFetchAPI: true,
        bypassCSP: true,
        stream: true,
      },
    },
  ]);
  ```
- **协议处理器挂载（`prepareApplication()` 内）**：调用 `protocol.handle(CACHE_SCHEME, cacheProtocolHandler)`。
- **URL 规范**：`scopify-cache://<bucket>/<filename>[?v=<rev>]`（例如 `scopify-cache://motion-covers/a1b2c3d4e5f67890abcd.mp4`）。查询参数 `?v=` 仅用于覆盖资源时刷新浏览器缓存，解析本地路径前先剥离。
- **路径安全与 Range 流式转发**：
  1. 校验 `<bucket>` 必须属于允许暴露的文件桶白名单（`motion-covers`、`songs`、`covers`），拒绝未授权子路径或 `cache.db` 本身；
  2. 使用 `path.resolve(rootDir, bucket, filename)` 解析绝对路径，严格校验前缀等于 `<rootDir>/<bucket>/`，彻底阻断 `../` 路径逃逸；
  3. 通过 Electron `net.fetch(pathToFileURL(resolvedPath).href, { headers: request.headers })` 转发本地文件响应，**原生支持 `Range` 分片请求与流式播放**，无需手写字节流切片。

---

## 6. 大文件写入、并发治理、自愈与目录切换

### 6.1 原子写入与防脏缓存

1. **临时文件原子落盘**：所有网络下载通过 `stream.pipeline` 写入 `<bucketDir>/<filename>.<uuid>.part`（带随机 UUID 后缀防止同专辑切歌并发写冲突），全部校验通过后再 `fs.rename` 为正式文件并写入 `media_blobs`。任何中途取消或报错在 `finally` 中异步清理 `.part` 文件。
2. **文件大小与脏响应拦截**：
   - 下载前检查 `Content-Length` 与流式写入累计字节数，超过分桶上限即中止（动态封面单文件上限 **20 MB**）。
   - 拦截 `text/html`、`application/json`、`application/xml`、`text/xml` 等常见代理错误页 MIME；落盘前抽检文件头首字节，拒绝 `<`、`{`、`[` 开头的伪装文本体。
   - 若播放过程中发生解码失败（`onError`），支持触发 `invalidate` 删除损坏文件与 `media_blobs` 记录。

### 6.2 并发控制与进程生命周期接入

- **并发去重与槽位限流**：`CacheHost` 的二进制下载器维护 `inFlight` Map（相同 `bucket + blob_key` 的并发请求复用同一个 Promise，仅在所有引用方都取消时才真正 `abort`）以及有界并发队列（如同时最多 2 个下载任务）。
- **租约保护（`pinnedFilenames`）**：正在播放或预载中的本地文件在内存持有租约，触发 LRU 淘汰时强制跳过，避免刚下完的文件立刻被自己挤掉。
- **启动与退出集成**：
  - 在 `electron/main/core/index.ts` 启动流程初始化 `UserDataStore` 与 `CacheHost` 单例，并在窗口就绪后**异步后台**执行 `cleanupOrphans()`，不阻塞首屏渲染。
  - 在 `electron/main/core/shutdown.ts` 的 `dispose` 回调中中止全部 `inFlight` 下载、等待收尾并安全关闭 `cache.db` 与 `user-data.db` 的 SQLite 连接（配合 WAL checkpoint），防止退出损坏库文件。

### 6.3 启动孤儿自愈（`cleanupOrphans`）

每次应用启动后异步扫描所有已注册的文件分桶，清理异常退出留下的脏状态：

1. 删除所有残留的 `*.part` 临时文件；
2. 对比磁盘文件列表与 `media_blobs` 表：磁盘存在但表里无记录的孤儿文件直接 `fs.unlink`；
3. 表里有记录但磁盘文件已丢失的死索引，从 `media_blobs` 删行，保证统计体积与磁盘真实占用一致。

### 6.4 安全目录切换（`switchRoot`）

为避免逐字节同步复制大文件导致界面卡顿，目录切换采用「**用户数据原地保留 + 空目录安全切换**」策略：

1. 沿用 `assertSafeCacheRoot(nextRoot)`，禁止将文件系统根目录或用户主目录设为缓存目录；
2. 校验目标目录必须**为空目录**（或尚不存在可安全创建的路径）；若非空则直接拒绝并提示用户，绝不覆盖用户自有文件；
3. 切换事务顺序：
   - 中止全部活跃二进制下载任务；
   - 关闭当前 `cache.db` 连接；
   - 异步清理旧受管缓存目录（`cache.db*` 及已注册的 `file` 桶子目录）；
   - 将新路径持久化写入 `config.cache.dir`；
   - 在新目录下初始化 `cache.db` 与各桶子目录，并刷新 `scopify-cache://` 协议读取的根路径。
4. 因用户手工歌词数据全部存放在 `userData/data/user-data.db`，切换缓存目录**零用户数据丢失风险**，且切换耗时恒定在毫秒级。

---

## 7. 首个落地业务：Apple Music + 网易云双源动态封面（`motionCover`）

### 7.1 源策略与配置项

- 提供 4 种动态封面模式（`MotionCoverSource`）：`off`（关闭）| `ncm`（仅网易云）| `am`（仅 Apple Music）| `amFirst`（AM 优先，默认/推荐）。
- 提供动态封面磁盘上限配置 `cache.motionCover.maxSizeMB`，默认 **300 MB**（设置页可选 `100 MB` / `300 MB` / `500 MB` / `1 GB`）。
- **无需独立后端**：Apple Music 动态封面全部基于公开页面与 iTunes Search 接口在 Electron 主进程完成；所有外网请求统一使用 Electron `net.fetch`，自动继承 `electron/main/utils/proxy.ts` 应用的系统或自定义代理。

### 7.2 主进程解析与双源调度流程

```mermaid
flowchart TD
    Start["Renderer 请求解析曲目动态封面 · track + sourceMode"] --> Gate{"sourceMode 为 off 或缺少歌名歌手?"}
    Gate -->|"是"| RetNull["返回 null"]
    Gate -->|"否"| AbortPrev["若切歌: AbortController 中止旧曲目 AM 任务"]
    AbortPrev --> Mode{"sourceMode 分支"}

    Mode -->|"ncm"| NcmOnly["调网易云 /song/dynamic/cover · 不落盘直返 mp4 URL"]
    Mode -->|"am"| AmResolve["resolveAm(track)"]
    Mode -->|"amFirst"| AmHit{"AM 本地缓存已命中? (motion_cover_map + media_blobs)"}

    AmHit -->|"命中"| HitUrl["刷 last_used_at，秒返 scopify-cache://"]
    AmHit -->|"未命中"| Parallel["后台启动 resolveAm(track) 并同时请求 NCM 动态封面"]
    Parallel --> NcmOk{"NCM 返回有效 URL?"}
    NcmOk -->|"是"| RetNcm["立即播放 NCM 在线流（AM 后台下完供下次，不中途切流）"]
    NcmOk -->|"否"| WaitAm["等待后台 resolveAm 完成并返回 scopify-cache://"]

    subgraph AmPipeline["AM 无鉴权解析与落盘管道 · resolveAm"]
        S1["1. 查 motion_cover_map 三级缓存：track / album / collection"]
        S2["2. 串行限流队列 (3s 间隔) 调 iTunes Search (hk/tw/us) 选 collectionId"]
        S3["3. net.fetch 抓公开专辑页，解 serialized-server-data 取主 m3u8"]
        S4["4. 选短边 >= 768px 最小 avc1 变体，提取 EXT-X-MAP 单文件 fMP4"]
        S5["5. 流式写 .part (<= 20MB) -> rename 为 sha1.mp4 并入库 media_blobs"]
        S1 --> S2 --> S3 --> S4 --> S5
    end

    AmResolve --> AmPipeline
```

关键工程细节：

- **iTunes Search 限流队列**：接口限流约 20 次/分钟，主进程维护串行排队 + 最小 **3 秒**间隔。切歌时已 `abort` 的旧任务出队瞬间立即抛出 `AbortError`，**不占用限流等待时间**。
- **简繁归一化**：港澳台商店返回繁体元数据，匹配前统一做简繁归一化（可引入轻量化转换或基于现有文本工具扩展），再比对歌名、歌手、专辑与时长差异，确保跨区命中率。
- **专辑级共享文件**：Apple Music 的动态封面绑定在专辑维度，落盘文件名取 `sha1(masterM3u8Url).slice(0, 20).mp4`，同一张专辑下的不同曲目自动共用同一个本地视频文件与 `media_blobs` 条目。
- **NCM 多字段兼容**：主进程 `electron/main/service/motionCover/netease.ts` 按 `videoPlayUrl` → `dynamicCoverVideoUrl` → `playUrl` 优先级探测并校验合法 `http(s)` 播放地址。

### 7.3 渲染层播放与内存生命周期

通用底层组件 `src/components/shared/MotionCoverVideo.tsx` 负责媒体播放、门控与解码器资源回收，由 `src/components/nowPlaying/NowPlayingDynamicCover.tsx` 接入主进程 `runtime.motionCover` 并挂载于网易云 `NowPlayingHero.tsx` 与 QQ 等其他平台 `NowPlayingProviderCard.tsx`（后续全屏播放/沉浸视图可直接复用同一组件）：

1. **先静后动 + 平滑淡入**：底图始终先渲染静态封面；`NowPlayingDynamicCover` 通过 TanStack Query（`networkMode: "always"`、`gcTime: 0`）调用 `runtime.motionCover.resolve(query)`，拿到地址后挂载 `<video>` 并等待 `onLoadedData` 首帧就绪后淡入（遵循 `motion-reduce:hidden`）。
2. **5 秒超时与报错自动回退**：`<video>` 挂载后启动 5 秒超时定时器，超时未出帧或触发 `onError` 则静默卸载回退静态封面；若失效地址为 `scopify-cache://...`，在 `onError` 时自动回调 `runtime.motionCover.invalidate(url)` 删除损坏的本地缓存。
3. **严格播放门控**：结合 `IntersectionObserver` 可见性探测与 `document.visibilitychange` / `window` `focus` / `blur` 监听，仅在 `isReady && !hasFailed && isVisible && inView && document.visibilityState === "visible" && document.hasFocus() && isPlaying` 同时满足时才播放；失焦、切至后台或滚出视口立即 `video.pause()`。
4. **卸载主动释放解码器**：利用 Electron 主进程已启用的 `ReleaseVideoSourceProviderIfNotInUse` 特性，并在 `MotionCoverVideo` 的 `useEffect` 清理阶段（切源或卸载时）显式执行：
   ```ts
   video.pause();
   video.removeAttribute("src");
   video.load();
   ```
   强制清空 Chromium 媒体管线缓冲与硬件解码器占用。

---

## 8. 模块目录、契约与配置

### 8.1 模块目录结构

```text
repo/frontend/apps/desktop/
├── config/
│   └── app.config.default.yml                     # 含 cache.{dir,page,playback,motionCover} 默认配置
├── electron/
│   ├── main/
│   │   ├── constants.ts                           # 导出 CACHE_SCHEME = "scopify-cache"
│   │   ├── core/
│   │   │   ├── index.ts                           # registerCacheProtocolScheme + 单例初始化 + protocol.handle
│   │   │   ├── serviceHost.ts                     # 将 cacheHost / userDataStore / motionCoverService 传入 IPC
│   │   │   └── shutdown.ts                        # 退出前中止下载 & 等待迁移 & 关闭 SQLite 连接
│   │   ├── ipc/
│   │   │   ├── bridge.ts                          # 声明 "cache" / "user-data" / "motion-cover" 能力
│   │   │   ├── cache.ts                           # 委托给 CacheHost 单例（stats / clear / switchRoot）
│   │   │   ├── configuration.ts                   # 配置保存时协调 cacheHost.switchRoot / updateConfig
│   │   │   ├── motionCover.ts                     # motion-cover:resolve / motion-cover:invalidate
│   │   │   └── userData.ts                        # user-data:* 歌词覆盖读写 IPC
│   │   └── service/
│   │       ├── userData/                          # 用户持久化服务（user-data.db）
│   │       │   ├── index.ts
│   │       │   └── legacyMigration.ts             # 首次启动将旧 playback/*.json 中用户歌词数据迁入
│   │       ├── cache/                             # 统一缓存宿主（CacheHost）
│   │       │   ├── db.ts                          # SQLite WAL 薄封装（node:sqlite）
│   │       │   ├── host.ts                        # CacheHost 单例、categoryHandlers 注册表、switchRoot
│   │       │   ├── kvStore.ts                     # kv_cache 读写、stale 回退与真 LRU 淘汰
│   │       │   ├── blobStore.ts                   # media_blobs 大文件原子写、LRU 与孤儿清理
│   │       │   └── protocol.ts                    # scopify-cache:// 请求处理与路径校验
│   │       └── motionCover/                       # 双源动态封面服务
│   │           ├── index.ts                       # 双源调度（off/ncm/am/amFirst）与并发/中止控制
│   │           ├── appleMusic.ts                  # iTunes Search 限流、专辑页解析、m3u8 & fMP4 提取
│   │           ├── netease.ts                     # 网易云动态封面解析与字段归一化
│   │           └── mapCache.ts                    # motion_cover_map 三级去重缓存访问
│   └── preload/
│       └── index.ts                               # 暴露 cache / userData / motionCover bridge
├── shared/
│   └── contract/
│       ├── bridge.ts                              # DesktopBridge v29 契约与能力列表
│       ├── cache.ts                               # 统一按 kind ("db" | "file") 与托管 ID 描述统计与清理
│       ├── config.ts                              # DesktopHostConfig.cache 含 motionCover 字段
│       ├── motionCover.ts                         # MotionCoverSource 与解析请求/结果契约
│       └── userData.ts                            # 用户歌词覆盖持久化契约与曲目键规范化
└── src/
    ├── lib/
    │   ├── cache/
    │   │   ├── pageCache.ts                       # page 作用域客户端封装
    │   │   ├── playbackCache.ts                   # play-url / replay-gain / online-lyric (含 stale)
    │   │   ├── cacheManagement.ts                 # 对接 statsAll / clearSelected / clearByKind / 目录切换
    │   │   ├── cacheSelection.ts                  # 基于 entries 统计选中条目与体积
    │   │   └── presentation.ts                    # 容量与分类本地化展示辅助
    │   ├── storage/
    │   │   └── lyricOverrides.ts                  # 封装 user-lyric-overrides（走 runtime.userData）
    │   ├── query/
    │   │   └── persister.ts                       # React Query 持久化至 pageCache
    │   └── runtime/
    │       ├── types.ts                           # WebRuntime 暴露 cache / userData / motionCover
    │       └── adapters/electron.ts               # Electron Bridge 适配器实现
    ├── components/
    │   ├── shared/
    │   │   └── MotionCoverVideo.tsx               # 通用动封媒体组件（超时/门控/解码释放）
    │   ├── nowPlaying/
    │   │   ├── NowPlayingDynamicCover.tsx         # 接入 runtime.motionCover
    │   │   ├── NowPlayingHero.tsx                 # 网易云曲目动态封面入口
    │   │   └── NowPlayingProviderCard.tsx         # QQ 等其他平台曲目动态封面入口
    │   └── settings/
    │       ├── StorageSettingsTab.tsx             # 目录安全切换与动封来源/上限设置
    │       └── CacheSummaryRow.tsx                # 单项占用汇总跳转
    └── routes/_dashboard/setting/_panel/cache/    # 按 file / db 分区展示与清理
```

### 8.2 配置与共享契约设计

`config/app.config.default.yml` 中的 `cache` 配置段：

```yaml
cache:
  dir: ""
  page:
    enabled: true
    maxSizeMB: 256
    ttlMinutes: 360
    searchTtlMinutes: 30
  playback:
    enabled: true
    maxSizeMB: 64
    maxEntries: 200
    urlTtlMinutes: 30
    lyricTtlMinutes: 1440
  motionCover:
    source: amFirst # off | ncm | am | amFirst
    maxSizeMB: 300
```

`shared/contract/cache.ts` 采用**注册表驱动的统一模型**，向上层同时暴露 `db` 与 `file` 两类缓存：

- `CacheMediaKind = "db" | "file"`、`CacheFileBucket = "motion-covers" | "songs" | "covers"`。
- `DesktopCacheStats` 返回 `rootDir`、`entries`（`CacheRegistryEntryStat[]`，每项含 `id`、`kind`、`entryCount`、`sizeBytes`、`location`）、`byKind`（按 `"db"` / `"file"` 汇总）以及兼容的 `page` / `playback` 作用域统计。
- `ClearDesktopCacheRequest` 支持三种清理请求：`{ scope, categories }`、`{ categories: CacheManagedCategoryId[] }` 以及 `{ kind: CacheMediaKind }`（按介质一键清空）。
- 缓存清理页（`CacheCleanupPage.tsx`）按 `file` / `db` 分区展示并允许分项或按介质清空；由于用户歌词覆盖数据已完全迁出缓存层，已彻底移除早期的不可恢复歌词警告特判。

---

## 9. 数据迁移、扩展接入与排障参考

### 9.1 历史数据自动迁移机制

旧版缓存若在 `<cacheDir>/playback/` 下留存用户手动歌词数据，会在应用启动时通过 `electron/main/service/userData/legacyMigration.ts` 自动完成无感抢救：

1. **幂等标记检查**：检查 `userData/data/.migrated-v2`；若已存在则直接跳过，正常 I/O 异常会阻断后续删除动作，防止数据丢失。
2. **异步扫描与抢救**：异步遍历 `<cacheDir>/playback/*.json`，识别 `lyric-match`、`imported-lyric`、`lyric-source` 三类记录，将历史数字 ID 经 `normalizeLegacyLyricSongKey` 统一规范为 `netease:<id>`（如已有更新的用户修改则按 `updatedAt` 保留最新值），并在单个 SQLite 事务内写入 `user_lyric_overrides`。
3. **写标记并清理旧目录**：事务提交成功后写入 `.migrated-v2`，随后异步删除旧版 `page/`、`playback/` 与 `music-pages/` 子目录（仅清理已知受管子目录，不触碰缓存根目录本身的其他文件）。
4. **退出事务保护**：`core/index.ts` 的 `disposeDataServices()` 会在关闭 `UserDataStore` 前 `await lyricMigration`，防止刚启动即退出时中断迁移事务。

### 9.2 新增缓存类别或文件分桶接入指南

如需在架构内新增一种 `db` 类别或 `file` 文件分桶（例如启用预留的 `songs` 音频缓存或 `covers` 封面缓存）：

1. **声明契约与上限**：
   - 若新增 KV 类别：更新 `shared/contract/cache.ts` 的 `PageCacheCategory` / `PlaybackCacheCategory` 与 `kvStore.ts` 的 `CACHE_CATEGORIES`；
   - 若新增独立数据库表或文件分桶：更新 `CacheManagedCategoryId` / `CACHE_FILE_BUCKETS`、`host.ts` 的限额策略与 `src/constants/cache.ts` 的 `CACHE_KIND_CATEGORIES`；
   - 若需额外清理联动或目录切换回调，在模块初始化时调用 `cacheHost.registerCategory({ id, kind, location, stats, clear, clearWith, onRootSwitched })`。
2. **文件写入必须走 `CacheHost.blobs`**：大二进制落盘统一调用 `blobs.putFromStream(...)`，以继承 `.part` 原子写、MIME/首字节脏数据拦截、并发去重、租约 `pin`/`unpin`、LRU 淘汰与启动孤儿清理；渲染层通过 `cacheHost.toCacheUrl(bucket, filename)` 生成 `scopify-cache://` URL。
3. **同步 UI 与多语言文案**：在 `src/lib/cache/presentation.ts` 补充分类展示名映射，在 `src/locales/{zh-CN,zh-TW,en-US}/settings.json` 同步添加 `cache.category.<id>`，并执行 `pnpm --filter @scopify/desktop run i18n:types` 重新生成类型定义。

### 9.3 运维与排障参考

| 检查项 | 位置 / 机制 | 排查要点 |
| --- | --- | --- |
| 用户歌词覆盖不随清缓存丢失 | `userData/data/user-data.db` (`user_lyric_overrides`) | 独立于 `cache.dir`，清理缓存或切换缓存目录时原地保留；旧版迁移标记位于 `userData/data/.migrated-v2` |
| 缓存总库与文件分桶 | `<cacheDir>/cache.db` 与 `<cacheDir>/<bucket>/` | `kv_cache` / `motion_cover_map` / `media_blobs` 共用 WAL 连接；启动后通过 `cacheHost.startBackgroundMaintenance()` 异步清孤儿文件与 `.part` |
| `scopify-cache://` 403 / 404 | `electron/main/service/cache/protocol.ts` | 仅放行白名单桶内平铺常规文件，拦截 `..`、符号链接与 `.part` 临时文件；缺失文件返回 `404` |
| Apple Music 动态封面未命中 | `motion_cover_map` + `electron/main/utils/proxy.ts` | 请求走 Electron `net.fetch` 继承系统/自定义代理；命中缓存 30 天、确认无动封 7 天，网络或页面解析异常不记负缓存；可清理 `motion-covers`（联动清空 `motion-cover-map`）强制重查 |
| 坏视频缓存自愈 | `MotionCoverVideo.tsx` -> `motion-cover:invalidate` | 当本地 `scopify-cache://motion-covers/*.mp4` 触发 `<video>` `onError` 时回退静态封面，并主动反删对应磁盘文件与 `media_blobs` 索引 |
| 切换缓存目录失败 | `CacheHost.switchRoot` | 目标目录必须为空（或尚不存在），且禁止选盘符根目录与用户主目录（否则返回 `notEmpty` / `unsafe`），切换失败会自动回滚恢复原目录连接 |
