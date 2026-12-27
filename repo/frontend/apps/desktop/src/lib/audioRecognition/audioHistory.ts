import { AFP_SAMPLE_RATE, computeRms } from "@/lib/audioRecognition/pcmResampler";

/** 40 ms 一行，44.1 / 48 kHz 的原始帧都能完整降采样成 320 个点。 */
export const FRAME_RATE = 25;
export const AUDIO_CAPTURE_MAX_MS = 12_000;
export const HISTORY_ROWS = (AUDIO_CAPTURE_MAX_MS / 1000) * FRAME_RATE;
export const HISTORY_COLUMNS = 256;
export const ROW_BYTES = HISTORY_COLUMNS * 4;

/** 把微弱的麦克风电压也保留在刻纹里，强音逐渐饱和。 */
function compress(value: number) {
  const magnitude = Math.abs(value);
  return Math.sign(value) * Math.sqrt(magnitude / (0.07 + magnitude));
}

/**
 * 纹理的 CPU 镜像。每行按角度展开有符号波形、对数频谱、帧能量和局部包络。
 * 写入由收音驱动，和画布是否可见、是否限帧无关。停止写入即保留整张声纹盘。
 */
export class AudioHistory {
  readonly data = new Uint8Array(ROW_BYTES * HISTORY_ROWS);
  private readonly listeners = new Set<() => void>();
  private readonly profile = new Float32Array(HISTORY_COLUMNS);
  written = 0;
  generation = 0;

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  reset() {
    this.written = 0;
    this.generation++;
    this.data.fill(0);
    this.listeners.forEach((listener) => listener());
  }

  append(wave: Float32Array, spectrum?: Uint8Array, rate = AFP_SAMPLE_RATE) {
    const offset = (this.written % HISTORY_ROWS) * ROW_BYTES;
    const previous = (offset + this.data.length - ROW_BYTES) % this.data.length;
    const level = compress(computeRms(wave));
    const last = this.data[previous + 2] / 255;
    const envelope = last + (level - last) * (level > last ? 0.74 : 0.26);
    const size = spectrum?.length ?? 0;
    const topHz = Math.min(14_000, rate / 2);
    const binStep = Math.pow(topHz / 36, 1 / HISTORY_COLUMNS);
    let bin = (2 * size * 36) / rate;
    const stride = wave.length / HISTORY_COLUMNS;

    for (let x = 0; x < HISTORY_COLUMNS; x++) {
      const phase = x / HISTORY_COLUMNS;
      const index = offset + x * 4;
      const start = Math.floor(x * stride);
      const end = Math.floor((x + 1) * stride);
      let sum = 0;
      let peak = 0;
      for (let i = start; i < end; i++) {
        sum += wave[i];
        peak = Math.max(peak, Math.abs(wave[i]));
      }

      // 两端平滑收口，避免把采样窗首尾的不连续画成一条径向裂痕。
      const taper = Math.min(1, Math.min(phase, 1 - phase) * 24);
      const signed = compress(sum / Math.max(1, end - start)) * taper;
      let harmonic = 0;
      if (spectrum) {
        const low = Math.floor(bin);
        const a = spectrum[low] ?? 0;
        const b = spectrum[low + 1] ?? a;
        let strength = a + (b - a) * (bin - low);
        const next = bin * binStep;
        // 高频处一个角度格可覆盖多个 FFT 格，取峰值保留窄带谐波。
        if (next - bin > 1) {
          for (let i = low + 1; i < next && i < size; i++) {
            strength = Math.max(strength, spectrum[i]);
          }
        }
        harmonic = (strength / 255) * taper;
        bin = next;
      }

      this.data[index] = Math.round(128 + signed * 127);
      this.data[index + 1] = Math.round(harmonic * 255);
      this.data[index + 2] = Math.floor(envelope * 255);
      this.profile[x] = compress(peak) * 0.36 + Math.abs(signed) * 0.18 + harmonic * 0.46;
    }

    // 环形滑窗只平滑地形，原始波形和频谱仍可用于细刻线。
    const radius = 8;
    let total = 0;
    for (let i = -radius; i <= radius; i++) {
      total += this.profile[(i + HISTORY_COLUMNS) % HISTORY_COLUMNS];
    }
    for (let x = 0; x < HISTORY_COLUMNS; x++) {
      const value = (total * 255) / (radius * 2 + 1);
      const lastValue = this.data[previous + x * 4 + 3];
      this.data[offset + x * 4 + 3] = Math.floor(lastValue * 0.62 + value * 0.38);
      total +=
        this.profile[(x + radius + 1) % HISTORY_COLUMNS] -
        this.profile[(x - radius + HISTORY_COLUMNS) % HISTORY_COLUMNS];
    }
    this.written++;
    this.listeners.forEach((listener) => listener());
  }

  /** 文件匹配时沿用实际送入 AFP 的片段，仅绘制 PCM，不补造频谱。 */
  loadClip(clip: Float32Array) {
    this.reset();
    const width = AFP_SAMPLE_RATE / FRAME_RATE;
    for (let i = 0; i < clip.length; i += width) {
      this.append(clip.subarray(i, i + width));
    }
  }
}
