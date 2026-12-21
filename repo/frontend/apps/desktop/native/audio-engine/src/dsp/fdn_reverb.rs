//! 16 通道反馈延迟网络（FDN）混响 / 回声尾音。
//!
//! 专用于 `TransitionSource` 的 `ReverbTail` 过渡形态：
//! - 16 条延迟线长度在控制线程按采样率缩放并调整为两两互素
//! - 正交混合矩阵使用 16 点快速 Walsh-Hadamard 变换（FWHT，零额外乘法）
//! - 每条反馈路径附带单极点高频阻尼滤波器与基于 RT60 的能量衰减系数
//! - 全部延迟线内存收敛在单个连续 `Vec<f32>` 中，于控制线程 `new()` 时一次性预分配

use std::f32::consts::{FRAC_PI_2, PI};

/// FDN 通道数（2 的幂，适配快速 Walsh-Hadamard 变换）
pub const FDN_CHANNELS: usize = 16;

/// RT60 衰减时间安全范围（秒）
pub const MIN_DECAY_SECONDS: f32 = 0.1;
pub const MAX_DECAY_SECONDS: f32 = 12.0;

/// 高频阻尼系数安全范围
pub const MIN_DAMPING: f32 = 0.0;
pub const MAX_DAMPING: f32 = 0.9;

/// 48 kHz 基准下的 16 个两两互素延迟长度（约 23 ms – 87 ms）
const BASE_DELAYS_48K: [usize; FDN_CHANNELS] = [
    1117, 1217, 1327, 1451, 1583, 1733, 1889, 2063, 2251, 2459, 2683, 2927, 3191, 3491, 3803, 4153,
];

/// 单声道注入/提取的 8 路正交归一化因子（1 / sqrt(8)）
const STEREO_NORM: f32 = 0.353_553_38;
/// 次正规数归零阈值
const DENORMAL_FLUSH: f32 = 1e-20;

/// `ReverbTail` 控制参数
#[derive(Clone, Copy, Debug)]
pub struct ReverbTailSpec {
    /// RT60 衰减时长（秒）
    pub decay_seconds: f32,
    /// 高频阻尼系数 `[0.0, 0.9]`
    pub damping: f32,
    /// 峰值湿声混合比例 `[0.0, 1.0]`
    pub wet_level: f32,
    /// 停止向 FDN 送入旧曲干声的归一化进度 `[0.1, 1.0]`
    pub send_cutoff: f32,
}

impl Default for ReverbTailSpec {
    fn default() -> Self {
        Self {
            decay_seconds: 2.4,
            damping: 0.45,
            wet_level: 0.65,
            send_cutoff: 0.6,
        }
    }
}

fn gcd(mut a: usize, mut b: usize) -> usize {
    while b != 0 {
        let t = a % b;
        a = b;
        b = t;
    }
    a
}

/// 将基础延迟长度按采样率缩放并调整为两两互素
fn compute_coprime_delays(sample_rate: u32) -> [usize; FDN_CHANNELS] {
    let scale = sample_rate.max(1) as f64 / 48_000.0;
    let mut delays = [1_usize; FDN_CHANNELS];
    for i in 0..FDN_CHANNELS {
        let raw = (BASE_DELAYS_48K[i] as f64 * scale).round() as usize;
        let mut candidate = raw.max(1 + i);
        // 仅在极低采样率（如测试用 1000 Hz）或取整碰撞时递增至互素
        loop {
            let coprime_all = (0..i).all(|j| gcd(candidate, delays[j]) == 1);
            if coprime_all {
                delays[i] = candidate;
                break;
            }
            candidate += 1;
        }
    }
    delays
}

/// 16 点正交快速 Walsh-Hadamard 变换（归一化因子 1 / sqrt(16) = 0.25）
#[inline]
fn fwht_16(x: &mut [f32; FDN_CHANNELS]) {
    let mut len = 1;
    while len < FDN_CHANNELS {
        let step = len * 2;
        let mut i = 0;
        while i < FDN_CHANNELS {
            for j in 0..len {
                let a = x[i + j];
                let b = x[i + j + len];
                x[i + j] = a + b;
                x[i + j + len] = a - b;
            }
            i += step;
        }
        len = step;
    }
    for v in x.iter_mut() {
        *v *= 0.25;
    }
}

/// 预分配 16 通道 FDN 混响尾音处理器（实时回调零分配）
pub struct FdnReverb {
    buffer: Vec<f32>,
    offsets: [usize; FDN_CHANNELS],
    lengths: [usize; FDN_CHANNELS],
    write_pos: [usize; FDN_CHANNELS],
    feedback_gains: [f32; FDN_CHANNELS],
    damping_states: [f32; FDN_CHANNELS],
    damping: f32,
    wet_level: f32,
    send_cutoff: f32,
}

impl FdnReverb {
    /// 在控制线程按采样率一次性预分配全部 16 条延迟线缓冲
    pub fn new(sample_rate: u32, spec: ReverbTailSpec) -> Self {
        let sr = sample_rate.max(1) as f32;
        let decay = if spec.decay_seconds.is_finite() {
            spec.decay_seconds.clamp(MIN_DECAY_SECONDS, MAX_DECAY_SECONDS)
        } else {
            2.4
        };
        let damping = if spec.damping.is_finite() {
            spec.damping.clamp(MIN_DAMPING, MAX_DAMPING)
        } else {
            0.45
        };
        let wet_level = if spec.wet_level.is_finite() {
            spec.wet_level.clamp(0.0, 1.0)
        } else {
            0.65
        };
        let send_cutoff = if spec.send_cutoff.is_finite() {
            spec.send_cutoff.clamp(0.1, 1.0)
        } else {
            0.6
        };
        let lengths = compute_coprime_delays(sample_rate.max(1));
        let mut offsets = [0_usize; FDN_CHANNELS];
        let mut total = 0_usize;
        let mut feedback_gains = [0.0_f32; FDN_CHANNELS];
        for i in 0..FDN_CHANNELS {
            offsets[i] = total;
            total += lengths[i];
            // RT60: g_i = 10^(-3 * L_i / (sr * decay))，严格小于 1 保证无条件稳定
            let exponent = -3.0 * (lengths[i] as f32) / (sr * decay);
            feedback_gains[i] = 10.0_f32.powf(exponent).clamp(0.0, 0.9999);
        }
        Self {
            buffer: vec![0.0; total],
            offsets,
            lengths,
            write_pos: [0; FDN_CHANNELS],
            feedback_gains,
            damping_states: [0.0; FDN_CHANNELS],
            damping,
            wet_level,
            send_cutoff,
        }
    }

    /// 延迟线长度数组（供测试验证互素性与采样率缩放）
    #[allow(dead_code)]
    pub fn delay_lengths(&self) -> [usize; FDN_CHANNELS] {
        self.lengths
    }

    /// 按过渡进度计算送入 FDN 的旧曲干声包络（平滑关断避免爆音）
    #[inline]
    pub fn send_gain(&self, progress: f32) -> f32 {
        let p = if progress.is_finite() {
            progress.clamp(0.0, 1.0)
        } else {
            1.0
        };
        let taper = 0.08_f32.min(self.send_cutoff * 0.5);
        let fade_start = self.send_cutoff - taper;
        if p <= fade_start {
            1.0
        } else if p >= self.send_cutoff {
            0.0
        } else {
            let local = (p - fade_start) / taper;
            0.5 + 0.5 * (PI * local).cos()
        }
    }

    /// 按过渡进度计算湿声输出包络（起止平滑归零）
    #[inline]
    pub fn wet_gain(&self, progress: f32) -> f32 {
        let p = if progress.is_finite() {
            progress.clamp(0.0, 1.0)
        } else {
            0.0
        };
        let attack = if p < 0.12 {
            0.5 - 0.5 * (PI * (p / 0.12)).cos()
        } else {
            1.0
        };
        let release = if p > 0.82 {
            0.5 + 0.5 * (PI * ((p - 0.82) / 0.18)).cos()
        } else {
            1.0
        };
        (self.wet_level * attack * release).clamp(0.0, 1.0)
    }

    /// 处理一帧立体声并返回湿声立体声输出 `(wet_l, wet_r)`
    #[inline]
    pub fn process_wet_frame(&mut self, left: f32, right: f32) -> (f32, f32) {
        let in_l = if left.is_finite() { left } else { 0.0 };
        let in_r = if right.is_finite() { right } else { 0.0 };
        let mut delayed = [0.0_f32; FDN_CHANNELS];
        let damp = self.damping;
        let dry_damp = 1.0 - damp;
        for i in 0..FDN_CHANNELS {
            let pos = self.offsets[i] + self.write_pos[i];
            let raw = self.buffer[pos];
            let mut filtered = raw * dry_damp + self.damping_states[i] * damp;
            if !filtered.is_finite() || filtered.abs() < DENORMAL_FLUSH {
                filtered = 0.0;
            }
            self.damping_states[i] = filtered;
            delayed[i] = filtered;
        }
        let mut wet_l = 0.0_f32;
        let mut wet_r = 0.0_f32;
        for i in (0..FDN_CHANNELS).step_by(2) {
            let sign = if (i / 2) % 2 == 0 { 1.0 } else { -1.0 };
            wet_l += delayed[i] * sign;
            wet_r += delayed[i + 1] * sign;
        }
        wet_l *= STEREO_NORM;
        wet_r *= STEREO_NORM;
        fwht_16(&mut delayed);
        for i in 0..FDN_CHANNELS {
            let sign = if (i / 2) % 2 == 0 { 1.0 } else { -1.0 };
            let input = if i % 2 == 0 { in_l } else { in_r } * sign * STEREO_NORM;
            let mut next_val = delayed[i] * self.feedback_gains[i] + input;
            if !next_val.is_finite() || next_val.abs() < DENORMAL_FLUSH {
                next_val = 0.0;
            }
            let pos = self.offsets[i] + self.write_pos[i];
            self.buffer[pos] = next_val;
            self.write_pos[i] += 1;
            if self.write_pos[i] >= self.lengths[i] {
                self.write_pos[i] = 0;
            }
        }
        if !wet_l.is_finite() {
            wet_l = 0.0;
        }
        if !wet_r.is_finite() {
            wet_r = 0.0;
        }
        (wet_l, wet_r)
    }

    /// 等功率湿/干混合一帧立体声
    #[allow(dead_code)]
    #[inline]
    pub fn process_frame(&mut self, left: f32, right: f32, wet_mix: f32) -> (f32, f32) {
        let mix = if wet_mix.is_finite() {
            wet_mix.clamp(0.0, 1.0)
        } else {
            0.0
        };
        let (wl, wr) = self.process_wet_frame(left, right);
        let (wet_g, dry_g) = (mix * FRAC_PI_2).sin_cos();
        let in_l = if left.is_finite() { left } else { 0.0 };
        let in_r = if right.is_finite() { right } else { 0.0 };
        (in_l * dry_g + wl * wet_g, in_r * dry_g + wr * wet_g)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn delay_lengths_are_pairwise_coprime_across_sample_rates() {
        for sr in [1_000, 44_100, 48_000, 96_000] {
            let reverb = FdnReverb::new(sr, ReverbTailSpec::default());
            let lengths = reverb.delay_lengths();
            for i in 0..FDN_CHANNELS {
                assert!(lengths[i] >= 1);
                for j in (i + 1)..FDN_CHANNELS {
                    assert_eq!(
                        gcd(lengths[i], lengths[j]),
                        1,
                        "sr={sr}: lengths[{i}]={} and lengths[{j}]={} not coprime",
                        lengths[i],
                        lengths[j]
                    );
                }
            }
        }
    }

    #[test]
    fn fwht_is_orthonormal_energy_preserving() {
        let mut vec = [0.0_f32; FDN_CHANNELS];
        for (i, v) in vec.iter_mut().enumerate() {
            *v = (i as f32 * 0.37).sin();
        }
        let energy_before: f32 = vec.iter().map(|v| v * v).sum();
        fwht_16(&mut vec);
        let energy_after: f32 = vec.iter().map(|v| v * v).sum();
        assert!((energy_before - energy_after).abs() < 1e-4);
        // 再次变换应精确还原（H 是对称正交对合矩阵）
        fwht_16(&mut vec);
        for (i, v) in vec.iter().enumerate() {
            assert!((*v - (i as f32 * 0.37).sin()).abs() < 1e-4);
        }
    }

    #[test]
    fn impulse_response_is_stable_and_decays_to_silence() {
        let sr = 48_000_u32;
        let mut reverb = FdnReverb::new(
            sr,
            ReverbTailSpec {
                decay_seconds: 0.6,
                damping: 0.45,
                wet_level: 1.0,
                send_cutoff: 0.5,
            },
        );
        let mut early_energy = 0.0_f64;
        let mut late_energy = 0.0_f64;
        let mut max_peak = 0.0_f32;
        let total = sr as usize * 2;
        for i in 0..total {
            let (in_l, in_r) = if i == 0 { (1.0, 1.0) } else { (0.0, 0.0) };
            let (wl, wr) = reverb.process_wet_frame(in_l, in_r);
            assert!(wl.is_finite() && wr.is_finite());
            max_peak = max_peak.max(wl.abs()).max(wr.abs());
            let e = f64::from(wl * wl + wr * wr);
            if i < sr as usize / 2 {
                early_energy += e;
            } else if i >= sr as usize * 3 / 2 {
                late_energy += e;
            }
        }
        assert!(max_peak < 2.0, "unexpected FDN peak={max_peak}");
        assert!(early_energy > 0.01, "FDN produced no tail energy");
        assert!(
            late_energy < early_energy * 0.001,
            "FDN did not decay: early={early_energy}, late={late_energy}"
        );
    }

    #[test]
    fn envelopes_are_smooth_and_survive_non_finite_inputs() {
        let mut reverb = FdnReverb::new(
            48_000,
            ReverbTailSpec {
                decay_seconds: f32::NAN,
                damping: f32::INFINITY,
                wet_level: f32::NEG_INFINITY,
                send_cutoff: 0.6,
            },
        );
        assert_eq!(reverb.wet_gain(0.0), 0.0);
        assert_eq!(reverb.wet_gain(1.0), 0.0);
        assert!(reverb.wet_gain(0.5) > 0.5);
        assert_eq!(reverb.send_gain(0.0), 1.0);
        assert_eq!(reverb.send_gain(1.0), 0.0);
        let (wl, wr) = reverb.process_frame(f32::NAN, f32::INFINITY, f32::NAN);
        assert!(wl.is_finite() && wr.is_finite());
    }
}
