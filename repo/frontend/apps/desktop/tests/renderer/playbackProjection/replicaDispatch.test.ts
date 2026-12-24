import { describe, expect, test, vi } from "vitest";
import type {
  PlaybackCommand,
  PlaybackCommandReceipt,
  PlaybackSessionState,
} from "@shared/contract";
import { ManualPlaybackClock } from "@/lib/playbackProjection/clock";
import { createPlaybackReplica } from "@/lib/playbackProjection/replica";

const baseState: PlaybackSessionState = {
  canControl: true,
  durationMs: 180_000,
  liked: false,
  lyrics: null,
  lyricsVersion: null,
  phase: "playing",
  track: null,
  volume: 80,
};

function setup(state: PlaybackSessionState = baseState) {
  const clock = new ManualPlaybackClock();
  const dispatchCommand = vi.fn(
    async (command: PlaybackCommand): Promise<PlaybackCommandReceipt> => ({
      commandId: command.commandId,
      status: "accepted",
    }),
  );
  const replica = createPlaybackReplica({
    clock,
    disconnectAfterMs: 3_000,
    dispatchCommand,
  });
  replica.receive({
    protocolVersion: 1,
    authorityId: "authority",
    sessionId: "session",
    type: "bootstrap",
    sequence: 1,
    state,
    anchor: { positionMs: 10_000, rate: 1, sampledAtMs: 0, timelineRevision: 0 },
  });
  return { clock, dispatchCommand, replica };
}

describe("PlaybackReplica dispatch", () => {
  test("still forwards commands during a soft heartbeat timeout", async () => {
    const { clock, dispatchCommand, replica } = setup();
    clock.advanceBy(4_000);
    expect(replica.getSnapshot().connection).toBe("disconnected");

    const command: PlaybackCommand = { commandId: "cmd-toggle-1", type: "toggle" };
    const receipt = await replica.dispatch(command);

    expect(dispatchCommand).toHaveBeenCalledTimes(1);
    expect(dispatchCommand).toHaveBeenCalledWith(command);
    expect(receipt).toEqual({ commandId: "cmd-toggle-1", status: "accepted" });
  });

  test("rejects commands after an explicit hard disconnect", async () => {
    const { dispatchCommand, replica } = setup();
    replica.disconnect();

    const receipt = await replica.dispatch({ commandId: "cmd-toggle-2", type: "toggle" });

    expect(dispatchCommand).not.toHaveBeenCalled();
    expect(receipt).toEqual({
      commandId: "cmd-toggle-2",
      reason: "playback-authority-unavailable",
      status: "unavailable",
    });
  });

  test("rejects commands when canControl is false", async () => {
    const { dispatchCommand, replica } = setup({ ...baseState, canControl: false });

    const receipt = await replica.dispatch({ commandId: "cmd-toggle-3", type: "toggle" });

    expect(dispatchCommand).not.toHaveBeenCalled();
    expect(receipt).toEqual({
      commandId: "cmd-toggle-3",
      reason: "playback-authority-unavailable",
      status: "unavailable",
    });
  });
});
