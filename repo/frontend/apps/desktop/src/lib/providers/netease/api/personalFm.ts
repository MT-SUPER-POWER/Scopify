import request, { requestConfig } from "@/lib/providers/netease/client";
import type {
  NeteasePersonalFmDto,
  NeteasePersonalFmModeParams,
  NeteasePersonalFmTrashDto,
  NeteaseRadioLikeV1Dto,
  NeteaseRadioLikeV1Params,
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

/**
 * FM-specific like/unlike feedback (`/radio/like/v1` → `/api/v1/radio/like`).
 * Distinct from global song heart (`/like`) and permanent trash (`/radio/fm/trash`).
 */
export function sendRadioLikeV1(params: NeteaseRadioLikeV1Params) {
  return request.get<NeteaseRadioLikeV1Dto>(
    "/radio/like/v1",
    requestConfig({
      expectedBusinessCodes: [200],
      params,
      requiresMusicSession: true,
    }),
  );
}
