//! 零分配双声道 Biquad 扫频滤波器（HPF / LPF）。
//!
//! 专用于 `TransitionSource` 的 `FilterCut` / `FilterBlend` / `FilterBeats` 实时过渡。
//! 全部状态内联在栈上（无堆分配），采用 Direct Form II Transposed 结构，
//! 在帧边界以对数频率域平滑插值更新 RBJ 系数，并严格限制截止频率在安全 Nyquist 区间内。

use std::f32::consts::{FRAC_1_SQRT_2, TAU};

/// 安全归一化截止频率上限（严格低于 Nyquist 0.5，防止极点逼近 z=-1 发散）
pub const MAX_NORMALIZED_CUTOFF: f32 = 0.45;
/// 绝对最小截止频率（Hz）
pub const MIN_CUTOFF_HZ: f32 = 20.0;
/// Q 值安全范围
pub const MIN_Q: f32 = 0.5;
pub const MAX_Q: f32 = 4.0;
/// 立体声最大内联声道数
const MAX_STEREO_CHANNELS: usize = 2;
/// 极小值归零阈值，避免次正规数拖慢实时回调
const DENORMAL_FLUSH: f32 = 1e-20;
/// 对数截止频率平滑时间常数（秒）
const SMOOTH_TAU_SECONDS: f32 = 0.008;

/// 扫频滤波器类型
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SweepFilterMode {
    LowPass,
    HighPass,
}

impl SweepFilterMode {
    /// 解析契约字符串
    pub fn parse(label: &str) -> Option<Self> {
        match label {
            "lpf" => Some(Self::LowPass),
            "hpf" => Some(Self::HighPass),
            _ => None,
        }
    }
}

/// 扫频滤波器配置（控制线程验证后传入实时回调）
#[derive(Clone, Copy, Debug)]
pub struct SweepFilterSpec {
    pub mode: SweepFilterMode,
    pub start_hz: f32,
    pub end_hz: f32,
    pub q: f32,
}

impl Default for SweepFilterSpec {
    fn default() -> Self {
        Self {
            mode: SweepFilterMode::HighPass,
            start_hz: MIN_CUTOFF_HZ,
            end_hz: 1200.0,
            q: FRAC_1_SQRT_2,
        }
    }
}

#[derive(Clone, Copy, Debug, Default)]
struct BiquadCoeffs {
    b0: f32,
    b1: f32,
    b2: f32,
    a1: f32,
    a2: f32,
}

impl BiquadCoeffs {
    fn compute(mode: SweepFilterMode, cutoff_hz: f32, sample_rate: f32, q: f32) -> Self {
        let omega = TAU * cutoff_hz / sample_rate;
        let (sin_w, cos_w) = omega.sin_cos();
        let alpha = sin_w / (2.0 * q);
        let inv_a0 = 1.0 / (1.0 + alpha);
        let (b0, b1, b2) = match mode {
            SweepFilterMode::LowPass => {
                let one_minus_cos = 1.0 - cos_w;
                let half = one_minus_cos * 0.5 * inv_a0;
                (half, one_minus_cos * inv_a0, half)
            }
            SweepFilterMode::HighPass => {
                let one_plus_cos = 1.0 + cos_w;
                let half = one_plus_cos * 0.5 * inv_a0;
                (half, -one_plus_cos * inv_a0, half)
            }
        };
        let a1 = -2.0 * cos_w * inv_a0;
        let a2 = (1.0 - alpha) * inv_a0;
        if b0.is_finite() && b1.is_finite() && b2.is_finite() && a1.is_finite() && a2.is_finite() {
            Self { b0, b1, b2, a1, a2 }
        } else {
            Self {
                b0: 1.0,
                b1: 0.0,
                b2: 0.0,
                a1: 0.0,
                a2: 0.0,
            }
        }
    }
}

#[derive(Clone, Copy, Debug, Default)]
struct BiquadState {
    z1: f32,
    z2: f32,
}

impl BiquadState {
    #[inline]
    fn reset(&mut self) {
        self.z1 = 0.0;
        self.z2 = 0.0;
    }
}

/// 零堆分配的双声道 Biquad 扫频滤波器
#[derive(Clone, Copy, Debug)]
pub struct SweepFilter {
    mode: SweepFilterMode,
    sample_rate: f32,
    min_hz: f32,
    max_hz: f32,
    start_log_hz: f32,
    end_log_hz: f32,
    current_log_hz: f32,
    q: f32,
    smooth_alpha: f32,
    coeffs: BiquadCoeffs,
    states: [BiquadState; MAX_STEREO_CHANNELS],
}

impl SweepFilter {
    /// 创建零分配双声道扫频滤波器，自动将频率与 Q 钳制在安全区间
    pub fn new(sample_rate: u32, spec: SweepFilterSpec) -> Self {
        let sr = if sample_rate > 0 {
            sample_rate as f32
        } else {
            48_000.0
        };
        let max_hz = (sr * MAX_NORMALIZED_CUTOFF).max(2.0);
        let min_hz = MIN_CUTOFF_HZ.min(max_hz * 0.5).max(1.0);
        let clamp_hz = |hz: f32| {
            let safe = if hz.is_finite() { hz } else { min_hz };
            safe.clamp(min_hz, max_hz)
        };
        let start_hz = clamp_hz(spec.start_hz);
        let end_hz = clamp_hz(spec.end_hz);
        let q = if spec.q.is_finite() {
            spec.q.clamp(MIN_Q, MAX_Q)
        } else {
            FRAC_1_SQRT_2
        };
        let smooth_alpha = (1.0 - (-1.0 / (SMOOTH_TAU_SECONDS * sr)).exp()).clamp(0.001, 1.0);
        let coeffs = BiquadCoeffs::compute(spec.mode, start_hz, sr, q);
        Self {
            mode: spec.mode,
            sample_rate: sr,
            min_hz,
            max_hz,
            start_log_hz: start_hz.ln(),
            end_log_hz: end_hz.ln(),
            current_log_hz: start_hz.ln(),
            q,
            smooth_alpha,
            coeffs,
            states: [BiquadState::default(); MAX_STEREO_CHANNELS],
        }
    }

    /// 在帧边界根据过渡进度平滑更新截止频率与滤波器系数
    #[inline]
    pub fn update_progress(&mut self, progress: f32) {
        let p = if progress.is_finite() {
            progress.clamp(0.0, 1.0)
        } else {
            0.0
        };
        let target_log_hz = self.start_log_hz + (self.end_log_hz - self.start_log_hz) * p;
        let next_log_hz =
            self.current_log_hz + (target_log_hz - self.current_log_hz) * self.smooth_alpha;
        if !next_log_hz.is_finite() {
            return;
        }
        if (next_log_hz - self.current_log_hz).abs() > 1e-4 {
            self.current_log_hz = next_log_hz;
            let cutoff = self.current_log_hz.exp().clamp(self.min_hz, self.max_hz);
            self.coeffs = BiquadCoeffs::compute(self.mode, cutoff, self.sample_rate, self.q);
        }
    }

    /// 立即设置截止频率（用于初始化或确定性频响测试）
    #[allow(dead_code)]
    pub fn set_cutoff_hz_immediate(&mut self, hz: f32) {
        let safe = if hz.is_finite() { hz } else { self.min_hz };
        let cutoff = safe.clamp(self.min_hz, self.max_hz);
        self.current_log_hz = cutoff.ln();
        self.coeffs = BiquadCoeffs::compute(self.mode, cutoff, self.sample_rate, self.q);
    }

    /// 当前平滑后的截止频率（Hz）
    #[allow(dead_code)]
    pub fn current_cutoff_hz(&self) -> f32 {
        self.current_log_hz.exp().clamp(self.min_hz, self.max_hz)
    }

    /// 处理单个采样；超出双声道时直接透传，保证无越界与无 NaN/Inf 传播
    #[inline]
    pub fn process_sample(&mut self, channel: usize, input: f32) -> f32 {
        if channel >= MAX_STEREO_CHANNELS {
            return if input.is_finite() { input } else { 0.0 };
        }
        let x = if input.is_finite() { input } else { 0.0 };
        let c = self.coeffs;
        let state = &mut self.states[channel];
        let y = c.b0 * x + state.z1;
        let mut next_z1 = c.b1 * x - c.a1 * y + state.z2;
        let mut next_z2 = c.b2 * x - c.a2 * y;
        if !y.is_finite() || !next_z1.is_finite() || !next_z2.is_finite() {
            state.reset();
            return 0.0;
        }
        if next_z1.abs() < DENORMAL_FLUSH {
            next_z1 = 0.0;
        }
        if next_z2.abs() < DENORMAL_FLUSH {
            next_z2 = 0.0;
        }
        state.z1 = next_z1;
        state.z2 = next_z2;
        y
    }

    /// 清空双声道滤波历史状态
    #[allow(dead_code)]
    pub fn reset(&mut self) {
        self.states = [BiquadState::default(); MAX_STEREO_CHANNELS];
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn measure_rms_gain(mode: SweepFilterMode, cutoff_hz: f32, tone_hz: f32) -> f32 {
        let sr = 48_000_u32;
        let mut filter = SweepFilter::new(
            sr,
            SweepFilterSpec {
                mode,
                start_hz: cutoff_hz,
                end_hz: cutoff_hz,
                q: FRAC_1_SQRT_2,
            },
        );
        let mut out_energy = 0.0_f64;
        let mut in_energy = 0.0_f64;
        let total = 24_000_usize;
        let settle = 8_000_usize;
        for i in 0..total {
            let x = (TAU * tone_hz * i as f32 / sr as f32).sin() * 0.5;
            let y = filter.process_sample(0, x);
            assert!(y.is_finite());
            if i >= settle {
                in_energy += f64::from(x * x);
                out_energy += f64::from(y * y);
            }
        }
        (out_energy / in_energy).sqrt() as f32
    }

    #[test]
    fn hpf_attenuates_low_and_passes_high() {
        let low = measure_rms_gain(SweepFilterMode::HighPass, 1000.0, 100.0);
        let mid = measure_rms_gain(SweepFilterMode::HighPass, 1000.0, 1000.0);
        let high = measure_rms_gain(SweepFilterMode::HighPass, 1000.0, 8000.0);
        assert!(low < 0.03, "HPF 100Hz gain too high: {low}");
        assert!((mid - FRAC_1_SQRT_2).abs() < 0.05, "HPF -3dB point off: {mid}");
        assert!(high > 0.98, "HPF 8kHz gain too low: {high}");
    }

    #[test]
    fn lpf_passes_low_and_attenuates_high() {
        let low = measure_rms_gain(SweepFilterMode::LowPass, 1000.0, 100.0);
        let mid = measure_rms_gain(SweepFilterMode::LowPass, 1000.0, 1000.0);
        let high = measure_rms_gain(SweepFilterMode::LowPass, 1000.0, 8000.0);
        assert!(low > 0.98, "LPF 100Hz gain too low: {low}");
        assert!((mid - FRAC_1_SQRT_2).abs() < 0.05, "LPF -3dB point off: {mid}");
        assert!(high < 0.03, "LPF 8kHz gain too high: {high}");
    }

    #[test]
    fn continuous_sweep_is_finite_and_click_free() {
        let sr = 48_000_u32;
        let mut filter = SweepFilter::new(
            sr,
            SweepFilterSpec {
                mode: SweepFilterMode::HighPass,
                start_hz: 20.0,
                end_hz: 4000.0,
                q: 1.0,
            },
        );
        let frames = 48_000_usize;
        let mut prev_l = 0.0_f32;
        let mut max_delta = 0.0_f32;
        for i in 0..frames {
            let p = i as f32 / (frames - 1) as f32;
            filter.update_progress(p);
            let l = (TAU * 220.0 * i as f32 / sr as f32).sin() * 0.5;
            let r = (TAU * 440.0 * i as f32 / sr as f32).sin() * 0.5;
            let yl = filter.process_sample(0, l);
            let yr = filter.process_sample(1, r);
            assert!(yl.is_finite() && yr.is_finite());
            if i > 0 {
                max_delta = max_delta.max((yl - prev_l).abs());
            }
            prev_l = yl;
        }
        assert!(max_delta < 0.2, "unexpected discontinuity delta={max_delta}");
        assert!(filter.current_cutoff_hz() > 2500.0);
    }

    #[test]
    fn clamps_extreme_cutoffs_and_survives_non_finite_inputs() {
        let sr = 44_100_u32;
        let mut filter = SweepFilter::new(
            sr,
            SweepFilterSpec {
                mode: SweepFilterMode::LowPass,
                start_hz: f32::NAN,
                end_hz: 1_000_000.0,
                q: f32::INFINITY,
            },
        );
        assert!(filter.current_cutoff_hz() >= MIN_CUTOFF_HZ);
        filter.set_cutoff_hz_immediate(sr as f32 * 0.9);
        assert!(filter.current_cutoff_hz() <= sr as f32 * MAX_NORMALIZED_CUTOFF + 0.01);
        for input in [f32::NAN, f32::INFINITY, f32::NEG_INFINITY, 0.5, -0.5] {
            let out = filter.process_sample(0, input);
            assert!(out.is_finite());
        }
        filter.update_progress(f32::NAN);
        assert!(filter.process_sample(0, 0.25).is_finite());
        assert!(filter.process_sample(5, 0.25) == 0.25);
        assert!(filter.process_sample(5, f32::NAN) == 0.0);
    }
}
