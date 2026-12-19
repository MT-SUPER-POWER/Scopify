import { beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "zustand";
import { createPlaybackQueue } from "@/lib/player/playbackQueue";
import { adaptNeteaseTrack } from "@/lib/providers/netease/adapters/track";
import type { PlayerTrack } from "@/types/player/model";
import { pruneSongDetail } from "@/types/song/api";

const song = (id: number) => adaptNeteaseTrack(pruneSongDetail({ id, name: `Song ${id}` }));
let requests = 0;
let nextSongs: PlayerTrack[] = [song(1), song(2), song(3)];
let fetchSongs = async (): Promise<PlayerTrack[]> => nextSongs;
let plays = 0;
const playbackQueue = createPlaybackQueue<PlayerTrack>(
  (tracks) => [...tracks],
  (track) => track.ref.id,
);
const player = create(() => ({
  playlistId: null as string | null,
  queue: [] as PlayerTrack[],
  queueIndex: 0,
  historyIndex: 0,
  historyStack: [] as number[],
  playbackSessionRevision: 0,
  removeQueueItem(index: number, playFollowingOnly?: boolean) {
    const state = player.getState();
    const { snapshot, effect } = playbackQueue.removeQueueItem(
      {
        ...state,
        isShuffle: false,
        originalQueue: state.queue,
        repeatMode: "off",
      },
      { currentTrack: state.queue[state.queueIndex] ?? null },
      index,
      playFollowingOnly,
    );
    if (effect.type === "play") plays++;
    player.setState({
      queue: snapshot.queue,
      queueIndex: snapshot.queueIndex,
      historyIndex: snapshot.historyIndex,
      historyStack: snapshot.historyStack,
    });
  },
  setShuffle() {},
  setRepeatMode() {},
  async playFromSong(_song: PlayerTrack, tracks: PlayerTrack[], source: string) {
    plays++;
    player.setState({ playlistId: source, queue: tracks, queueIndex: 0 });
  },
  appendQueueItems(tracks: PlayerTrack[]) {
    player.setState((state) => ({ queue: [...state.queue, ...tracks] }));
  },
}));

vi.doMock("@/store/module/player", () => ({ usePlayerStore: player }));
vi.doMock("@/store/module/i18n", () => ({
  useI18nStore: { getState: () => ({ locale: "zh-CN" }) },
}));
vi.doMock("@/store/module/provider", () => ({
  useActiveProviderStore: { getState: () => ({ activeProvider: "netease" }) },
}));
vi.doMock("@/lib/providers", () => ({
  getMusicProvider: () => ({
    getPersonalFmTracks: () => {
      requests++;
      return fetchSongs();
    },
  }),
}));

const { usePersonalFmStore: fm } = await import("@/store/module/personalFm");

beforeEach(() => {
  player.setState({ playlistId: null, queue: [], playbackSessionRevision: 0 });
  fm.setState({
    tracks: [],
    status: "idle",
    error: null,
    selection: { mode: "DEFAULT", scene: null },
  });
  requests = 0;
  plays = 0;
  nextSongs = [song(1), song(2), song(3)];
  fetchSongs = async () => nextSongs;
});

describe("personal FM page session", () => {
  it("waits for the first request, deduplicates concurrent entries, and then reuses the playlist", async () => {
    const response = Promise.withResolvers<Awaited<ReturnType<typeof fetchSongs>>>();
    fetchSongs = () => response.promise;
    let ready = false;
    const first = fm
      .getState()
      .ensureReady()
      .then((value) => {
        ready = value;
        return value;
      });
    const second = fm.getState().ensureReady();
    await Promise.resolve();
    expect(ready).toBe(false);
    expect(requests).toBe(1);
    response.resolve(nextSongs);
    expect(await first).toBe(true);
    expect(await second).toBe(true);
    const tracks = fm.getState().tracks;
    expect(await fm.getState().ensureReady()).toBe(true);
    expect(fm.getState().tracks).toBe(tracks);
    expect(requests).toBe(1);
    expect(plays).toBe(1);
  });

  it("preserves FM songs after playback switches to a different playlist without restarting radio", async () => {
    await fm.getState().ensureReady();
    const tracks = fm.getState().tracks;
    player.setState({ playlistId: "another-playlist", queue: [song(99)] });
    expect(await fm.getState().ensureReady()).toBe(true);
    expect(fm.getState().tracks).toBe(tracks);
    expect(player.getState().playlistId).toBe("another-playlist");
    expect(requests).toBe(1);
    expect(plays).toBe(1);
  });

  it("keeps automatic refills and queue removals in the saved FM playlist", async () => {
    await fm.getState().ensureReady();
    player.getState().appendQueueItems([song(4)]);
    player.setState((state) => ({ queue: state.queue.filter((track) => track.ref.id !== "2") }));
    player.setState({ playlistId: "other", queue: [song(99)] });
    expect(fm.getState().tracks.map((track) => track.ref.id)).toEqual(["1", "3", "4"]);
  });

  it("removes the current song and plays the following song", async () => {
    await fm.getState().ensureReady();
    const [current, next] = player.getState().queue;
    await fm.getState().removeDislikedTrack(current);
    expect(fm.getState().tracks).not.toContain(current);
    expect(player.getState().queue[player.getState().queueIndex]).toBe(next);
    expect(plays).toBe(2);
  });

  it("removes a queued song without restarting the current song", async () => {
    await fm.getState().ensureReady();
    const [current, queued] = player.getState().queue;
    await fm.getState().removeDislikedTrack(queued);
    expect(fm.getState().tracks).not.toContain(queued);
    expect(player.getState().queue[player.getState().queueIndex]).toBe(current);
    expect(plays).toBe(1);
  });

  it("refills before removing the current song at the end of the queue", async () => {
    await fm.getState().ensureReady();
    const last = player.getState().queue[2];
    player.setState({ queueIndex: 2 });
    nextSongs = [song(3), song(4)];
    await fm.getState().removeDislikedTrack(last);
    expect(fm.getState().tracks.map((track) => String(track.ref.id))).toEqual(["1", "2", "4"]);
    expect(player.getState().queueIndex).toBe(2);
    expect(plays).toBe(2);
    expect(requests).toBe(2);
  });

  it("updates the saved radio list without touching another playlist's queue", async () => {
    await fm.getState().ensureReady();
    const disliked = fm.getState().tracks[0];
    const otherQueue = [song(1)];
    player.setState({ playlistId: "other", queue: otherQueue });
    await fm.getState().removeDislikedTrack(disliked);
    expect(fm.getState().tracks).not.toContain(disliked);
    expect(player.getState().queue).toBe(otherQueue);
    expect(plays).toBe(1);
  });

  it("replaces the entire list only on an explicit refresh, retaining old songs while it loads", async () => {
    await fm.getState().ensureReady();
    const previous = fm.getState().tracks;
    const response = Promise.withResolvers<Awaited<ReturnType<typeof fetchSongs>>>();
    fetchSongs = () => response.promise;
    const refresh = fm.getState().start();
    expect(fm.getState().tracks).toBe(previous);
    expect(fm.getState().status).toBe("loading");
    response.resolve([song(4), song(5)]);
    expect(await refresh).toBe(true);
    expect(fm.getState().tracks.map((track) => track.ref.id)).toEqual(["4", "5"]);
    expect(requests).toBe(2);
  });

  it("appends only new FM feedback tracks while Personal FM is active", async () => {
    await fm.getState().ensureReady();
    fm.getState().appendFeedbackTracks([song(2), song(4), song(5)]);
    expect(fm.getState().tracks.map((track) => track.ref.id)).toEqual(["1", "2", "3", "4", "5"]);

    const otherQueue = [song(99)];
    player.setState({ playlistId: "other", queue: otherQueue });
    fm.getState().appendFeedbackTracks([song(6)]);
    expect(player.getState().queue).toBe(otherQueue);
  });

  it("does not enter an empty session after failure, and preserves an existing list on refresh failure", async () => {
    fetchSongs = async () => {
      throw new Error("offline");
    };
    expect(await fm.getState().ensureReady()).toBe(false);
    expect(fm.getState().tracks).toEqual([]);
    fetchSongs = async () => nextSongs;
    await fm.getState().ensureReady();
    const previous = fm.getState().tracks;
    fetchSongs = async () => {
      throw new Error("offline");
    };
    expect(await fm.getState().start()).toBe(false);
    expect(fm.getState().tracks).toBe(previous);
    expect(await fm.getState().ensureReady()).toBe(true);
  });
});
