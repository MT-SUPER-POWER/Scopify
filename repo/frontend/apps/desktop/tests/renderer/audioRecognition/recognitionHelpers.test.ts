import { describe, expect, it } from "vitest";

import {
  buildMatchSearchKeyword,
  createAudioPulseTracker,
} from "@/lib/audioRecognition/recognitionHelpers";

describe("buildMatchSearchKeyword", () => {
  it("拼接歌名与首位非空歌手名并规范空白", () => {
    expect(
      buildMatchSearchKeyword({
        title: "  晴天   ",
        artists: [
          { ref: { provider: "netease", kind: "artist", id: "0" }, name: "   " },
          { ref: { provider: "netease", kind: "artist", id: "1" }, name: " 周杰伦 " },
          { ref: { provider: "netease", kind: "artist", id: "2" }, name: "第二位" },
        ],
      }),
    ).toBe("晴天 周杰伦");
  });

  it("没有有效歌手名时仅返回歌名", () => {
    expect(buildMatchSearchKeyword({ title: "River Flows in You", artists: [] })).toBe(
      "River Flows in You",
    );
  });
});

describe("createAudioPulseTracker", () => {
  it("静音帧不产生水滴", () => {
    const tracker = createAudioPulseTracker();
    expect(tracker.push(0.004, 0)).toBeNull();
    expect(tracker.push(0.012, 500)).toBeNull();
  });

  it("音量峰值触发节拍水滴并按 220ms 节流", () => {
    const tracker = createAudioPulseTracker();
    tracker.push(0.01, 0);

    const first = tracker.push(0.08, 250);
    expect(first).not.toBeNull();
    expect(first!.radius).toBeGreaterThanOrEqual(0.032);
    expect(first!.radius).toBeLessThanOrEqual(0.052);
    expect(first!.strength).toBeGreaterThanOrEqual(0.48);
    expect(first!.strength).toBeLessThanOrEqual(1.05);

    expect(tracker.push(0.12, 400)).toBeNull();
    expect(tracker.push(0.12, 480)).not.toBeNull();
  });

  it("持续清晰声源按 520ms 间隔产生柔和涟漪", () => {
    const tracker = createAudioPulseTracker();
    tracker.push(0.04, 0);
    expect(tracker.push(0.04, 200)).toBeNull();
    expect(tracker.push(0.04, 519)).toBeNull();

    const steady = tracker.push(0.04, 520);
    expect(steady).not.toBeNull();
    expect(steady!.radius).toBeGreaterThanOrEqual(0.028);
    expect(steady!.radius).toBeLessThanOrEqual(0.04);
    expect(steady!.strength).toBeGreaterThanOrEqual(0.34);
    expect(steady!.strength).toBeLessThanOrEqual(0.62);
  });
});
