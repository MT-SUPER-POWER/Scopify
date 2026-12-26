/** 网易云 `/audio/match` 返回的歌手字段（兼容 V1 与 V2 形态）。 */
export interface NeteaseAudioMatchArtistDto {
  id?: number;
  name?: string;
}

/** 网易云 `/audio/match` 返回的专辑字段（兼容 V1 与 V2 形态）。 */
export interface NeteaseAudioMatchAlbumDto {
  id?: number;
  name?: string;
  picUrl?: string;
  blurPicUrl?: string;
  coverUrl?: string;
}

/** 网易云 `/audio/match` 返回的歌曲字段（兼容 V1 与 V2 形态）。 */
export interface NeteaseAudioMatchSongDto {
  id?: number;
  name?: string;
  dt?: number;
  duration?: number;
  ar?: NeteaseAudioMatchArtistDto[];
  artists?: NeteaseAudioMatchArtistDto[];
  al?: NeteaseAudioMatchAlbumDto;
  album?: NeteaseAudioMatchAlbumDto;
  alia?: string[];
  alias?: string[];
  mv?: number;
  mvid?: number;
  fee?: number;
  publishTime?: number;
}

/** 网易云 `/audio/match` 单条匹配结果。 */
export interface NeteaseAudioMatchResultItem {
  song?: NeteaseAudioMatchSongDto | null;
  startTime?: number | null;
}

/** 网易云 `/audio/match` 接口响应。 */
export interface NeteaseAudioMatchResponse {
  code?: number;
  data?: {
    result?: NeteaseAudioMatchResultItem[] | null;
  } | null;
}
