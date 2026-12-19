import request, { requestConfig } from "@/lib/providers/netease/client";
import type {
  NeteasePersonalFmDto,
  NeteasePersonalFmModeParams,
  NeteasePersonalFmTrashDto,
} from "@/types/providers/netease/recommendApi";

export function getPersonalFm() {
  return request.get<NeteasePersonalFmDto>(
    "/radio/fm/personal",
    requestConfig({ requiresMusicSession: true }),
  );
}

export function getPersonalFmByMode(params: NeteasePersonalFmModeParams) {
  return request.get<NeteasePersonalFmDto>(
    "/radio/fm/personal/mode",
    requestConfig({ params, requiresMusicSession: true }),
  );
}

export function trashPersonalFmSong(id: number | string) {
  return request.get<NeteasePersonalFmTrashDto>(
    "/radio/fm/trash",
    requestConfig({
      expectedBusinessCodes: [200],
      params: { id },
      requiresMusicSession: true,
    }),
  );
}
