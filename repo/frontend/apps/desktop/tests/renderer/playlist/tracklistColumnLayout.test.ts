import { describe, expect, it } from "vitest";

import {
  getTracklistMinimumTableWidth,
  getTracklistVisibleColumns,
} from "@/lib/playlist/tracklistColumnLayout";

describe("tracklist column visibility", () => {
  const full = { showAlbumColumn: true, showDateColumn: true, showLikeColumn: true };

  it("restores all six columns as soon as the date fits alongside the like action", () => {
    const columns = ["index", "title", "album", "date", "like", "duration"] as const;
    const width = getTracklistMinimumTableWidth([...columns]);
    expect(getTracklistVisibleColumns(full, width - 1)).toEqual([
      "index",
      "title",
      "album",
      "like",
      "duration",
    ]);
    expect(getTracklistVisibleColumns(full, width)).toEqual(columns);
  });

  it("keeps the album column at its exact fit and restores it after a sidebar resize", () => {
    const album = { showAlbumColumn: true, showDateColumn: false, showLikeColumn: false };
    const width = getTracklistMinimumTableWidth(["index", "title", "album", "duration"]);
    expect(getTracklistVisibleColumns(album, width - 1)).toEqual(["index", "title", "duration"]);
    expect(getTracklistVisibleColumns(album, width)).toEqual([
      "index",
      "title",
      "album",
      "duration",
    ]);
  });

  it("keeps the duration visible and preserves the like action as long as it fits", () => {
    const width = getTracklistMinimumTableWidth(["index", "title", "like", "duration"]);
    expect(getTracklistVisibleColumns(full, width)).toEqual(["index", "title", "like", "duration"]);
    expect(getTracklistVisibleColumns(full, width - 1)).toEqual(["index", "title", "duration"]);
  });
});
