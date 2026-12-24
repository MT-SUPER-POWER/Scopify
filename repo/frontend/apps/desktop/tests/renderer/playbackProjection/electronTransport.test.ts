import { describe, expect, it, vi } from "vitest";

import type { PlaybackCommand } from "@shared/contract";
import { createElectronPlaybackAuthorityTransport } from "@/lib/playbackProjection/electronTransport";
import type { RuntimePlaybackTransport } from "@/lib/runtime/types";

describe("createElectronPlaybackAuthorityTransport", () => {
  it("routes request-clock-anchor without triggering a full bootstrap replay", () => {
    let receive: ((payload: unknown) => void) | null = null;
    const runtimePort: RuntimePlaybackTransport = {
      connect(_role, _connectionId, onMessage) {
        receive = onMessage as (payload: unknown) => void;
        return () => {
          receive = null;
        };
      },
      send() {
        return true;
      },
    };

    const transport = createElectronPlaybackAuthorityTransport({
      connectionId: "main-authority",
      port: runtimePort,
    });
    const requestBootstrap = vi.fn();
    const requestClockAnchor = vi.fn();
    transport.connectAuthority({
      dispatch: vi.fn(async (command: PlaybackCommand) => ({
        commandId: command.commandId,
        status: "accepted" as const,
      })),
      requestBootstrap,
      requestClockAnchor,
    });

    requestBootstrap.mockClear();
    receive!({ type: "request-clock-anchor" });
    expect(requestClockAnchor).toHaveBeenCalledTimes(1);
    expect(requestBootstrap).not.toHaveBeenCalled();

    receive!({ type: "request-bootstrap" });
    expect(requestBootstrap).toHaveBeenCalledTimes(1);

    transport.close();
  });
});
