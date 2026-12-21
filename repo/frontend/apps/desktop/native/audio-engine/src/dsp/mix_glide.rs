//! 双轨 `MixGlide` 平滑变速曲线与交接后 `RampBack` 回归曲线。
//!
//! 纯栈上数学与状态追踪，零堆分配。采用升余弦（raised-cosine）曲线，
//! 端点一阶导数为零且单调变化，消除过渡起始与交接后的突兀速度跳变。

use std::f64::consts::PI;

/// 自动混音变速倍率安全范围
pub const MIN_GLIDE_RATE: f64 = 0.92;
pub const MAX_GLIDE_RATE: f64 = 1.08;
/// 交接后回归 1.0× 的最长时间（秒）
pub const MAX_RAMP_BACK_SECONDS: f64 = 12.0;
/// 近似 1.0 的容差（与 `tempo::FLOAT_EQ_EPS` 对齐）
pub const RATE_EPS: f64 = 1e-4;

/// 升余弦单调平滑函数：`s(0)=0`, `s(1)=1`, `s'(0)=s'(1)=0`
#[inline]
pub fn smooth_step(progress: f64) -> f64 {
    let p = if progress.is_finite() {
        progress.clamp(0.0, 1.0)
    } else {
        0.0
    };
    0.5 - 0.5 * (PI * p).cos()
}

#[inline]
fn clamp_rate(rate: f64) -> f64 {
    if rate.is_finite() {
        rate.clamp(MIN_GLIDE_RATE, MAX_GLIDE_RATE)
    } else {
        1.0
    }
}

#[inline]
fn lerp(a: f64, b: f64, t: f64) -> f64 {
    a + (b - a) * t
}

/// 过渡窗口内的双轨变速与交接后回归曲线参数
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct MixGlideCurve {
    pub outgoing_start_rate: f64,
    pub outgoing_end_rate: f64,
    pub incoming_start_rate: f64,
    pub incoming_end_rate: f64,
    pub ramp_back_seconds: f64,
}

impl Default for MixGlideCurve {
    fn default() -> Self {
        Self {
            outgoing_start_rate: 1.0,
            outgoing_end_rate: 1.0,
            incoming_start_rate: 1.0,
            incoming_end_rate: 1.0,
            ramp_back_seconds: 0.0,
        }
    }
}

impl MixGlideCurve {
    /// 构造并钳制双轨变速曲线参数
    pub fn new(
        outgoing_start_rate: f64,
        outgoing_end_rate: f64,
        incoming_start_rate: f64,
        incoming_end_rate: f64,
        ramp_back_seconds: f64,
    ) -> Self {
        let ramp = if ramp_back_seconds.is_finite() {
            ramp_back_seconds.clamp(0.0, MAX_RAMP_BACK_SECONDS)
        } else {
            0.0
        };
        Self {
            outgoing_start_rate: clamp_rate(outgoing_start_rate),
            outgoing_end_rate: clamp_rate(outgoing_end_rate),
            incoming_start_rate: clamp_rate(incoming_start_rate),
            incoming_end_rate: clamp_rate(incoming_end_rate),
            ramp_back_seconds: ramp,
        }
    }

    /// 兼容旧版单一 `outgoing_rate` 参数
    #[allow(dead_code)]
    pub fn from_single_rate(outgoing_rate: f64) -> Self {
        let rate = clamp_rate(outgoing_rate);
        Self {
            outgoing_start_rate: rate,
            outgoing_end_rate: rate,
            incoming_start_rate: 1.0,
            incoming_end_rate: 1.0,
            ramp_back_seconds: 0.0,
        }
    }

    /// 过渡进度 `progress ∈ [0, 1]` 时旧曲目标倍率
    #[cfg(test)]
    #[inline]
    pub fn outgoing_rate_at(&self, progress: f64) -> f64 {
        lerp(
            self.outgoing_start_rate,
            self.outgoing_end_rate,
            smooth_step(progress),
        )
    }

    /// 过渡进度 `progress ∈ [0, 1]` 时新曲目标倍率
    #[cfg(test)]
    #[inline]
    pub fn incoming_rate_at(&self, progress: f64) -> f64 {
        lerp(
            self.incoming_start_rate,
            self.incoming_end_rate,
            smooth_step(progress),
        )
    }

    /// 交接后经过 `elapsed_seconds` 秒时新曲回归 `1.0×` 的倍率
    #[allow(dead_code)]
    #[inline]
    pub fn ramp_back_rate_at(&self, elapsed_seconds: f64) -> f64 {
        if self.ramp_back_seconds <= 1e-6 || !elapsed_seconds.is_finite() {
            return 1.0;
        }
        if elapsed_seconds >= self.ramp_back_seconds {
            return 1.0;
        }
        lerp(
            self.incoming_end_rate,
            1.0,
            smooth_step(elapsed_seconds / self.ramp_back_seconds),
        )
    }

    /// 供控制线程保守校验旧曲剩余时长使用的最大倍率
    pub fn max_outgoing_rate(&self) -> f64 {
        self.outgoing_start_rate.max(self.outgoing_end_rate)
    }

    /// 交接完成后是否需要为新曲启动 `RampBack`
    pub fn needs_ramp_back(&self) -> bool {
        self.ramp_back_seconds > 1e-3 && (self.incoming_end_rate - 1.0).abs() >= RATE_EPS
    }
}

/// 过渡期单轨变速进度追踪器（供 DSP 线程平滑牵引倍速）
#[derive(Clone, Copy, Debug)]
pub(crate) struct ActiveMixGlide {
    start_rate: f64,
    end_rate: f64,
    duration_frames: u64,
    elapsed_frames: u64,
}

impl ActiveMixGlide {
    pub(crate) fn new(
        start_rate: f64,
        end_rate: f64,
        duration_seconds: f64,
        sample_rate: u32,
    ) -> Self {
        let dur_secs = if duration_seconds.is_finite() {
            duration_seconds.max(0.0)
        } else {
            0.0
        };
        Self {
            start_rate: clamp_rate(start_rate),
            end_rate: clamp_rate(end_rate),
            duration_frames: (dur_secs * f64::from(sample_rate.max(1))).round() as u64,
            elapsed_frames: 0,
        }
    }

    /// 推进帧计数并返回当前目标倍率
    pub(crate) fn advance_frames(&mut self, frames: u64) -> f64 {
        if self.duration_frames == 0 {
            return self.end_rate;
        }
        let progress = (self.elapsed_frames as f64 / self.duration_frames as f64).min(1.0);
        self.elapsed_frames = self.elapsed_frames.saturating_add(frames);
        lerp(self.start_rate, self.end_rate, smooth_step(progress))
    }

    #[allow(dead_code)]
    pub(crate) fn is_finished(&self) -> bool {
        self.duration_frames == 0 || self.elapsed_frames >= self.duration_frames
    }
}

/// 交接后新曲从临时倍率平滑回归 `1.0×` 的状态追踪器
#[derive(Clone, Copy, Debug)]
pub(crate) struct RampBackState {
    start_rate: f64,
    duration_frames: u64,
    elapsed_frames: u64,
    active: bool,
}

impl RampBackState {
    pub(crate) fn new(start_rate: f64, duration_seconds: f64, sample_rate: u32) -> Self {
        let clamped_rate = clamp_rate(start_rate);
        let dur_secs = if duration_seconds.is_finite() {
            duration_seconds.clamp(0.0, MAX_RAMP_BACK_SECONDS)
        } else {
            0.0
        };
        let duration_frames = (dur_secs * f64::from(sample_rate.max(1))).round() as u64;
        let active = duration_frames > 0 && (clamped_rate - 1.0).abs() >= RATE_EPS;
        Self {
            start_rate: clamped_rate,
            duration_frames,
            elapsed_frames: 0,
            active,
        }
    }

    /// 推进帧计数并返回当前回归倍率；完成时精确返回 `1.0` 并置 `active = false`
    pub(crate) fn advance_frames(&mut self, frames: u64) -> f64 {
        if !self.active || self.duration_frames == 0 {
            self.active = false;
            return 1.0;
        }
        let progress = (self.elapsed_frames as f64 / self.duration_frames as f64).min(1.0);
        let rate = lerp(self.start_rate, 1.0, smooth_step(progress));
        self.elapsed_frames = self.elapsed_frames.saturating_add(frames);
        if self.elapsed_frames >= self.duration_frames {
            self.active = false;
            return 1.0;
        }
        rate
    }

    pub(crate) fn is_active(&self) -> bool {
        self.active
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mix_glide_endpoints_and_monotonicity() {
        let curve = MixGlideCurve::new(1.0, 1.05, 0.96, 0.99, 4.0);
        assert!((curve.outgoing_rate_at(0.0) - 1.0).abs() < 1e-12);
        assert!((curve.outgoing_rate_at(1.0) - 1.05).abs() < 1e-12);
        assert!((curve.incoming_rate_at(0.0) - 0.96).abs() < 1e-12);
        assert!((curve.incoming_rate_at(1.0) - 0.99).abs() < 1e-12);

        let mut prev_out = curve.outgoing_rate_at(0.0);
        let mut prev_in = curve.incoming_rate_at(0.0);
        for step in 1..=100 {
            let p = step as f64 / 100.0;
            let out_r = curve.outgoing_rate_at(p);
            let in_r = curve.incoming_rate_at(p);
            assert!(out_r >= prev_out - 1e-12);
            assert!(in_r >= prev_in - 1e-12);
            prev_out = out_r;
            prev_in = in_r;
        }
    }

    #[test]
    fn ramp_back_converges_monotonically_to_unity() {
        let curve = MixGlideCurve::new(1.0, 1.04, 0.95, 1.04, 2.0);
        assert!(curve.needs_ramp_back());
        assert!((curve.ramp_back_rate_at(0.0) - 1.04).abs() < 1e-12);
        assert!((curve.ramp_back_rate_at(2.0) - 1.0).abs() < 1e-12);
        assert!((curve.ramp_back_rate_at(5.0) - 1.0).abs() < 1e-12);

        let mut state = RampBackState::new(1.04, 2.0, 48_000);
        assert!(state.is_active());
        let mut prev = 1.04;
        for _ in 0..95 {
            let r = state.advance_frames(1000);
            assert!(r <= prev + 1e-12 && r >= 1.0);
            prev = r;
        }
        let final_r = state.advance_frames(2000);
        assert_eq!(final_r, 1.0);
        assert!(!state.is_active());
    }

    #[test]
    fn clamps_rates_and_handles_non_finite_values() {
        let curve = MixGlideCurve::new(f64::NAN, 1.5, 0.5, f64::INFINITY, f64::NAN);
        assert_eq!(curve.outgoing_start_rate, 1.0);
        assert_eq!(curve.outgoing_end_rate, MAX_GLIDE_RATE);
        assert_eq!(curve.incoming_start_rate, MIN_GLIDE_RATE);
        assert_eq!(curve.incoming_end_rate, 1.0);
        assert_eq!(curve.ramp_back_seconds, 0.0);
        assert!(!curve.needs_ramp_back());
        assert!(curve.outgoing_rate_at(f64::NAN).is_finite());
        assert_eq!(curve.ramp_back_rate_at(f64::NAN), 1.0);
    }

    #[test]
    fn single_rate_helper_is_backward_compatible() {
        let curve = MixGlideCurve::from_single_rate(1.03);
        assert_eq!(curve.outgoing_rate_at(0.0), 1.03);
        assert_eq!(curve.outgoing_rate_at(0.5), 1.03);
        assert_eq!(curve.outgoing_rate_at(1.0), 1.03);
        assert!(!curve.needs_ramp_back());
    }
}
