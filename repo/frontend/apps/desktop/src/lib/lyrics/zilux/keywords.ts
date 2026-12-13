/*
 * Adapted from Zilux2 (https://github.com/KaFuuChino2006/Zilux2, MIT License).
 * Automatic recurring keyword extraction for lyric highlight coloring.
 */
import type { ZiluxKeyword } from "@/types/lyrics/zilux/song";

export const ZILUX_KEYWORD_FALLBACK_COLORS = ["#e6b877", "#8fd3c0", "#e59a9a"] as const;
const MAX_KEYWORDS = 12;

const KEYWORD_STOPWORDS = new Set<string>([
  "the",
  "and",
  "you",
  "your",
  "that",
  "this",
  "with",
  "for",
  "have",
  "are",
  "was",
  "were",
  "not",
  "but",
  "all",
  "can",
  "out",
  "get",
  "got",
  "just",
  "like",
  "love",
  "know",
  "from",
  "what",
  "when",
  "how",
  "why",
  "who",
  "she",
  "her",
  "him",
  "his",
  "they",
  "them",
  "will",
  "would",
  "could",
  "should",
  "about",
  "there",
  "here",
  "then",
  "than",
  "into",
  "over",
  "also",
  "still",
  "even",
  "only",
  "some",
  "我的",
  "你的",
  "他的",
  "她的",
  "我们",
  "你们",
  "他们",
  "因为",
  "所以",
  "如果",
  "但是",
  "就是",
  "一个",
  "这个",
  "那个",
  "什么",
  "怎么",
  "现在",
  "可以",
  "还是",
  "已经",
  "没有",
  "不是",
  "自己",
  "这样",
  "那样",
  "时候",
  "真的",
  "其实",
  "不要",
  "一起",
  "知道",
  "觉得",
  "应该",
  "一直",
  "开始",
  "不想",
  "的",
  "了",
  "吗",
  "呢",
  "啊",
  "吧",
  "哦",
  "呀",
  "是",
  "我",
  "你",
  "他",
  "她",
  "它",
  "们",
  "在",
  "有",
  "不",
  "就",
  "也",
  "还",
  "又",
  "把",
  "被",
  "给",
  "让",
  "对",
  "和",
  "跟",
  "从",
  "到",
  "去",
  "来",
]);

const CJK_RUN_RE = /[㐀-\u9fff\u3040-\u30ff\uac00-\ud7af]+/g;
const LATIN_WORD_RE = /[A-Za-z][A-Za-z'’]{2,}/g;

const asLines = (
  lines: ReadonlyArray<{ text: string; words: ReadonlyArray<{ text: string }> }>,
): string[] =>
  lines.map((line) => line.text.trim() || line.words.map((word) => word.text).join(" "));

export function extractZiluxKeywords(
  lines: ReadonlyArray<{ text: string; words: ReadonlyArray<{ text: string }> }>,
  palette: readonly string[] | null,
  fallbackColors: readonly string[] = ZILUX_KEYWORD_FALLBACK_COLORS,
): ZiluxKeyword[] {
  if (lines.length === 0) return [];

  const counts = new Map<string, { text: string; count: number; latin: boolean }>();
  const bump = (text: string, latin: boolean) => {
    const key = latin ? text.toLowerCase() : text;
    if (KEYWORD_STOPWORDS.has(key)) return;
    const entry = counts.get(key) ?? { text: key, count: 0, latin };
    entry.count += 1;
    counts.set(key, entry);
  };

  for (const text of asLines(lines)) {
    for (const match of text.match(LATIN_WORD_RE) ?? []) bump(match, true);
    for (const run of text.match(CJK_RUN_RE) ?? []) {
      const longest = Math.min(3, run.length);
      for (let size = 2; size <= longest; size += 1) {
        for (let index = 0; index + size <= run.length; index += 1) {
          bump(run.slice(index, index + size), false);
        }
      }
    }
  }

  const ranked = [...counts.values()]
    .filter((entry) => entry.count >= 2)
    .map((entry) => ({
      ...entry,
      score: entry.count * (entry.latin ? 1.6 : 1) * Math.min(2.2, entry.text.length / 2),
    }))
    .sort((a, b) => b.score - a.score);

  const chosen: Array<{ text: string; latin: boolean }> = [];
  for (const entry of ranked) {
    if (chosen.length >= MAX_KEYWORDS) break;
    if (
      chosen.some(
        (other) =>
          other.latin === entry.latin &&
          (other.text.includes(entry.text) || entry.text.includes(other.text)),
      )
    ) {
      continue;
    }
    chosen.push({ text: entry.text, latin: entry.latin });
  }

  const colors = palette && palette.length > 0 ? palette : [...fallbackColors];
  return chosen.map((entry, index) => ({
    text: entry.text,
    latin: entry.latin,
    color: colors[index % colors.length] ?? "#e6b877",
  }));
}

export function matchZiluxKeyword(
  word: string,
  keywords: readonly ZiluxKeyword[],
): ZiluxKeyword | null {
  if (keywords.length === 0) return null;
  const clean = word.replace(/^[^\p{L}\p{N}]+/u, "").replace(/[^\p{L}\p{N}]+$/u, "");
  if (clean.length === 0) return null;
  if (/^[A-Za-z][A-Za-z'’]*$/.test(clean)) {
    const lower = clean.toLowerCase();
    for (const keyword of keywords) {
      if (keyword.latin && keyword.text === lower) return keyword;
    }
    return null;
  }
  for (const keyword of keywords) {
    if (!keyword.latin && clean.includes(keyword.text)) return keyword;
  }
  return null;
}
