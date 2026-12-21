use anyhow::{ensure, Context, Result};
use ort::{session::Session, value::Tensor};
use rustfft::{num_complex::Complex, FftPlanner};
use serde::Serialize;
use std::{collections::HashMap, f64::consts::TAU, path::Path};

use crate::read_f32_le_samples;

pub const SAMPLE_RATE: usize = 22_050;
pub const N_FFT: usize = 1_024;
pub const HOP: usize = 441;
pub const BINS: usize = 128;
pub const FPS: f64 = 50.0;
pub const CHUNK: usize = 1_500;
pub const BORDER: usize = 6;

const SPECT_BINS: usize = N_FFT / 2 + 1;

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BeatThisResult {
    pub bpm: f64,
    pub confidence: f64,
    pub beats: Vec<f64>,
    pub downbeats: Vec<f64>,
}

/// 预计算的稀疏梅尔滤波器带边界（与 HyPlayer `BeatThisAnalyzer.EnsureFilterbankAsync` 一致）
pub(crate) struct MelFilterbank {
    weights: Vec<f32>,
    band_start: Vec<usize>,
    band_end: Vec<usize>,
}

impl MelFilterbank {
    pub(crate) fn from_slice(weights: Vec<f32>) -> Result<Self> {
        ensure!(
            weights.len() == SPECT_BINS * BINS,
            "mel filterbank 形状不匹配: 期望 {}，实际 {}",
            SPECT_BINS * BINS,
            weights.len()
        );
        let mut band_start = vec![0; BINS];
        let mut band_end = vec![0; BINS];
        for m in 0..BINS {
            let mut start: Option<usize> = None;
            let mut end = 0;
            for k in 0..SPECT_BINS {
                if weights[k * BINS + m] == 0.0 {
                    continue;
                }
                if start.is_none() {
                    start = Some(k);
                }
                end = k + 1;
            }
            match start {
                Some(s) => {
                    band_start[m] = s;
                    band_end[m] = end;
                }
                None => {
                    band_start[m] = 0;
                    band_end[m] = 0;
                }
            }
        }
        Ok(Self {
            weights,
            band_start,
            band_end,
        })
    }

    pub(crate) fn load(path: &Path) -> Result<Self> {
        let weights = read_f32_le_samples(path)?;
        Self::from_slice(weights)
    }
}

/// 计算 Beat This! 对数梅尔谱（22050 Hz 单声道 -> 1024 点周期 Hann FFT，hop=441，ln(1+1000*mel)）
pub(crate) fn mel_spectrogram(mono: &[f32], filterbank: &MelFilterbank) -> (Vec<f32>, usize) {
    let count = mono.len();
    let frames = count / HOP + 1;
    let window: Vec<f32> = (0..N_FFT)
        .map(|i| (0.5 - 0.5 * (TAU * i as f64 / N_FFT as f64).cos()) as f32)
        .collect();
    let norm = 1.0_f32 / (N_FFT as f32).sqrt();
    let fft = FftPlanner::<f32>::new().plan_fft_forward(N_FFT);
    let mut buffer = vec![Complex::new(0.0_f32, 0.0_f32); N_FFT];
    let mut scratch = vec![Complex::new(0.0_f32, 0.0_f32); fft.get_inplace_scratch_len()];
    let mut magnitude = vec![0.0_f32; SPECT_BINS];
    let mut output = vec![0.0_f32; frames * BINS];

    for f in 0..frames {
        let center = (f * HOP) as isize - (N_FFT / 2) as isize;
        for i in 0..N_FFT {
            let mut index = center + i as isize;
            if index < 0 {
                index = -index;
            }
            if index >= count as isize {
                index = 2 * (count as isize - 1) - index;
            }
            let clamped = index.clamp(0, count.saturating_sub(1) as isize) as usize;
            buffer[i] = Complex::new(mono[clamped] * window[i], 0.0);
        }
        fft.process_with_scratch(&mut buffer, &mut scratch);
        for k in 0..SPECT_BINS {
            let c = buffer[k];
            magnitude[k] = (c.re * c.re + c.im * c.im).sqrt() * norm;
        }
        let row = f * BINS;
        for m in 0..BINS {
            let mut sum = 0.0_f32;
            for k in filterbank.band_start[m]..filterbank.band_end[m] {
                sum += magnitude[k] * filterbank.weights[k * BINS + m];
            }
            output[row + m] = (1.0 + 1000.0 * sum).ln();
        }
    }
    (output, frames)
}

/// 分块运行 `beat_this.onnx` 推理（输入 `"spect"` `[1, 1500, 128]`，输出 `"beat"` / `"downbeat"`）
fn infer(session: &mut Session, spect: &[f32], frames: usize) -> Result<(Vec<f32>, Vec<f32>)> {
    let mut beat = vec![0.0_f32; frames];
    let mut down = vec![0.0_f32; frames];
    let mut filled = vec![false; frames];

    let mut starts = Vec::new();
    let mut s = -(BORDER as isize);
    while s < frames as isize - BORDER as isize {
        starts.push(s);
        s += (CHUNK - 2 * BORDER) as isize;
    }
    if frames > CHUNK {
        if let Some(last) = starts.last_mut() {
            if *last + CHUNK as isize > frames as isize {
                *last = frames as isize - CHUNK as isize + BORDER as isize;
            }
        }
    }

    let mut buffer = vec![0.0_f32; CHUNK * BINS];
    for start in starts {
        buffer.fill(0.0);
        for t in 0..CHUNK {
            let src = start + t as isize;
            if src < 0 || src >= frames as isize {
                continue;
            }
            let src_u = src as usize;
            buffer[t * BINS..(t + 1) * BINS]
                .copy_from_slice(&spect[src_u * BINS..(src_u + 1) * BINS]);
        }
        let input = Tensor::from_array(([1, CHUNK, BINS], buffer.clone()))?;
        let results = session.run(ort::inputs!["spect" => input])?;
        let (_, beat_out) = results
            .get("beat")
            .context("beat_this 模型缺少输出张量 beat")?
            .try_extract_tensor::<f32>()?;
        let (_, down_out) = results
            .get("downbeat")
            .context("beat_this 模型缺少输出张量 downbeat")?
            .try_extract_tensor::<f32>()?;
        ensure!(beat_out.len() >= CHUNK, "beat 输出长度不足");
        ensure!(down_out.len() >= CHUNK, "downbeat 输出长度不足");

        for t in BORDER..(CHUNK - BORDER) {
            let dst = start + t as isize;
            if dst < 0 || dst >= frames as isize {
                continue;
            }
            let dst_u = dst as usize;
            if filled[dst_u] {
                continue;
            }
            beat[dst_u] = beat_out[t];
            down[dst_u] = down_out[t];
            filled[dst_u] = true;
        }
    }

    Ok((beat, down))
}

/// 局部最大值寻峰并合并相邻两帧平顶峰
pub(crate) fn pick_peaks(logits: &[f32]) -> Vec<f64> {
    let mut peaks = Vec::new();
    for i in 0..logits.len() {
        if logits[i] <= 0.0 {
            continue;
        }
        let lo = i.saturating_sub(3);
        let hi = (i + 3).min(logits.len() - 1);
        let mut is_max = true;
        for &val in &logits[lo..=hi] {
            if val > logits[i] {
                is_max = false;
                break;
            }
        }
        if is_max {
            peaks.push(i);
        }
    }

    let mut result = Vec::with_capacity(peaks.len());
    let mut i = 0;
    while i < peaks.len() {
        if i + 1 < peaks.len() && peaks[i + 1] - peaks[i] <= 1 {
            result.push((peaks[i] + peaks[i + 1]) as f64 / 2.0 / FPS);
            i += 2;
        } else {
            result.push(peaks[i] as f64 / FPS);
            i += 1;
        }
    }
    result
}

/// 估算基准拍间隔（秒），与 HyPlayer `BeatThisAnalyzer.BasePeriod` 保持一致
pub(crate) fn base_period(beats: &[f64]) -> f64 {
    let ibis: Vec<f64> = beats
        .windows(2)
        .map(|w| w[1] - w[0])
        .filter(|&x| x > 0.2 && x < 2.0)
        .collect();
    if ibis.is_empty() {
        return 0.5;
    }

    let mut bins: HashMap<i32, usize> = HashMap::new();
    for &ibi in &ibis {
        let bin = (ibi / 0.02).round() as i32;
        *bins.entry(bin).or_insert(0) += 1;
    }

    let mut mode_bin = 0;
    let mut mode_score = 0;
    for &k in bins.keys() {
        let score = bins.get(&(k - 1)).copied().unwrap_or(0)
            + bins.get(&k).copied().unwrap_or(0)
            + bins.get(&(k + 1)).copied().unwrap_or(0);
        if score > mode_score || (score == mode_score && k < mode_bin) {
            mode_score = score;
            mode_bin = k;
        }
    }
    let mode = mode_bin as f64 * 0.02;

    let share = |period: f64| -> f64 {
        let hits = ibis
            .iter()
            .filter(|&&x| (x - period).abs() <= period * 0.08)
            .count();
        hits as f64 / ibis.len() as f64
    };
    let center = |period: f64| -> f64 {
        let mut near: Vec<f64> = ibis
            .iter()
            .copied()
            .filter(|&x| (x - period).abs() <= period * 0.08)
            .collect();
        if near.is_empty() {
            return period;
        }
        near.sort_by(|a, b| a.total_cmp(b));
        near[near.len() / 2]
    };

    for candidate in [mode / 2.0, mode, mode * 2.0] {
        if !(0.25..=1.5).contains(&candidate) {
            continue;
        }
        if share(candidate) >= 0.2 {
            return center(candidate);
        }
    }
    center(mode)
}

/// 清理过密弱峰并插值补齐 2–4 倍缺失节拍
pub(crate) fn clean_grid(peaks: &[f64], logits: &[f32], period: f64) -> Vec<f64> {
    if peaks.is_empty() {
        return Vec::new();
    }
    let max_idx = logits.len().saturating_sub(1);
    let strength = |t: f64| -> f32 {
        let idx = (t * FPS).round().clamp(0.0, max_idx as f64) as usize;
        logits[idx]
    };

    let mut kept = Vec::with_capacity(peaks.len());
    kept.push(peaks[0]);
    for &p in &peaks[1..] {
        let last = *kept.last().unwrap();
        if p - last < period * 0.6 {
            if strength(p) > strength(last) {
                *kept.last_mut().unwrap() = p;
            }
            continue;
        }
        kept.push(p);
    }

    let mut filled = Vec::with_capacity(kept.len() * 2);
    filled.push(kept[0]);
    for i in 1..kept.len() {
        let prev = kept[i - 1];
        let curr = kept[i];
        let gap = curr - prev;
        let multiple = (gap / period).round() as i32;
        if (2..=4).contains(&multiple) && (gap - multiple as f64 * period).abs() <= period * 0.12 {
            for k in 1..multiple {
                filled.push(prev + gap * k as f64 / multiple as f64);
            }
        }
        filled.push(curr);
    }
    filled
}

/// 对最长稳定节拍段做最小二乘线性回归得到稳态拍间隔
pub(crate) fn steady_period(beats: &[f64], period: f64) -> f64 {
    let mut best_start = 0;
    let mut best_len = 0;
    let mut start = 0;
    for i in 1..=beats.len() {
        let steady = i < beats.len() && (beats[i] - beats[i - 1] - period).abs() <= period * 0.1;
        if steady {
            continue;
        }
        if i - start > best_len {
            best_len = i - start;
            best_start = start;
        }
        start = i;
    }
    if best_len < 16 {
        return 0.0;
    }

    let mut sum_x = 0.0_f64;
    let mut sum_y = 0.0_f64;
    let mut sum_xy = 0.0_f64;
    let mut sum_xx = 0.0_f64;
    for i in 0..best_len {
        let x = i as f64;
        let y = beats[best_start + i];
        sum_x += x;
        sum_y += y;
        sum_xy += x * y;
        sum_xx += x * x;
    }
    let n = best_len as f64;
    let denom = n * sum_xx - sum_x * sum_x;
    if denom.abs() < 1e-12 {
        return 0.0;
    }
    let slope = (n * sum_xy - sum_x * sum_y) / denom;
    if slope > 0.0 {
        slope
    } else {
        0.0
    }
}

fn nearest_index(sorted: &[f64], value: f64) -> usize {
    match sorted.binary_search_by(|probe| probe.total_cmp(&value)) {
        Ok(idx) => idx,
        Err(0) => 0,
        Err(idx) if idx >= sorted.len() => sorted.len() - 1,
        Err(idx) => {
            if value - sorted[idx - 1] <= sorted[idx] - value {
                idx - 1
            } else {
                idx
            }
        }
    }
}

fn confidence(logits: &[f32], beats: &[f64], sorted_ibis: &[f64], median: f64) -> f64 {
    let max_idx = logits.len().saturating_sub(1);
    let salience: f64 = beats
        .iter()
        .map(|&b| {
            let idx = (b * FPS).round().clamp(0.0, max_idx as f64) as usize;
            1.0 / (1.0 + (-f64::from(logits[idx])).exp())
        })
        .sum::<f64>()
        / beats.len() as f64;

    let skip = sorted_ibis.len() / 10;
    let take = (sorted_ibis.len() * 8 / 10).max(1);
    let inner: Vec<f64> = sorted_ibis.iter().copied().skip(skip).take(take).collect();
    let average: f64 = inner.iter().sum::<f64>() / inner.len() as f64;
    let variance: f64 = inner
        .iter()
        .map(|&x| (x - average) * (x - average))
        .sum::<f64>()
        / inner.len().saturating_sub(1).max(1) as f64;
    let std = variance.sqrt();
    let regularity = (1.0 - std / (0.1 * median.max(1e-6))).clamp(0.0, 1.0);
    ((0.5 * salience + 0.5 * regularity) * 1000.0).round() / 1000.0
}

/// 将 Beat This! 输出的 beat/downbeat logits 转换为节拍网格、稳态 BPM 与置信度
pub(crate) fn postprocess(beat_logits: &[f32], down_logits: &[f32]) -> Result<BeatThisResult> {
    let peaks = pick_peaks(beat_logits);
    ensure!(peaks.len() >= 8, "检测到的节拍峰数量不足: {}", peaks.len());
    let period = base_period(&peaks);
    let beats = clean_grid(&peaks, beat_logits, period);
    ensure!(beats.len() >= 2, "清洗后的节拍网格不足");

    let mut downbeats: Vec<f64> = pick_peaks(down_logits)
        .into_iter()
        .map(|t| beats[nearest_index(&beats, t)])
        .collect();
    downbeats.sort_by(|a, b| a.total_cmp(b));
    downbeats.dedup_by(|a, b| (*a - *b).abs() < 1e-9);

    let mut ibis: Vec<f64> = beats.windows(2).map(|w| w[1] - w[0]).collect();
    ibis.sort_by(|a, b| a.total_cmp(b));
    let median = ibis[ibis.len() / 2];
    ensure!(median > 0.0 && median.is_finite(), "无效的中位拍间隔");

    let steady = steady_period(&beats, period);
    let bpm = if steady > 0.0 {
        60.0 / steady
    } else {
        60.0 / median
    };
    let conf = confidence(beat_logits, &beats, &ibis, median);

    Ok(BeatThisResult {
        bpm,
        confidence: conf,
        beats,
        downbeats,
    })
}

pub fn run(session: &mut Session, mono: &[f32], aux_path: &Path) -> Result<BeatThisResult> {
    ensure!(
        mono.len() >= SAMPLE_RATE * 5,
        "beat_this 需要至少 5 秒的 22050 Hz 单声道 PCM"
    );
    let filterbank = MelFilterbank::load(aux_path)?;
    let (spect, frames) = mel_spectrogram(mono, &filterbank);
    let (beat_logits, down_logits) = infer(session, &spect, frames)?;
    postprocess(&beat_logits, &down_logits)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mel_spectrogram_computes_expected_frame_count_and_floor() {
        let mut weights = vec![0.0_f32; SPECT_BINS * BINS];
        // Put unity weight on bin 20 (~430 Hz) into band 10
        weights[20 * BINS + 10] = 1.0;
        let fb = MelFilterbank::from_slice(weights).unwrap();

        let silence = vec![0.0_f32; SAMPLE_RATE * 2];
        let (spect_silent, frames) = mel_spectrogram(&silence, &fb);
        assert_eq!(frames, (SAMPLE_RATE * 2) / HOP + 1);
        assert_eq!(spect_silent.len(), frames * BINS);
        assert!(spect_silent.iter().all(|&v| v == 0.0));

        let tone: Vec<f32> = (0..SAMPLE_RATE * 2)
            .map(|i| (TAU * 430.66 * i as f64 / SAMPLE_RATE as f64).sin() as f32)
            .collect();
        let (spect_tone, _) = mel_spectrogram(&tone, &fb);
        assert!(spect_tone[50 * BINS + 10] > 1.0);
        assert_eq!(spect_tone[50 * BINS + 11], 0.0);
    }

    #[test]
    fn pick_peaks_merges_adjacent_equal_peaks() {
        let mut logits = vec![-1.0_f32; 100];
        logits[10] = 3.0;
        logits[11] = 3.0;
        logits[35] = 4.0;
        let peaks = pick_peaks(&logits);
        assert_eq!(peaks.len(), 2);
        assert!((peaks[0] - 10.5 / FPS).abs() < 1e-9);
        assert!((peaks[1] - 35.0 / FPS).abs() < 1e-9);
    }

    #[test]
    fn postprocess_recovers_120_bpm_fills_gaps_and_aligns_downbeats() {
        // 120 BPM = 0.5 s = 25 frames at 50 fps
        let total_frames = 600;
        let mut beat_logits = vec![-4.0_f32; total_frames];
        let mut down_logits = vec![-4.0_f32; total_frames];

        for b in 0..22 {
            // Deliberately drop beat #8 to exercise CleanGrid interpolation
            if b == 8 {
                continue;
            }
            let frame = 25 + b * 25;
            beat_logits[frame] = 5.0;
            if b % 4 == 0 {
                // Slightly offset downbeat peak by 1 frame to verify NearestIndex snap
                down_logits[frame + 1] = 5.0;
            }
        }
        // Inject a weak spurious peak close to beat #3
        beat_logits[25 + 3 * 25 + 5] = 1.0;

        let result = postprocess(&beat_logits, &down_logits).unwrap();
        assert!(
            (result.bpm - 120.0).abs() < 0.1,
            "expected ~120 BPM, got {}",
            result.bpm
        );
        assert!(
            result.confidence > 0.9,
            "expected high confidence, got {}",
            result.confidence
        );
        assert_eq!(result.beats.len(), 22);
        assert!((result.beats[8] - (25 + 8 * 25) as f64 / FPS).abs() < 1e-6);
        assert_eq!(result.downbeats.len(), 5);
        for db in &result.downbeats {
            assert!(result.beats.iter().any(|b| (b - db).abs() < 1e-9));
        }
    }

    #[test]
    fn base_period_handles_double_and_half_time() {
        let fast_beats: Vec<f64> = (0..20).map(|i| i as f64 * 0.25).collect();
        let period = base_period(&fast_beats);
        assert!((period - 0.25).abs() < 0.02);

        let slow_beats: Vec<f64> = (0..12).map(|i| i as f64 * 1.0).collect();
        let period_slow = base_period(&slow_beats);
        assert!((period_slow - 0.5).abs() < 0.02 || (period_slow - 1.0).abs() < 0.02);
    }
}
