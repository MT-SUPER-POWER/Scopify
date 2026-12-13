import type { DiscordNativeActivity, DiscordNativeStatus } from "@scopify/media-ctrl";
import type { DiscordPresenceStatus } from "@shared/contract";
import type { NativeModuleLoader } from "@/types/service/nativeModules/loader";

export type { DiscordNativeActivity, DiscordNativeStatus } from "@scopify/media-ctrl";

/** Native Discord RPC bindings exposed by `scopify-media-ctrl`. */
export interface DiscordPresenceNativeClient {
  discordClearActivity(): Promise<DiscordNativeStatus>;
  discordConnect(applicationId: string): Promise<DiscordNativeStatus>;
  discordDisconnect(): Promise<DiscordNativeStatus>;
  discordGetStatus?(): DiscordNativeStatus;
  discordSetActivity(payload: DiscordNativeActivity): Promise<DiscordNativeStatus>;
}

export interface DiscordPresenceControllerOptions {
  getApplicationId(): string;
  isEnabled(): boolean;
  /** Optional native module loader override (defaults to lazy Electron Main loader). */
  loader?: Pick<NativeModuleLoader, "loadMediaCtrl">;
  /** Injectable native Discord client for unit testing. */
  nativeClient?: DiscordPresenceNativeClient;
  /** Injectable clock for deterministic throttling tests. */
  now?: () => number;
  onStatusChange?(status: DiscordPresenceStatus): void;
}
