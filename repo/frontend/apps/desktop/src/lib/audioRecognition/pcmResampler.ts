/** 网易云 AFP 声纹算法要求的固定采样率（Hz）。 */
export const AFP_SAMPLE_RATE = 8_000;

/** 每次提取声纹的音频片段时长（秒）。 */
export const AFP_CLIP_DURATION_SEC = 3;

/** 每次提取声纹所需的采样点数量。 */
export const AFP_CLIP_SAMPLE_COUNT = AFP_SAMPLE_RATE * AFP_CLIP_DURATION_SEC;

const FILE_SCAN_LIMIT_SEC = 30;
const FILE_SCAN_STEP_SEC = 1;

/**
 * 计算单声道 PCM 片段的均方根能量（RMS），用于电平展示和静音检测。
 */
export function computeRms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i];
    sumSquares += sample * sample;
  }
  return Math.sqrt(sumSquares / samples.length);
}

/**
 * 将单声道 PCM 重采样到目标采样率。降采样使用分箱均值降低混叠，升采样使用线性插值。
 */
export function downsampleToTargetRate(
  input: Float32Array,
  inputSampleRate: number,
  targetSampleRate = AFP_SAMPLE_RATE,
): Float32Array {
  if (input.length === 0 || !Number.isFinite(inputSampleRate) || inputSampleRate <= 0) {
    return new Float32Array(0);
  }
  if (inputSampleRate === targetSampleRate) {
    return new Float32Array(input);
  }

  const ratio = inputSampleRate / targetSampleRate;
  const outputLength = Math.floor(input.length / ratio);
  if (outputLength <= 0) return new Float32Array(0);

  const output = new Float32Array(outputLength);
  if (inputSampleRate > targetSampleRate) {
    for (let i = 0; i < outputLength; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(input.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
      let sum = 0;
      for (let j = start; j < end; j++) {
        sum += input[j];
      }
      output[i] = sum / (end - start);
    }
    return output;
  }

  for (let i = 0; i < outputLength; i++) {
    const sourceIndex = i * ratio;
    const low = Math.floor(sourceIndex);
    const high = Math.min(input.length - 1, low + 1);
    const frac = sourceIndex - low;
    output[i] = input[low] * (1 - frac) + input[high] * frac;
  }
  return output;
}

/**
 * 将多声道 PCM 混合为单声道。
 */
export function mixChannelsToMono(channels: readonly Float32Array[]): Float32Array {
  if (channels.length === 0) return new Float32Array(0);
  const length = channels[0].length;
  if (length === 0) return new Float32Array(0);
  if (channels.length === 1) return new Float32Array(channels[0]);

  const mono = new Float32Array(length);
  for (const channel of channels) {
    const usable = Math.min(length, channel.length);
    for (let i = 0; i < usable; i++) {
      mono[i] += channel[i];
    }
  }
  const scale = 1 / channels.length;
  for (let i = 0; i < length; i++) {
    mono[i] *= scale;
  }
  return mono;
}

/**
 * 从本地音频文件解码后的声道数据中提取最适合识曲的 3 秒 8kHz 单声道片段。
 * 超过 3 秒时扫描前 30 秒内能量最高的窗口以跳过静音前奏，不足 3 秒时末尾补零。
 */
export function extractFileRecognitionClip(
  channels: readonly Float32Array[],
  sampleRate: number,
): Float32Array {
  const mono = mixChannelsToMono(channels);
  const resampled = downsampleToTargetRate(mono, sampleRate, AFP_SAMPLE_RATE);

  if (resampled.length <= AFP_CLIP_SAMPLE_COUNT) {
    const padded = new Float32Array(AFP_CLIP_SAMPLE_COUNT);
    padded.set(resampled);
    return padded;
  }

  const scanLimit = Math.min(resampled.length, FILE_SCAN_LIMIT_SEC * AFP_SAMPLE_RATE);
  const maxStart = Math.max(0, scanLimit - AFP_CLIP_SAMPLE_COUNT);
  const step = FILE_SCAN_STEP_SEC * AFP_SAMPLE_RATE;

  let bestStart = 0;
  let bestRms = -1;
  for (let start = 0; start <= maxStart; start += step) {
    const windowSlice = resampled.subarray(start, start + AFP_CLIP_SAMPLE_COUNT);
    const rms = computeRms(windowSlice);
    if (rms > bestRms) {
      bestRms = rms;
      bestStart = start;
    }
  }

  return new Float32Array(resampled.subarray(bestStart, bestStart + AFP_CLIP_SAMPLE_COUNT));
}

/**
 * 从已重采样至 8kHz 的录音 PCM 中挑选能量最高且时间错开的若干 3 秒识别片段。
 * 不足 3 秒时返回单个末尾补零片段。
 */
export function extractRecognitionClips(samples8k: Float32Array, maxClips = 3): Float32Array[] {
  const limit = Math.max(1, Math.floor(maxClips));
  if (samples8k.length <= AFP_CLIP_SAMPLE_COUNT) {
    const padded = new Float32Array(AFP_CLIP_SAMPLE_COUNT);
    padded.set(samples8k);
    return [padded];
  }

  const maxStart = samples8k.length - AFP_CLIP_SAMPLE_COUNT;
  const step = AFP_SAMPLE_RATE;
  const minSpacing = AFP_SAMPLE_RATE * 2;
  const candidates: { start: number; rms: number }[] = [];

  for (let start = 0; start <= maxStart; start += step) {
    candidates.push({
      start,
      rms: computeRms(samples8k.subarray(start, start + AFP_CLIP_SAMPLE_COUNT)),
    });
  }

  if (candidates.length === 0 || candidates[candidates.length - 1].start !== maxStart) {
    candidates.push({
      start: maxStart,
      rms: computeRms(samples8k.subarray(maxStart, maxStart + AFP_CLIP_SAMPLE_COUNT)),
    });
  }

  candidates.sort((a, b) => b.rms - a.rms);

  const selectedStarts: number[] = [];
  for (const candidate of candidates) {
    if (selectedStarts.length >= limit) break;
    if (selectedStarts.every((existing) => Math.abs(existing - candidate.start) >= minSpacing)) {
      selectedStarts.push(candidate.start);
    }
  }

  if (selectedStarts.length < limit) {
    for (const candidate of candidates) {
      if (selectedStarts.length >= limit) break;
      if (!selectedStarts.includes(candidate.start)) {
        selectedStarts.push(candidate.start);
      }
    }
  }

  return selectedStarts.map(
    (start) => new Float32Array(samples8k.subarray(start, start + AFP_CLIP_SAMPLE_COUNT)),
  );
}
