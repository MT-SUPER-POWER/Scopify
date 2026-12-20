import type { HuayuPiece } from "@/types/lyrics/zilux/huayu";
import type { ZiluxLineTiming, ZiluxWordTiming } from "@/types/lyrics/zilux/song";

const punctuation = /[，。！？；：、…,.!?;:]/u;
const katakana = /[\p{Script=Katakana}ー]/u;
const han = /\p{Script=Han}/u;

// Spaces inside Latin phrases are word separators, not clause breaks. Avoid guessing
// inside quotations, parentheticals, numbers or a translation spaced character by character.
function naturalClauses(text: string): string[] {
  if (/[“”「」『』（）()"《》]/u.test(text)) return [text];
  const clauses: string[] = [];
  let start = 0;
  for (const match of text.matchAll(/[，。！？；：、…,.!?;:]+|\s+/gu)) {
    const end = match.index + match[0].length;
    const left = text[match.index - 1] ?? "";
    const right = text[end] ?? "";
    if (/\s/u.test(match[0])) {
      if (!han.test(left) && !han.test(right)) continue;
      if (punctuation.test(right)) continue;
    } else if (/\d/u.test(left) && /\d/u.test(right)) continue;
    const clause = text.slice(start, end).trim();
    if (clause) clauses.push(clause);
    start = end;
  }
  const tail = text.slice(start).trim();
  if (tail) clauses.push(tail);
  return clauses.some((part) => (part.match(/[\p{L}\p{N}]/gu)?.length ?? 0) < 2) ? [text] : clauses;
}

// Latin timing tokens can be syllables. Only split at word boundaries, keeping
// the individual tokens and clocks intact for the karaoke highlight.
function latinMessageEnds(words: readonly ZiluxWordTiming[], limit: number, clauses: string[]) {
  const ends: number[] = [];
  const stops: number[] = [];
  const pauses: number[] = [];
  const widths = [0];
  let width = 0;
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i]!;
    width += word.text.replace(/[^\p{L}\p{N}]/gu, "").length;
    const next = words[i + 1];
    const stop =
      /[,;:!?.…—]$/u.test(word.text) &&
      !(/\d[.,:]$/.test(word.text) && /^\d/.test(next?.text ?? ""));
    if (next && ((!next.spaceBefore && !stop) || punctuation.test(next.text[0] ?? ""))) continue;
    ends.push(i + 1);
    widths.push(width);
    if (!next) break;
    if (stop) stops.push(ends.length);
    if (
      stop ||
      next.startMs - word.endMs >= 250 ||
      /^(and|but|when|while|because|though|until)$/i.test(next.text)
    ) {
      pauses.push(ends.length);
    }
  }

  // Respect matching punctuation first. If the subtitle has no matching
  // cues, group repeated calls ("hey, hey, hey") instead of sending each one.
  const matched =
    clauses.length > 1 && stops.length + 1 === clauses.length
      ? stops
      : clauses.length > 1 && pauses.length + 1 === clauses.length
        ? pauses
        : null;
  const anchors: number[] = [];
  for (const boundary of matched ?? pauses) {
    if (matched || (boundary - (anchors.at(-1) ?? 0) >= 2 && ends.length - boundary >= 2)) {
      anchors.push(boundary);
    }
  }
  const messages: number[] = [];
  const captions = new Map<number, string>();
  let start = 0;
  const target = limit * 2;
  for (const end of [...anchors, ends.length]) {
    // Balance long clauses by approximate display width, leaving at least
    // two words on either side and avoiding stranded articles.
    while (end - start >= 4) {
      const remaining = widths[end]! - widths[start]!;
      const requested =
        anchors.length === 0 && clauses.length * 2 <= ends.length
          ? clauses.length - messages.length
          : 1;
      if (remaining <= target * 1.5 && requested <= 1) break;
      const ideal = remaining / Math.max(requested, Math.round(remaining / target));
      let cut = start + 2;
      let best = Infinity;
      for (let i = start + 2; i <= end - 2; i += 1) {
        const size = widths[i]! - widths[start]!;
        const dangling = /^(a|an|the|my|your|to|of|in|and|but|I|we|they)$/i.test(
          words[ends[i - 1]! - 1]!.text,
        );
        const cost = Math.abs(size - ideal) + (dangling ? target : 0);
        if (cost < best) {
          best = cost;
          cut = i;
        }
        if (size > ideal + target) break;
      }
      messages.push(ends[cut - 1]!);
      start = cut;
    }
    messages.push(ends[end - 1]!);
    if (matched) {
      captions.set(messages.length - 1, clauses[captions.size]!);
    }
    start = end;
  }
  return { messages, captions: captions.size ? captions : null };
}

// Preserve complete timed tokens. Allow a little extra room for an unbroken
// katakana run, a sung pause or a short tail instead of a one-character message.
function nextBreak(
  words: readonly ZiluxWordTiming[],
  start: number,
  limit: number,
  flexible: boolean,
): number {
  let size = 0;
  let best = -1;
  let bestCost = Infinity;
  for (let i = start; i < words.length; i += 1) {
    const word = words[i]!;
    const length = Array.from(word.text).length;
    if (!flexible && i > start && size + length > limit) return i;
    size += length;
    if (!flexible) continue;
    if (size > limit + 2 && best > start) break;
    const next = words[i + 1];
    if (!next) return words.length;
    if (i === words.length - 2 && Array.from(next.text).length === 1) {
      return best > start && size >= limit + 2 ? best : words.length;
    }
    const left = word.text.slice(-1);
    const right = next.text[0] ?? "";
    if (punctuation.test(right) || /[ぁぃぅぇぉゃゅょっァィゥェォャュョッー]/u.test(right))
      continue;
    if (!next.spaceBefore && katakana.test(left) && katakana.test(right)) continue;
    const particleEnd = /[をにはがもとでのへ]/u.test(left) && han.test(right);
    const pause =
      particleEnd || punctuation.test(left) || next.spaceBefore || next.startMs - word.endMs >= 180;
    const cost = Math.abs(size - limit) - (pause ? 2 : 0) + (size < 2 ? 4 : 0);
    if (cost < bestCost) {
      best = i + 1;
      bestCost = cost;
    }
    if (size >= limit + 2) break;
  }
  return best > start ? best : words.length;
}

// Keep the exact subtitle text, including punctuation. Reject partial or out-of-order tracks.
function timedCaptions(line: ZiluxLineTiming, pieces: HuayuPiece[]): Map<number, string> | null {
  const syllables = line.subtitleSyllables;
  if (!syllables?.length) return null;
  const captions = new Map<number, string>();
  const text = line.translation;
  let cursor = 0;
  let previous = -Infinity;
  let piece = 0;
  let start = 0;
  for (const syllable of syllables) {
    const time = syllable.startTime * 1000;
    const token = syllable.text.trim();
    if (!token) continue;
    const at = text.indexOf(token, cursor);
    if (
      at < 0 ||
      text.slice(cursor, at).trim() ||
      !Number.isFinite(time) ||
      time < previous ||
      time < line.timeMs - 100 ||
      time >= line.timeMs + line.durationMs ||
      !Number.isFinite(syllable.endTime) ||
      syllable.endTime <= syllable.startTime
    )
      return null;
    previous = time;
    const previousPiece = piece;
    while (piece + 1 < pieces.length && time >= pieces[piece + 1]!.words[0]!.startMs) {
      piece += 1;
    }
    if (piece !== previousPiece && cursor > start) {
      captions.set(piece - 1, text.slice(start, at).trim());
      start = at;
    }
    cursor = at + token.length;
  }
  if (text.slice(cursor).trim()) return null;
  captions.set(pieces.length - 1, text.slice(start).trim());
  return captions;
}

// Only accept an ordered match near actual message starts. Width is a rough
// reading weight, never a reason to cut the translation inside a clause.
function clauseCaptions(
  text: string,
  pieces: HuayuPiece[],
  clauses: string[],
): Map<number, string> {
  const last = pieces.length - 1;
  const shared = new Map([[last, text]]);
  if (clauses.length < 2 || clauses.length > pieces.length) return shared;
  const weights = clauses.map((part) =>
    Array.from(part).reduce((sum, char) => sum + (/[a-z0-9]/i.test(char) ? 0.5 : 1), 0),
  );
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const first = pieces[0]!.words[0]!.startMs;
  const duration = pieces[last]!.words.at(-1)!.endMs - first;
  if (duration <= 0) return shared;

  const captions = new Map<number, string>();
  let weight = 0;
  let from = 0;
  for (let i = 0; i < clauses.length - 1; i += 1) {
    weight += weights[i]!;
    let best = -1;
    let error = 0.16;
    for (let j = from + 1; j <= last; j += 1) {
      const ratio = (pieces[j]!.words[0]!.startMs - first) / duration;
      const distance = Math.abs(ratio - weight / total);
      if (distance < error) {
        error = distance;
        best = j;
      }
    }
    if (best < 0) return shared;
    captions.set(best - 1, clauses[i]!);
    from = best;
  }
  captions.set(last, clauses.at(-1)!);
  return captions;
}

export function splitHuayuLine(line: ZiluxLineTiming, limit: number, offset: number): HuayuPiece[] {
  const pieces: HuayuPiece[] = [];
  const text = line.translation.trim();
  const clauses = naturalClauses(text);
  const latin =
    text &&
    /\p{Script=Latin}/u.test(line.text) &&
    !/[^\p{Script=Latin}\p{M}\p{P}\p{Z}\p{N}\p{S}\s]/u.test(line.text)
      ? latinMessageEnds(line.words, limit, clauses)
      : null;
  for (let start = 0; start < line.words.length;) {
    const end =
      latin?.messages[pieces.length] ?? nextBreak(line.words, start, limit, Boolean(text));
    const words = line.words.slice(start, end);
    const head = words[0]!;
    pieces.push({
      timeMs: Math.max(0, head.startMs - offset),
      durationMs: Math.max(600, words.at(-1)!.endMs - head.startMs),
      text: words
        .map((word) => (word.spaceBefore ? " " : "") + word.text)
        .join("")
        .trim(),
      translation: "",
      words,
    });
    start = end;
  }
  if (pieces.length < 2) return [line];
  if (!text) return pieces;

  const captions =
    timedCaptions(line, pieces) ?? latin?.captions ?? clauseCaptions(text, pieces, clauses);
  let start = 0;
  for (const [end, caption] of captions) {
    // Only the last message keeps the caption in history. Earlier messages
    // borrow it while active, so seeking never needs a mutable playback cursor.
    for (let i = start; i < end; i += 1) pieces[i]!.liveTranslation = caption;
    pieces[end]!.translation = caption;
    start = end + 1;
  }
  return pieces;
}
