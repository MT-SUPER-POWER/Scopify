import { expect, test } from "bun:test";
import { getMusicShareUrl } from "@/lib/music/shareUrl";

test("NetEase links preserve IDs larger than a JavaScript safe integer", () => {
  const id = "9007199254740993";
  for (const kind of ["artist", "mv"] as const) {
    expect(getMusicShareUrl({ provider: "netease", kind, id })).toBe(
      `https://music.163.com/${kind}?id=${id}`,
    );
  }
});

test("QQ artist and MV links use the native singer MID and video ID", () => {
  expect(getMusicShareUrl({ provider: "qq", kind: "artist", id: "0025NhlN2yWrP4" })).toBe(
    "https://y.qq.com/n/ryqq_v2/singer/0025NhlN2yWrP4",
  );
  expect(getMusicShareUrl({ provider: "qq", kind: "mv", id: "001V3LNB0X6AdU" })).toBe(
    "https://y.qq.com/n/ryqq_v2/mv/001V3LNB0X6AdU",
  );
});

test("missing MV IDs cannot produce a successful clipboard link", () => {
  for (const id of ["", " ", "0"]) {
    expect(() => getMusicShareUrl({ provider: "netease", kind: "mv", id })).toThrow();
  }
});
