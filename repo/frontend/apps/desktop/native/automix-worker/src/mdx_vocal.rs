use anyhow::{ensure, Context, Result};
use ort::{session::Session, value::Tensor};
use rustfft::{num_complex::Complex, Fft, FftPlanner};
use serde::Serialize;
use std::{f64::consts::TAU, sync::Arc};

pub const SAMPLE_RATE: usize = 44_100;
pub const N_FFT: usize = 7_680;
pub const HOP: usize = 1_024;
pub const DIM_F: usize = 3_072;
pub const DIM_T: usize = 256;
pub const MARGIN: usize = 16;
pub const STEP_SEC: f64 = 0.1;
const CURVE_RATE: f64 = 10.0;

/// 紧凑的 100 ms 人声活动时间线曲线（绝不包含任何音频分轨样本）
#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MdxVocalResult {
    pub offset_sec: f64,
    pub step_sec: f64,
    pub values: Vec<f64>,
}

/// 将一段立体声窗口写入 `[1, 4, DIM_F, DIM_T]` 张量（布局 `[L_re, L_im, R_re, R_im]`，跳过 0..3 bin）
#[allow(clippy::too_many_arguments)]
pub(crate) fn fill_stft_block(
    stereo: &[f32],
    count: usize,
    start: usize,
    frames: usize,
    window: &[f32],
    fft: &Arc<dyn Fft<f32>>,
    buffer: &mut [Complex<f32>],
    scratch: &mut [Complex<f32>],
    block: &mut [f32],
) {
    block.fill(0.0);
    for t in 0..DIM_T {
        let frame = start + t;
        if frame >= frames {
            break;
        }
        let center = (frame * HOP) as isize - (N_FFT / 2) as isize;
        for channel in 0..2 {
            for i in 0..N_FFT {
                let mut index = center + i as isize;
                if index < 0 {
                    index = -index;
                }
                if index >= count as isize {
                    index = 2 * (count as isize - 1) - index;
                }
                let clamped = index.clamp(0, count.saturating_sub(1) as isize) as usize;
                buffer[i] = Complex::new(stereo[clamped * 2 + channel] * window[i], 0.0);
            }
            fft.process_with_scratch(buffer, scratch);
            let re_plane = channel * 2 * DIM_F;
            let im_plane = re_plane + DIM_F;
            for k in 3..DIM_F {
                block[(re_plane + k) * DIM_T + t] = buffer[k].re;
                block[(im_plane + k) * DIM_T + t] = buffer[k].im;
            }
        }
    }
}

fn separate_energies(session: &mut Session, stereo: &[f32]) -> Result<(Vec<f64>, Vec<f64>)> {
    let count = stereo.len() / 2;
    let peak = stereo
        .iter()
        .fold(0.0_f32, |acc, &sample| acc.max(sample.abs()));
    let gain = if peak > 0.9 { 0.9 / peak } else { 1.0 };
    let frames = count / HOP + 1;

    let fft = FftPlanner::<f32>::new().plan_fft_forward(N_FFT);
    let window: Vec<f32> = (0..N_FFT)
        .map(|i| (0.5 - 0.5 * (TAU * i as f64 / N_FFT as f64).cos()) as f32 * gain)
        .collect();
    let mut buffer = vec![Complex::new(0.0_f32, 0.0_f32); N_FFT];
    let mut scratch = vec![Complex::new(0.0_f32, 0.0_f32); fft.get_inplace_scratch_len()];
    let mut vocal = vec![0.0_f64; frames];
    let mut mix = vec![0.0_f64; frames];
    let mut block = vec![0.0_f32; 4 * DIM_F * DIM_T];
    let step = DIM_T - 2 * MARGIN;

    let mut start = 0;
    loop {
        let last = start + DIM_T >= frames;
        fill_stft_block(
            stereo,
            count,
            start,
            frames,
            &window,
            &fft,
            &mut buffer,
            &mut scratch,
            &mut block,
        );

        let input = Tensor::from_array(([1, 4, DIM_F, DIM_T], block.clone()))?;
        let results = session.run(ort::inputs!["input" => input])?;
        let (_, output) = results
            .get("output")
            .context("mdx_vocal 模型缺少输出张量 output")?
            .try_extract_tensor::<f32>()?;
        ensure!(
            output.len() == 4 * DIM_F * DIM_T,
            "mdx_vocal 输出尺寸不匹配: 期望 {}, 实际 {}",
            4 * DIM_F * DIM_T,
            output.len()
        );

        let keep_from = if start == 0 { 0 } else { MARGIN };
        let keep_to = if last { DIM_T } else { DIM_T - MARGIN };
        for t in keep_from..keep_to {
            let frame = start + t;
            if frame >= frames {
                break;
            }
            let mut v = 0.0_f64;
            let mut m = 0.0_f64;
            for plane in 0..(4 * DIM_F) {
                if plane % DIM_F < 3 {
                    continue;
                }
                let idx = plane * DIM_T + t;
                let o = f64::from(output[idx]);
                let x = f64::from(block[idx]);
                v += o * o;
                m += x * x;
            }
            vocal[frame] = v;
            mix[frame] = m;
        }
        if last {
            break;
        }
        start += step;
    }

    Ok((vocal, mix))
}

/// 对能量序列做半径为 `radius` 的对称滑动平均（与 HyPlayer `MdxVocalAnalyzer.Smooth` 一致）
pub(crate) fn smooth(values: &[f64], radius: usize) -> Vec<f64> {
    let n = values.len();
    let mut result = vec![0.0_f64; n];
    if n == 0 {
        return result;
    }
    let mut sum = 0.0_f64;
    let mut count: usize = 0;
    let window = 2 * radius + 1;
    for i in 0..(n + radius) {
        if i < n {
            sum += values[i];
            count += 1;
        }
        if i >= window {
            sum -= values[i - window];
            count -= 1;
        }
        if i >= radius {
            let center = i - radius;
            if center < n {
                result[center] = sum / count.max(1) as f64;
            }
        }
    }
    result
}

/// 将逐帧人声/混音能量平滑（±0.2 s）并压缩为 100 ms `VocalActivityCurve`
pub(crate) fn measure(vocal: &[f64], mix: &[f64], offset_seconds: f64) -> MdxVocalResult {
    let seconds_per_frame = HOP as f64 / SAMPLE_RATE as f64;
    let radius = (0.2 / seconds_per_frame).round() as usize;
    let smooth_vocal = smooth(vocal, radius);
    let smooth_mix = smooth(mix, radius);
    let loudest = smooth_mix
        .iter()
        .copied()
        .fold(0.0_f64, |acc, v| acc.max(v));
    let floor = loudest * 10.0_f64.powf(-20.0 / 10.0);

    let curve_len = (vocal.len() as f64 * seconds_per_frame * CURVE_RATE) as usize;
    let mut values = Vec::with_capacity(curve_len);
    if !vocal.is_empty() {
        for i in 0..curve_len {
            let frame = ((i as f64 / CURVE_RATE / seconds_per_frame) as usize)
                .min(vocal.len() - 1);
            let ratio = if smooth_mix[frame] > floor {
                smooth_vocal[frame] / (smooth_mix[frame] + 1e-12)
            } else {
                0.0
            };
            values.push((ratio.clamp(0.0, 1.0) * 1000.0).round() / 1000.0);
        }
    }

    MdxVocalResult {
        offset_sec: offset_seconds,
        step_sec: STEP_SEC,
        values,
    }
}

pub fn run(
    session: &mut Session,
    stereo: &[f32],
    offset_seconds: f64,
) -> Result<MdxVocalResult> {
    ensure!(
        stereo.len().is_multiple_of(2) && stereo.len() >= SAMPLE_RATE * 2 * 3,
        "mdx_vocal 需要至少 3 秒的 44100 Hz 交错双声道 PCM"
    );
    let (vocal, mix) = separate_energies(session, stereo)?;
    Ok(measure(&vocal, &mix, offset_seconds))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn smooth_matches_symmetric_moving_average_with_edges() {
        let input = vec![0.0, 0.0, 3.0, 0.0, 0.0];
        let out = smooth(&input, 1);
        assert!((out[0] - 0.0).abs() < 1e-9);
        assert!((out[1] - 1.0).abs() < 1e-9);
        assert!((out[2] - 1.0).abs() < 1e-9);
        assert!((out[3] - 1.0).abs() < 1e-9);
        assert!((out[4] - 0.0).abs() < 1e-9);

        assert!(smooth(&[], 3).is_empty());
    }

    #[test]
    fn measure_outputs_100ms_curve_respects_floor_and_caps_ratio() {
        // ~4 seconds of STFT frames at 44100/1024 ≈ 43.066 fps
        let frames = 173;
        let mut vocal = vec![0.0_f64; frames];
        let mut mix = vec![1.0_f64; frames];
        // Active vocal region in middle (~50% ratio, plus an over-unity spike capped to 1.0)
        for v in &mut vocal[60..120] {
            *v = 0.5;
        }
        vocal[90] = 5.0;
        // Quiet tail below -20 dB floor (floor = 0.01)
        for m in &mut mix[140..] {
            *m = 0.001;
        }
        for v in &mut vocal[140..] {
            *v = 0.001;
        }

        let curve = measure(&vocal, &mix, 12.5);
        assert_eq!(curve.offset_sec, 12.5);
        assert_eq!(curve.step_sec, 0.1);
        assert!(curve.values.len() >= 38 && curve.values.len() <= 42);
        assert!(curve.values.iter().all(|&v| (0.0..=1.0).contains(&v)));
        // Early instrumental region near 0
        assert!(curve.values[0] < 0.05);
        // Mid vocal region clearly active
        assert!(curve.values[20] > 0.45);
        // Quiet tail gated to 0 by -20 dB floor
        assert_eq!(*curve.values.last().unwrap(), 0.0);
    }

    #[test]
    fn fill_stft_block_populates_four_planes_and_skips_dc_bins() {
        let count = 2048;
        let mut stereo = vec![0.0_f32; count * 2];
        for i in 0..count {
            let s = (TAU * 1000.0 * i as f64 / SAMPLE_RATE as f64).sin() as f32;
            stereo[i * 2] = s;
            stereo[i * 2 + 1] = 0.0;
        }
        let fft = FftPlanner::<f32>::new().plan_fft_forward(N_FFT);
        let window: Vec<f32> = (0..N_FFT)
            .map(|i| (0.5 - 0.5 * (TAU * i as f64 / N_FFT as f64).cos()) as f32)
            .collect();
        let mut buffer = vec![Complex::new(0.0_f32, 0.0_f32); N_FFT];
        let mut scratch = vec![Complex::new(0.0_f32, 0.0_f32); fft.get_inplace_scratch_len()];
        let mut block = vec![0.0_f32; 4 * DIM_F * DIM_T];

        fill_stft_block(
            &stereo,
            count,
            0,
            2,
            &window,
            &fft,
            &mut buffer,
            &mut scratch,
            &mut block,
        );

        // DC / bins 0..3 must remain strictly 0 across all 4 planes
        for plane in 0..4 {
            for k in 0..3 {
                assert_eq!(block[(plane * DIM_F + k) * DIM_T], 0.0);
            }
        }
        // Left channel (planes 0,1) should carry energy around 1 kHz (bin ~174)
        let left_energy: f32 = (3..DIM_F)
            .map(|k| {
                let re = block[k * DIM_T];
                let im = block[(DIM_F + k) * DIM_T];
                re * re + im * im
            })
            .sum();
        // Right channel (planes 2,3) was silence
        let right_energy: f32 = (3..DIM_F)
            .map(|k| {
                let re = block[(2 * DIM_F + k) * DIM_T];
                let im = block[(3 * DIM_F + k) * DIM_T];
                re * re + im * im
            })
            .sum();
        assert!(left_energy > 100.0);
        assert!(right_energy < 1e-6);
    }
}
