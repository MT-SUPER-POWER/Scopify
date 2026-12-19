import { createHash } from "node:crypto";
import type { CacheListItemsResult } from "@shared/contract/cache";
import type { MotionCoverTrackQuery } from "@shared/contract/motionCover";
import type { SqliteDb } from "../cache/db";

const DAY_MS = 24 * 60 * 60 * 1000;

interface MotionCoverBlob {
  filename: string;
  filePath: string;
  sizeBytes: number;
}

/** 只依赖 CacheHost 中动态封面使用的能力，不持有可被 switchRoot 替换的连接。 */
export interface MotionCoverCacheHost {
  getDb(): SqliteDb;
  blobs: {
    get(
      bucket: "motion-covers",
      blobKey: string,
    ): MotionCoverBlob | null | Promise<MotionCoverBlob | null>;
    putFromStream(options: {
      bucket: "motion-covers";
      blobKey: string;
      filename: string;
      stream: NodeJS.ReadableStream | ReadableStream<Uint8Array>;
      contentType?: string | null;
      maxBytes?: number;
      signal?: AbortSignal;
      validateAudioOrVideoHead?: boolean;
    }): Promise<MotionCoverBlob>;
    invalidateByFilename(bucket: "motion-covers", filename: string): Promise<void>;
  };
  toCacheUrl(bucket: "motion-covers", filename: string): string;
  registerCategory(handler: {
    id: "motion-cover-map";
    kind: "db";
    location: string;
    stats(): { entryCount: number; sizeBytes: number };
    listItems?(offset: number, limit: number): CacheListItemsResult;
    deleteItem?(key: string): void | Promise<void>;
    clear(): void | Promise<void>;
  }): void;
}

interface Mapping {
  videoUrl: string | null;
  storefront: string | null;
}

// 常见歌名、艺人和版本用字。检索打分和本地指纹使用同一套归一化。
const simplified = new Map(
  `愛爱 樂乐 夢梦 風风 雲云 霧雾 時时 間间 歲岁 後后 來来 遠远 過过 從从 這这 裡里 裏里
   們们 與与 為为 還还 會会 無无 讓让 對对 開开 關关 見见 聽听 說说 話话 聲声 認认
   願愿 轉转 動动 態态 專专 輯辑 錄录 現现 場场 經经 續续 體体 簡简 語语 國国 華华
   臺台 灣湾 廣广 東东 亞亚 點点 線线 長长 發发 髮发 葉叶 藍蓝 綠绿 紅红 黃黄 燦灿
   倫伦 傑杰 陳陈 張张 劉刘 孫孙 楊杨 蘇苏 鄧邓 羅罗 謝谢 蕭萧 許许 偉伟 鄭郑 馬马
   學学 軒轩 韻韵 龍龙 鳳凤 飛飞 兒儿 媽妈 親亲 寶宝 溫温 擇择 淚泪 憶忆 戀恋 擁拥
   離离 傷伤 歸归 歡欢 緣缘 應应 題题 記记 變变 隻只 獨独 總总 終终 給给 結结
   寫写 畫画 詩诗 書书 電电 視视 節节 響响 單单 雙双 數数 萬万 億亿 幾几 兩两
   門门 車车 橋桥 鄉乡 鐘钟 燈灯 環环 陽阳 陰阴 島岛 闊阔 塵尘 樹树 櫻樱 鳥鸟
   榮荣 麗丽 剛刚 韋韦 蘭兰 齊齐 趙赵 懶懒 莊庄 薔蔷 蕩荡 魚鱼 鯨鲸 貓猫
   錯错 隱隐 課课 紙纸 顏颜 調调 進进 於于 該该 聖圣 選选 輕轻 產产
   頭头 邊边 區区 隊队 戰战 連连 滿满 僅仅 懷怀 擱搁 淺浅 捲卷 誰谁 試试 測测`
    .split(/\s+/)
    .map((pair) => [pair[0], pair[1]] as const),
);

export function normalizeMusicText(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]|【[^】]*】/gu, "")
    .replace(/[^\p{L}\p{M}\p{N}]/gu, "")
    .replace(/\p{Script=Han}/gu, (char) => simplified.get(char) ?? char);
}

export function buildTrackKey(query: MotionCoverTrackQuery): string {
  const title = normalizeMusicText(query.title);
  const artist = normalizeMusicText(query.artists[0] ?? "");
  const durationBucket = Math.round((query.durationMs ?? 0) / 5000);
  const fingerprint = createHash("sha1")
    .update(`${title}|${artist}|${durationBucket}`)
    .digest("hex");
  return `track:${fingerprint}`;
}

export function buildAlbumKey(album: string, artist: string): string | null {
  const name = normalizeMusicText(album);
  const primaryArtist = normalizeMusicText(artist);
  return name && primaryArtist ? `album:${name}|${primaryArtist}` : null;
}

export function buildCollectionKey(storefront: string, collectionId: number | string): string {
  return `collection:${storefront}:${collectionId}`;
}

function prepareStatements(db: SqliteDb) {
  db.exec(`CREATE TABLE IF NOT EXISTS motion_cover_map (
    lookup_key TEXT PRIMARY KEY,
    video_url TEXT,
    storefront TEXT,
    matched_at INTEGER NOT NULL
  )`);
  return {
    lookup: db.prepare(`SELECT video_url AS videoUrl, storefront, matched_at AS matchedAt
      FROM motion_cover_map WHERE lookup_key = ?`),
    upsert: db.prepare(`INSERT OR REPLACE INTO motion_cover_map
      (lookup_key, video_url, storefront, matched_at) VALUES (?, ?, ?, ?)`),
    stats: db.prepare(`SELECT COUNT(*) AS entryCount,
      COALESCE(SUM(length(CAST(lookup_key || COALESCE(video_url, '') ||
        COALESCE(storefront, '') AS BLOB))), 0) AS sizeBytes FROM motion_cover_map`),
    count: db.prepare("SELECT COUNT(*) AS totalCount FROM motion_cover_map"),
    list: db.prepare(`SELECT lookup_key AS lookupKey, video_url AS videoUrl, storefront,
      matched_at AS matchedAt,
      length(CAST(lookup_key || COALESCE(video_url, '') ||
        COALESCE(storefront, '') AS BLOB)) AS sizeBytes
      FROM motion_cover_map
      ORDER BY matched_at DESC, lookup_key ASC
      LIMIT ? OFFSET ?`),
    deleteOne: db.prepare("DELETE FROM motion_cover_map WHERE lookup_key = ?"),
    clear: db.prepare("DELETE FROM motion_cover_map"),
  };
}

export function createMotionCoverMapCache(host: MotionCoverCacheHost) {
  const connections = new WeakMap<SqliteDb, ReturnType<typeof prepareStatements>>();

  function statements(db = host.getDb()) {
    let prepared = connections.get(db);
    if (!prepared) {
      prepared = prepareStatements(db);
      connections.set(db, prepared);
    }
    return prepared;
  }

  statements();
  host.registerCategory({
    id: "motion-cover-map",
    kind: "db",
    location: "motion_cover_map",
    stats: () => statements().stats.get() as { entryCount: number; sizeBytes: number },
    listItems(offset: number, limit: number): CacheListItemsResult {
      const { totalCount } = statements().count.get() as { totalCount: number };
      const rows = statements().list.all(limit, offset) as {
        lookupKey: string;
        videoUrl: string | null;
        storefront: string | null;
        matchedAt: number;
        sizeBytes: number;
      }[];
      const items = rows.map((row) => ({
        key: row.lookupKey,
        sizeBytes: row.sizeBytes,
        createdAt: row.matchedAt,
        meta: row.videoUrl ? (row.storefront ? `matched:${row.storefront}` : "matched") : "missed",
      }));
      return {
        categoryId: "motion-cover-map",
        items,
        totalCount,
        hasMore: offset + items.length < totalCount,
      };
    },
    deleteItem(key: string) {
      statements().deleteOne.run(key);
    },
    clear() {
      statements().clear.run();
    },
  });

  function set(keys: readonly string[], value: Mapping, matchedAt = Date.now()) {
    const db = host.getDb();
    const insert = statements(db).upsert;
    db.transaction(() => {
      for (const key of keys) insert.run(key, value.videoUrl, value.storefront, matchedAt);
    });
  }

  function get(key: string, aliases: readonly string[] = []): Mapping | undefined {
    const row = statements().lookup.get(key) as (Mapping & { matchedAt: number }) | undefined;
    if (!row) return undefined;
    const ttl = (row.videoUrl === null ? 7 : 30) * DAY_MS;
    if (Date.now() >= row.matchedAt + ttl) return undefined;

    // 从专辑或 collection 回填曲目时保留原时间，避免每次命中都延长 TTL。
    if (aliases.length) set(aliases, row, row.matchedAt);
    return { videoUrl: row.videoUrl, storefront: row.storefront };
  }

  return { get, set };
}
