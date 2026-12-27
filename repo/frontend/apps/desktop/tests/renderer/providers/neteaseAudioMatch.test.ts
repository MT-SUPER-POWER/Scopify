import { describe, expect, it } from "vitest";

import { adaptNeteaseAudioMatchResponse } from "@/lib/providers/netease/adapters/audioMatch";
import { neteaseProvider } from "@/lib/providers/netease";
import { qqProvider } from "@/lib/providers/qq";

describe("NetEase audioMatch", () => {
  it("exposes search.audioMatch only on NetEase provider", () => {
    expect(neteaseProvider.capabilities.has("search.audioMatch")).toBe(true);
    expect(qqProvider.capabilities.has("search.audioMatch")).toBe(false);
  });

  it("adapts V1 and V2 song payloads and deduplicates by track id", () => {
    const candidates = adaptNeteaseAudioMatchResponse({
      code: 200,
      data: {
        result: [
          {
            startTime: 72_340.6,
            song: {
              id: 1001,
              name: "Song V1",
              duration: 210_000,
              artists: [{ id: 11, name: "Artist A" }],
              album: { id: 21, name: "Album A", picUrl: "https://example.com/a.jpg" },
              alias: ["Alias A"],
              mvid: 55,
            },
          },
          {
            startTime: 10_000,
            song: {
              id: 1001,
              name: "Song V1 Duplicate",
              dt: 210_000,
            },
          },
          {
            startTime: null,
            song: {
              id: 1002,
              name: "Song V2",
              dt: 185_000,
              ar: [{ id: 12, name: "Artist B" }],
              al: { id: 22, name: "Album B", coverUrl: "https://example.com/b.jpg" },
              alia: ["Alias B"],
              mv: 66,
            },
          },
        ],
      },
    });

    expect(candidates).toHaveLength(2);
    expect(candidates[0]).toMatchObject({
      startTimeMs: 72_341,
      track: {
        ref: { provider: "netease", kind: "track", id: "1001" },
        title: "Song V1",
        durationMs: 210_000,
        artists: [{ ref: { provider: "netease", kind: "artist", id: "11" }, name: "Artist A" }],
        album: {
          ref: { provider: "netease", kind: "album", id: "21" },
          title: "Album A",
          coverUrl: "https://example.com/a.jpg",
        },
        netease: { alia: ["Alias A"], mv: 55 },
      },
    });
    expect(candidates[1]).toMatchObject({
      startTimeMs: null,
      track: {
        ref: { provider: "netease", kind: "track", id: "1002" },
        title: "Song V2",
        durationMs: 185_000,
        artists: [{ ref: { provider: "netease", kind: "artist", id: "12" }, name: "Artist B" }],
        album: {
          ref: { provider: "netease", kind: "album", id: "22" },
          title: "Album B",
          coverUrl: "https://example.com/b.jpg",
        },
        netease: { alia: ["Alias B"], mv: 66 },
      },
    });
  });

  it("returns empty array for missing or empty results", () => {
    expect(adaptNeteaseAudioMatchResponse(null)).toEqual([]);
    expect(adaptNeteaseAudioMatchResponse({ code: 200, data: {} })).toEqual([]);
    expect(adaptNeteaseAudioMatchResponse({ code: 200, data: { result: [] } })).toEqual([]);
  });
});
