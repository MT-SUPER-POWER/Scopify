import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  AUTOMIX_ANALYSIS_SCHEMA_VERSION,
  AUTOMIX_PROFILE_KEY_PREFIX,
  type TrackAnalysis,
} from "@shared/contract/automix";
import { createCacheHost, type CacheHost, type CacheHostConfig } from "@main/service/cache/host";
import {
  buildAutoMixProfileKey,
  createAutoMixProfileStore,
  isValidTrackAnalysis,
} from "@main/service/audio/automix/profileStore";

function makeProfile(trackKey: string, overrides: Partial<TrackAnalysis> = {}): TrackAnalysis {
  return {
    schemaVersion: AUTOMIX_ANALYSIS_SCHEMA_VERSION,
    trackKey,
    analyzedAt: 1700000000000,
    durationSec: 180,
    firstAudibleSec: 0.2,
    lastAudibleSec: 177.5,
    trailingSilenceSec: 2.5,
    frameMs: 100,
    bpm: 124,
    bpmConfidence: 0.88,
    beatsSec: [0.5, 0.984, 1.468],
    downbeatsSec: [0.5],
    tempoRuns: [{ startSec: 4, endSec: 170, bpm: 124, stability: 0.94, confidence: 0.86 }],
    sections: [
      { kind: "intro", startSec: 0, endSec: 16, energy: 0.2, novelty: 0 },
      { kind: "outro", startSec: 160, endSec: 180, energy: 0.18, novelty: 0.8 },
    ],
    key: {
      pitchClass: "A",
      mode: "minor",
      camelot: "8A",
      confidence: 0.82,
      chroma: [0.3, 0, 0.1, 0, 0.4, 0.1, 0, 0.2, 0, 0.8, 0, 0.1],
    },
    ending: {
      kind: "ring-out",
      confidence: 0.78,
      tailSlopeDbPerSec: -2.4,
      decayDurationSec: 3.1,
      trailingSilenceSec: 2.5,
    },
    loudness: {
      integratedRms: 0.22,
      integratedDb: -13.15,
      headRms: 0.12,
      tailRms: 0.08,
      dynamicRangeDb: 9.4,
      peakRms: 0.56,
    },
    energyCurve: [0.1, 0.2, 0.3],
    onsetCurve: [0, 0.8, 0.2],
    spectralCentroidNorm: [0.4, 0.5, 0.45],
    dspVocalCurve: [0, 0.4, 0.6],
    sources: { rhythm: "dsp", key: "dsp", vocal: "dsp" },
    ...overrides,
  };
}

describe("profileStore", () => {
  let base: string;
  let host: CacheHost;
  let now: number;

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "scopify-automix-profile-"));
    now = 1_000_000;
    const config: CacheHostConfig = {
      dir: "",
      page: { enabled: true, maxSizeMB: 1, ttlMinutes: 10, searchTtlMinutes: 2 },
      playback: {
        enabled: true,
        maxSizeMB: 4,
        maxEntries: 20,
        urlTtlMinutes: 5,
        lyricTtlMinutes: 10,
      },
    };
    host = createCacheHost({ config, defaultDir: join(base, "cache"), now: () => now });
  });

  afterEach(async () => {
    await host.dispose();
    await rm(base, { recursive: true, force: true });
  });

  it("persists and retrieves profiles under playback:automix-profile with versioned keys", () => {
    const store = createAutoMixProfileStore({ cacheHost: host });
    const profile = makeProfile("ncm:12345");

    expect(store.keyFor("ncm:12345")).toBe(`${AUTOMIX_PROFILE_KEY_PREFIX}ncm:12345`);
    expect(store.has("ncm:12345")).toBe(false);
    expect(store.set("ncm:12345", profile)).toBe(true);
    expect(store.has("ncm:12345")).toBe(true);
    expect(store.get("ncm:12345")).toEqual(profile);

    const stats = host.getStats();
    const category = stats.playback.categories.find((c) => c.category === "automix-profile");
    expect(category?.entryCount).toBe(1);

    store.delete("ncm:12345");
    expect(store.get("ncm:12345")).toBeNull();
  });

  it("gracefully invalidates and deletes cached entries with mismatched schema versions", () => {
    const store = createAutoMixProfileStore({ cacheHost: host });
    const key = buildAutoMixProfileKey("ncm:legacy");
    const outdated = makeProfile("ncm:legacy", { schemaVersion: 0 });
    host.kv.setScoped("playback", key, outdated, 60_000, "automix-profile");

    expect(store.get("ncm:legacy")).toBeNull();
    // Entry must be cleaned up on read invalidation.
    expect(host.kv.getScoped("playback", key)).toBeNull();
  });

  it("rejects corrupted payloads and removes them on read", () => {
    const store = createAutoMixProfileStore({ cacheHost: host });
    const key = store.keyFor("ncm:corrupt");
    host.kv.setScoped(
      "playback",
      key,
      {
        schemaVersion: AUTOMIX_ANALYSIS_SCHEMA_VERSION,
        trackKey: "ncm:corrupt",
        key: { camelot: "99Z" },
      },
      60_000,
      "automix-profile",
    );

    expect(isValidTrackAnalysis({ schemaVersion: 1 })).toBe(false);
    expect(store.get("ncm:corrupt")).toBeNull();
    expect(host.kv.getScoped("playback", key)).toBeNull();
  });

  it("respects TTL expiration and rejects invalid writes", () => {
    const store = createAutoMixProfileStore({ cacheHost: host, defaultTtlMs: 5_000 });
    const profile = makeProfile("ncm:ttl");

    expect(store.set("ncm:ttl", profile, 0)).toBe(false);
    expect(store.set("ncm:ttl", makeProfile("ncm:ttl", { schemaVersion: 99 }))).toBe(false);
    expect(store.set("", profile)).toBe(false);

    expect(store.set("ncm:ttl", profile)).toBe(true);
    now += 4_999;
    expect(store.get("ncm:ttl")).toEqual(profile);
    now += 1;
    expect(store.get("ncm:ttl")).toBeNull();
  });

  it("preserves optional enhancers and VocalActivityCurve payloads while rejecting invalid entries", () => {
    const store = createAutoMixProfileStore({ cacheHost: host });
    const enhanced = makeProfile("ncm:enhanced", {
      enhancers: ["beat_this", "skey", "mdx_vocal"],
      uvrVocalCurve: { frameMs: 100, source: "uvr", values: [0.1, 0.8, 0.2] },
      sources: { rhythm: "beat-this", key: "skey", vocal: "uvr" },
    });

    expect(store.set("ncm:enhanced", enhanced)).toBe(true);
    expect(store.get("ncm:enhanced")).toEqual(enhanced);
    expect(
      isValidTrackAnalysis(
        makeProfile("ncm:bad", {
          enhancers: ["htdemucs" as unknown as "skey"],
        }),
      ),
    ).toBe(false);
  });
});
