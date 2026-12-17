import { ipcMain, type BrowserWindow } from "electron";
import type { UserDataStore } from "@main/service/userData";
import { isUserLyricSourceSelection } from "@shared/contract/userData";
import { isMainRenderer } from "./sender";

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function registerUserDataIpc(mainWindow: BrowserWindow | null, store: UserDataStore) {
  ipcMain.handle("user-data:get-lyric-override", (event, songKey: unknown) => {
    if (!isMainRenderer(event, mainWindow) || !isNonEmptyString(songKey)) return null;
    return store.getLyricOverride(songKey);
  });

  function registerSet<T>(
    channel: string,
    isValid: (value: unknown) => value is T,
    set: (songKey: string, value: T) => void,
  ) {
    ipcMain.handle(channel, (event, songKey: unknown, value: unknown) => {
      if (!isMainRenderer(event, mainWindow) || !isNonEmptyString(songKey) || !isValid(value)) {
        return false;
      }
      set(songKey, value);
      return true;
    });
  }

  function registerClear(channel: string, clear: (songKey: string) => void) {
    ipcMain.handle(channel, (event, songKey: unknown) => {
      if (!isMainRenderer(event, mainWindow) || !isNonEmptyString(songKey)) return false;
      clear(songKey);
      return true;
    });
  }

  registerSet("user-data:set-lyric-match", isNonEmptyString, store.setLyricMatch);
  registerClear("user-data:clear-lyric-match", store.clearLyricMatch);
  registerSet("user-data:set-imported-lyric", isNonEmptyString, store.setImportedLyric);
  registerClear("user-data:clear-imported-lyric", store.clearImportedLyric);
  registerSet("user-data:set-lyric-source", isUserLyricSourceSelection, store.setLyricSource);
  registerClear("user-data:clear-lyric-source", store.clearLyricSource);
}
