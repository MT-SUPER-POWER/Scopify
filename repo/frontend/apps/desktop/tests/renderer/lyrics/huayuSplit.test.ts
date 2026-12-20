import { describe, expect, it } from "vitest";

import { splitHuayuLine } from "@/lib/lyrics/zilux/huayuSplit";
import { adaptFoliaLinesToZiluxSong } from "@/lib/lyrics/zilux/songAdapter";
import type { ZiluxLineTiming } from "@/types/lyrics/zilux/song";

function line(text: string, translation: string): ZiluxLineTiming {
  const words = Array.from(text, (char, i) => ({
    text: char,
    startMs: 1000 + i * 200,
    endMs: 1200 + i * 200,
  }));
  return { text, translation, words, timeMs: 1000, durationMs: words.length * 200 };
}

describe("Huayu bilingual messages", () => {
  function english(tokens: string[], translation: string) {
    const adapted = adaptFoliaLinesToZiluxSong({
      lines: [
        {
          fullText: tokens.join(""),
          startTime: 0,
          endTime: tokens.length,
          translation,
          words: tokens.map((text, i) => ({ text, startTime: i, endTime: i + 1 })),
        },
      ],
    });
    return splitHuayuLine(adapted.lines[0]!, 6, 0);
  }

  it("waits for the English clause even when its translation is much shorter", () => {
    const pieces = english(
      ["When ", "the ", "lights ", "go ", "out", ", ", "I ", "will ", "find ", "you"],
      "天黑 我会找到你",
    );
    expect(pieces.map(({ text, translation }) => [text, translation])).toEqual([
      ["When the lights go out,", "天黑"],
      ["I will find you", "我会找到你"],
    ]);
  });

  it("keeps timed syllables together without inserting spaces or losing their clocks", () => {
    const pieces = english(
      ["We ", "can ", "stay ", "to", "ge", "ther, ", "we ", "can ", "fly"],
      "我们可以在一起 我们可以飞翔",
    );
    expect(pieces.map((piece) => piece.text)).toEqual(["We can stay together,", "we can fly"]);
    expect(pieces[0]?.words.slice(3).map((word) => word.startMs)).toEqual([3000, 4000, 5000]);
    expect(pieces[1]?.timeMs).toBe(6000);
  });

  it("uses a translation break to balance two short English phrases", () => {
    const pieces = english(["I ", "need ", "you ", "I ", "miss ", "you"], "我需要你 我想念你");
    expect(pieces.map(({ text, translation }) => [text, translation])).toEqual([
      ["I need you", "我需要你"],
      ["I miss you", "我想念你"],
    ]);
  });

  it("keeps contractions intact and shares unpunctuated Chinese across phrases", () => {
    const text = "不敢相信你在这里";
    const pieces = english(["I ", "can", "'t ", "be", "lieve ", "you're ", "here"], text);
    expect(pieces.map((piece) => piece.text)).toEqual(["I can't believe", "you're here"]);
    expect(pieces[0]?.liveTranslation).toBe(text);
    expect(pieces.map((piece) => piece.translation)).toEqual(["", text]);
  });

  it("keeps short English phrases intact instead of sending one message per word", () => {
    expect(english(["Take ", "me ", "home ", "tonight"], "今晚带我回家")).toHaveLength(1);
  });

  it("keeps a katakana phrase intact and shares the second clause across two messages", () => {
    const source = line("アイムアルーザーずっと前から聞こえてた", "我是个loser 很久以前就已经听到");
    const pieces = splitHuayuLine(source, 6, 0);
    expect(pieces.map((piece) => piece.text)).toEqual([
      "アイムアルーザー",
      "ずっと前から",
      "聞こえてた",
    ]);
    expect(pieces.map((piece) => piece.translation)).toEqual([
      "我是个loser",
      "",
      "很久以前就已经听到",
    ]);
    expect(pieces.map((piece) => piece.liveTranslation)).toEqual([
      undefined,
      "很久以前就已经听到",
      undefined,
    ]);
    expect(pieces.flatMap((piece) => piece.words)).toEqual(source.words);
  });

  it("shows a shared subtitle on the current message, retaining it only once in history", () => {
    const translation = "那不知何时被深藏于口袋之中的声音";
    const pieces = splitHuayuLine(line("いつかポケットに隠した声が", translation), 6, 100);
    expect(pieces.map((piece) => piece.text)).toEqual(["いつかポケットに", "隠した声が"]);
    expect(pieces.map((piece) => piece.timeMs)).toEqual([900, 2500]);
    expect(pieces.map((piece) => piece.liveTranslation ?? piece.translation)).toEqual([
      translation,
      translation,
    ]);
    expect(pieces.map((piece) => piece.translation)).toEqual(["", translation]);
  });

  it.each(["前半句，后半句", "前半句　后半句"])("preserves meaningful separators in %s", (text) => {
    const pieces = splitHuayuLine(line("春夏秋冬山川湖海", text), 4, 0);
    expect(pieces.map((piece) => piece.translation)).toEqual([text.slice(0, 4).trim(), "后半句"]);
  });

  it.each([
    "take me home tonight",
    "晚安，愿你的每一个明天都像今天这样快乐",
    "一 二 三 四",
    "第3.14次相遇",
    "走进「蓝色，海洋」",
  ])("does not force a match for %s", (text) => {
    const pieces = splitHuayuLine(line("春夏秋冬山川湖海", text), 4, 0);
    expect(pieces.map((piece) => piece.translation)).toEqual(["", text]);
    expect(pieces[0]?.liveTranslation).toBe(text);
  });

  it("uses a matching timed track before punctuation and rejects incomplete tracks", () => {
    const source = line("春夏秋冬山川湖海", "晨光落向远山");
    const syllables = [
      { text: "晨光", startTime: 1, endTime: 1.8 },
      { text: "落向远山", startTime: 1.8, endTime: 2.6 },
    ];
    const adapted = adaptFoliaLinesToZiluxSong({
      lines: [
        {
          fullText: source.text,
          startTime: 1,
          endTime: 2.6,
          translation: source.translation,
          words: source.words.map((w) => ({
            text: w.text,
            startTime: w.startMs / 1000,
            endTime: w.endMs / 1000,
          })),
          alternateTexts: [{ role: "translation", text: source.translation, syllables }],
        },
      ],
    }).lines[0]!;
    expect(splitHuayuLine(adapted, 4, 0).map((piece) => piece.translation)).toEqual([
      "晨光",
      "落向远山",
    ]);
    const partial = { ...adapted, subtitleSyllables: syllables.slice(0, 1) };
    expect(splitHuayuLine(partial, 4, 0).map((piece) => piece.translation)).toEqual([
      "",
      source.translation,
    ]);
  });

  it("preserves the original splitting behavior without subtitles", () => {
    const pieces = splitHuayuLine(line("春夏秋冬山川湖", ""), 6, 0);
    expect(pieces.map((piece) => piece.text)).toEqual(["春夏秋冬山川", "湖"]);
  });

  it("keeps the previous caption through a gap between timed phrases", () => {
    const source = line("春夏秋冬山川湖海日月星辰", "晨光落向远山");
    source.subtitleSyllables = [
      { text: "晨光", startTime: 1, endTime: 2.6 },
      { text: "落向远山", startTime: 2.6, endTime: 3.4 },
    ];
    const pieces = splitHuayuLine(source, 4, 0);
    expect(pieces.map((piece) => piece.translation)).toEqual(["", "晨光", "落向远山"]);
    expect(pieces[0]?.liveTranslation).toBe("晨光");
  });
});
