import type { PlaybackEngineAdapter } from "@/types/playback/adapters";

export interface ListeningScrobbleSession {
  artist: string;
  key: string;
  songId: number;
  sourceId?: string;
  title: string;
  totalSeconds: number;
}

export interface UseListeningScrobbleOptions {
  audioEngine: PlaybackEngineAdapter | null;
  session: ListeningScrobbleSession | null;
}
