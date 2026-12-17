export type UserLyricSourceSelection = "imported" | "online";

export interface UserLyricOverrideRecord {
  songKey: string;
  matchJson: string | null;
  importedJson: string | null;
  sourceSelection: UserLyricSourceSelection | null;
  updatedAt: number;
}

export function isUserLyricSourceSelection(value: unknown): value is UserLyricSourceSelection {
  return value === "imported" || value === "online";
}

export function toNeteaseLyricSongKey(songId: number | string): string {
  return `netease:${songId}`;
}

export function normalizeLegacyLyricSongKey(rawId: string): string {
  return rawId.includes(":") ? rawId : toNeteaseLyricSongKey(rawId);
}
