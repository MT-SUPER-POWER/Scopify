import type { PlaybackTransportRole } from "@shared/contract";
export interface PlaybackConnectionRequest {
  connectionId: string;
  role: PlaybackTransportRole;
}
