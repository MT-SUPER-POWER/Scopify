import { describe, expect, it } from "vitest";
import { classifyPageQueryKey, extractQueryKeyPartsFromCacheKey } from "@/lib/cache/queryCategory";
import { getCacheDbGroupSelectionState, getCacheDbGroupSummary } from "@/lib/cache/cacheSelection";
import type { CacheRegistryEntryStat } from "@/types/cache/model";

describe("classifyPageQueryKey", () => {
  it("maps provider-prefixed and unprefixed keys to page cache categories", () => {
    expect(classifyPageQueryKey(["home", "banners"])).toBe("home");
    expect(classifyPageQueryKey(["netease", "album", "content", "123"])).toBe("album");
    expect(classifyPageQueryKey(["qq", "artist", "detail", "456"])).toBe("artist");
    expect(classifyPageQueryKey(["netease", "playlist", "content", "daily", "2026-12-19"])).toBe(
      "daily",
    );
    expect(classifyPageQueryKey(["netease", "playlist", "content", "playlist", "999", false])).toBe(
      "playlist",
    );
    expect(classifyPageQueryKey(["qq", "search", "overview", "rock"])).toBe("search");
    expect(classifyPageQueryKey(["library", "recent-songs", 1])).toBe("library");
    expect(classifyPageQueryKey(["netease", "library", "playlists", "summary", "1"])).toBe(
      "library",
    );
    expect(classifyPageQueryKey(["song", "chorus", 42])).toBe("other");
    expect(classifyPageQueryKey([])).toBe("other");
  });

  it("extracts array parts from tq: cache keys safely", () => {
    expect(extractQueryKeyPartsFromCacheKey('tq:["home","banners"]')).toEqual(["home", "banners"]);
    expect(extractQueryKeyPartsFromCacheKey("tq:{invalid")).toBeNull();
    expect(extractQueryKeyPartsFromCacheKey("album:123")).toBeNull();
  });
});

describe("cache db group selection helpers", () => {
  const entries: CacheRegistryEntryStat[] = [
    {
      id: "page:home",
      kind: "db",
      location: "kv_cache",
      entryCount: 2,
      sizeBytes: 200,
    },
    {
      id: "page:album",
      kind: "db",
      location: "kv_cache",
      entryCount: 3,
      sizeBytes: 300,
    },
    {
      id: "page:artist",
      kind: "db",
      location: "kv_cache",
      entryCount: 0,
      sizeBytes: 0,
    },
  ];

  it("computes tri-state selection and summary only over entries with data", () => {
    expect(getCacheDbGroupSummary("page", entries)).toEqual({ entryCount: 5, sizeBytes: 500 });
    expect(getCacheDbGroupSelectionState("page", new Set(["page:home"]), entries)).toEqual({
      checked: false,
      indeterminate: true,
    });
    expect(
      getCacheDbGroupSelectionState("page", new Set(["page:home", "page:album"]), entries),
    ).toEqual({
      checked: true,
      indeterminate: false,
    });
  });
});
