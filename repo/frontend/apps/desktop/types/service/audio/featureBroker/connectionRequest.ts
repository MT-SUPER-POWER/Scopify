import type { AudioFeatureTransportRole } from "@shared/contract";
export interface AudioFeatureConnectionRequest {
  connectionId: string;
  role: AudioFeatureTransportRole;
}
