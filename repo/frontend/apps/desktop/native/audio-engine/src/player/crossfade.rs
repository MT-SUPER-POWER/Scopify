use std::sync::atomic::{AtomicBool, AtomicU8, Ordering};
use std::sync::Arc;

use anyhow::{ensure, Result};

use super::preload::PreparedPlayback;
use super::{InnerPlayer, PlayerState};
use crate::decoder::buffer::Shared;
use crate::decoder::transition_source::{MixEnvelope, TransitionForm, TransitionPlan};
use crate::dsp::fdn_reverb::{ReverbTailSpec, MAX_DAMPING, MAX_DECAY_SECONDS, MIN_DAMPING, MIN_DECAY_SECONDS};
use crate::dsp::mix_glide::{MixGlideCurve, MAX_GLIDE_RATE, MAX_RAMP_BACK_SECONDS, MIN_GLIDE_RATE};
use crate::dsp::sweep_filter::{SweepFilterMode, SweepFilterSpec, MAX_Q, MIN_CUTOFF_HZ, MIN_Q};
use crate::dsp::{equalizer::Equalizer, tempo::StretchProcessor};
use crate::metadata::AudioMetadata;
use parking_lot::Mutex;

/// 在途过渡的种类，决定事件名与调速时的处理方式
#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum TransitionKind {
    Crossfade,
    AutoMix,
    Gapless,
}

impl TransitionKind {
    /// 推送事件时使用的模式名
    /// @returns 与渲染端过渡模式一致的稳定字符串
    pub(super) fn label(self) -> &'static str {
        match self {
            Self::Crossfade => "crossfade",
            Self::AutoMix => "automix",
            Self::Gapless => "gapless",
        }
    }
}

/// 在途过渡的第二路 DSP，供用户调整音效时同步两路参数
pub(super) struct TransitionDsp {
    pub id: String,
    pub start_position: f64,
    pub keep_vocal_balance: bool,
    pub initial_speed: f32,
    pub shared: Arc<Shared>,
    pub equalizer: Arc<Mutex<Equalizer>>,
    pub tempo: Arc<Mutex<StretchProcessor>>,
    pub kind: TransitionKind,
    pub ramp_back: Option<(f64, f64)>,
}

/// 可选双声道 Biquad 扫频配置（控制线程待验证）
#[derive(Clone, Debug, Default)]
pub struct FilterSweepSettings {
    pub outgoing: Option<FilterSweepLegSettings>,
    pub incoming: Option<FilterSweepLegSettings>,
}

/// 单路扫频滤波器配置（控制线程待验证）
#[derive(Clone, Debug)]
pub struct FilterSweepLegSettings {
    pub mode: String,
    pub start_hz: f64,
    pub end_hz: f64,
    pub q: Option<f64>,
}

/// 可选 16 通道 FDN 混响尾音配置（控制线程待验证）
#[derive(Clone, Copy, Debug)]
pub struct ReverbTailSettings {
    pub decay_seconds: f64,
    pub damping: f64,
    pub wet_level: f64,
    pub send_cutoff: Option<f64>,
}

/// 可选双轨 MixGlide 与交接后 RampBack 配置（控制线程待验证）
#[derive(Clone, Copy, Debug)]
pub struct MixGlideSettings {
    pub outgoing_start_rate: Option<f64>,
    pub outgoing_end_rate: f64,
    pub incoming_start_rate: f64,
    pub incoming_end_rate: Option<f64>,
    pub ramp_back_seconds: f64,
}

/// 已分析的自动混音参数，源时间使用秒
pub struct AutoMixSettings {
    pub out_start: f64,
    pub in_start: f64,
    pub duration: f64,
    pub rate: f32,
    pub level_ratio: f32,
    pub envelopes: Vec<MixEnvelope>,
    pub form: Option<String>,
    pub filter_sweep: Option<FilterSweepSettings>,
    pub reverb_tail: Option<ReverbTailSettings>,
    pub glide: Option<MixGlideSettings>,
}

fn validate_filter_leg(leg: &FilterSweepLegSettings) -> Result<SweepFilterSpec> {
    let mode = SweepFilterMode::parse(&leg.mode)
        .ok_or_else(|| anyhow::anyhow!("未知的扫频滤波模式: {}", leg.mode))?;
    let max_hz = 22_050.0_f64;
    ensure!(
        leg.start_hz.is_finite()
            && leg.end_hz.is_finite()
            && (f64::from(MIN_CUTOFF_HZ)..=max_hz).contains(&leg.start_hz)
            && (f64::from(MIN_CUTOFF_HZ)..=max_hz).contains(&leg.end_hz),
        "无效的扫频截止频率"
    );
    let q = match leg.q {
        Some(value) => {
            ensure!(
                value.is_finite() && (f64::from(MIN_Q)..=f64::from(MAX_Q)).contains(&value),
                "无效的扫频 Q 值"
            );
            value as f32
        }
        None => std::f32::consts::FRAC_1_SQRT_2,
    };
    Ok(SweepFilterSpec {
        mode,
        start_hz: leg.start_hz as f32,
        end_hz: leg.end_hz as f32,
        q,
    })
}

fn validate_reverb_tail(spec: &ReverbTailSettings) -> Result<ReverbTailSpec> {
    ensure!(
        spec.decay_seconds.is_finite()
            && (f64::from(MIN_DECAY_SECONDS)..=f64::from(MAX_DECAY_SECONDS))
                .contains(&spec.decay_seconds)
            && spec.damping.is_finite()
            && (f64::from(MIN_DAMPING)..=f64::from(MAX_DAMPING)).contains(&spec.damping)
            && spec.wet_level.is_finite()
            && (0.0..=1.0).contains(&spec.wet_level),
        "无效的 FDN 混响尾音参数"
    );
    let send_cutoff = match spec.send_cutoff {
        Some(value) => {
            ensure!(
                value.is_finite() && (0.1..=1.0).contains(&value),
                "无效的 FDN 发送截止参数"
            );
            value as f32
        }
        None => 0.6,
    };
    Ok(ReverbTailSpec {
        decay_seconds: spec.decay_seconds as f32,
        damping: spec.damping as f32,
        wet_level: spec.wet_level as f32,
        send_cutoff,
    })
}

fn validate_mix_glide(spec: &MixGlideSettings, fallback_out_rate: f64) -> Result<MixGlideCurve> {
    let out_start = spec.outgoing_start_rate.unwrap_or(fallback_out_rate);
    let in_end = spec.incoming_end_rate.unwrap_or(1.0);
    let range = MIN_GLIDE_RATE..=MAX_GLIDE_RATE;
    ensure!(
        out_start.is_finite()
            && spec.outgoing_end_rate.is_finite()
            && spec.incoming_start_rate.is_finite()
            && in_end.is_finite()
            && range.contains(&out_start)
            && range.contains(&spec.outgoing_end_rate)
            && range.contains(&spec.incoming_start_rate)
            && range.contains(&in_end)
            && spec.ramp_back_seconds.is_finite()
            && (0.0..=MAX_RAMP_BACK_SECONDS).contains(&spec.ramp_back_seconds),
        "无效的 MixGlide 变速参数"
    );
    Ok(MixGlideCurve::new(
        out_start,
        spec.outgoing_end_rate,
        spec.incoming_start_rate,
        in_end,
        spec.ramp_back_seconds,
    ))
}

/// 已交给输出回调、等待音频边界完成的备用槽位
pub struct ArmedTransition {
    pub ready: PreparedPlayback,
    pub started: Arc<AtomicBool>,
    pub completed: Arc<AtomicBool>,
    pub decision: Arc<AtomicU8>,
    pub fade_seconds: f64,
    pub token: u64,
    pub cancelled: Arc<AtomicBool>,
}

impl InnerPlayer {
    /// 绑定当前曲唯一的有限分离窗口，偏移以当前解码起点为基准
    /// @param path - 临时声部文件
    /// @param start - 源时间起点秒数
    /// @param frames - 有效帧数
    /// @param source - 分析时的音源身份
    /// @returns 音源仍匹配时安装窗口
    pub fn install_stems(&self, path: &str, start: f64, frames: u32, source: &str) -> Result<bool> {
        if self.current_source.as_deref() != Some(source) {
            return Ok(false);
        }
        if let Some(shared) = &self.shared {
            shared.set_stems(Some(crate::decoder::stems::StemWindow::load(
                path,
                start - self.seek_base,
                frames,
            )?));
            return Ok(true);
        }
        Ok(false)
    }
    /// 在同一输出流中安排曲尾接续、交叉过渡或自动混音
    /// @param id - 预载槽位标识
    /// @param source - 本地预载音源
    /// @param remaining_secs - 当前曲目剩余墙钟秒数
    /// @param preference - 交叉过渡偏好
    /// @param gapless - 是否在源音频结束时直接接续
    /// @param next_end_seconds - 下一曲 CUE 结束位置
    /// @param current_end_seconds - 当前曲 CUE 结束位置
    /// @param automix - 已分析的自动混音参数
    /// @returns 已提交的过渡资源，状态不适用时为空
    #[allow(clippy::too_many_arguments)]
    pub fn arm_prepared_transition(
        &mut self,
        id: &str,
        source: &str,
        remaining_secs: f64,
        preference: &str,
        gapless: bool,
        next_end_seconds: Option<f64>,
        current_end_seconds: Option<f64>,
        automix: Option<AutoMixSettings>,
    ) -> Result<Option<ArmedTransition>> {
        if self.state != PlayerState::Playing
            || self.is_finished()
            || self.transitioning.load(Ordering::Acquire)
            || self.preload.id.as_deref() != Some(id)
        {
            return Ok(None);
        }
        if automix.is_some() && ((self.speed() - 1.0).abs() >= 0.0001 || self.pitch() != 0) {
            return Ok(None);
        }
        let Some(output) = &self.output else {
            return Ok(None);
        };
        let sample_rate = u64::from(output.sample_rate());
        let channels = u64::from(output.channels());
        let rate = sample_rate * channels;
        let Some(playback) = self.playback.as_ref().map(Arc::clone) else {
            return Ok(None);
        };
        if !remaining_secs.is_finite()
            || remaining_secs <= 0.0
            || (!gapless && remaining_secs < 1.0)
        {
            return Ok(None);
        }
        let Some(ready) = self.take_prepared(Some(id), source) else {
            return Ok(None);
        };
        ensure!(ready.shared.output_ready(), "下一曲尚未准备好音频样本");
        let next_end = next_end_seconds
            .unwrap_or(ready.metadata.duration_secs)
            .min(ready.metadata.duration_secs);
        let next_remaining = next_end - ready.start_position;
        if !next_remaining.is_finite()
            || next_remaining <= 0.0
            || (!gapless && next_remaining < 2.0)
        {
            return Ok(None);
        }
        let current_end = current_end_seconds.unwrap_or(self.duration());
        let remaining_secs =
            remaining_secs.min((current_end - self.position()).max(0.0) / f64::from(self.speed()));
        if remaining_secs <= 0.0 || (!gapless && remaining_secs < 1.0) {
            return Ok(None);
        }
        if current_end_seconds.is_some() {
            if let Some(shared) = &self.shared {
                shared.set_end_position(current_end - self.seek_base);
            }
        }
        if next_end_seconds.is_some() {
            ready.shared.set_end_position(next_remaining);
        }
        let (fade_limit, quiet_threshold, quiet_windows_required, search_secs) = if gapless {
            (0.0_f64, 0.04_f32, 4_u8, 0.0_f64)
        } else {
            match preference {
                "conservative" => (3.0_f64, 0.04_f32, 4_u8, 1.0_f64),
                "eager" => (5.0, 0.06, 3, 3.0),
                _ => (3.6, 0.04, 4, 2.0),
            }
        };
        let mut fade_secs = fade_limit
            .min(remaining_secs)
            .min(next_remaining / f64::from(self.speed()) / 2.0);
        let mut auto_start_sample = None;
        let mut auto_rate = 1.0;
        let mut transition_form = if gapless {
            TransitionForm::Gapless
        } else {
            TransitionForm::Crossfade
        };
        let mut validated_out_filter = None;
        let mut validated_in_filter = None;
        let mut validated_reverb_tail = None;
        let mut validated_glide = None;
        let mut validated_envelopes: Option<[MixEnvelope; 8]> = None;
        if let Some(plan) = &automix {
            // 区间判断已拒绝 NaN 与无穷，起点只参与可能放过 NaN 的比较，需单独校验
            ensure!(
                plan.out_start.is_finite()
                    && plan.in_start.is_finite()
                    && (0.5..=2.0).contains(&plan.level_ratio)
                    && (0.92..=1.08).contains(&plan.rate)
                    && (1.0..=18.0).contains(&plan.duration),
                "无效的 AutoMix 计划"
            );
            if !plan.envelopes.is_empty() {
                ensure!(
                    plan.envelopes.len() == 8
                        && plan.envelopes.iter().all(|span| {
                            span.start.is_finite()
                                && span.end.is_finite()
                                && span.start >= 0.0
                                && span.end <= 1.0
                                && span.end > span.start
                        }),
                    "无效的混音声部包络"
                );
                validated_envelopes = Some(plan.envelopes.as_slice().try_into().unwrap());
            }
            if let Some(form_label) = plan.form.as_deref() {
                transition_form = TransitionForm::parse(form_label)?;
            } else {
                transition_form = TransitionForm::BeatBlend;
            }
            if let Some(sweep) = &plan.filter_sweep {
                validated_out_filter = sweep.outgoing.as_ref().map(validate_filter_leg).transpose()?;
                validated_in_filter = sweep.incoming.as_ref().map(validate_filter_leg).transpose()?;
            }
            if let Some(reverb) = &plan.reverb_tail {
                validated_reverb_tail = Some(validate_reverb_tail(reverb)?);
            }
            if let Some(glide) = &plan.glide {
                validated_glide = Some(validate_mix_glide(glide, f64::from(plan.rate))?);
            }
            let max_out_rate = validated_glide
                .as_ref()
                .map_or(f64::from(plan.rate), MixGlideCurve::max_outgoing_rate);
            if plan.out_start < self.position() + 0.25
                || plan.out_start + plan.duration * max_out_rate > current_end + 0.001
                || (plan.in_start - ready.start_position).abs() > 0.001
                || plan.duration + 0.25 > next_remaining
            {
                return Ok(None);
            }
            fade_secs = plan.duration;
            auto_rate = plan.rate;
            auto_start_sample = Some(
                (((plan.out_start - self.seek_base) * sample_rate as f64).round() as u64)
                    * channels,
            );
        }
        let fade_samples = ((fade_secs * sample_rate as f64).round() as u64) * channels;
        let latest_sample =
            (((remaining_secs - fade_secs).max(0.0) * sample_rate as f64) as u64) * channels;
        let earliest_sample = latest_sample
            .saturating_sub(((search_secs * rate as f64) as u64) / channels * channels);
        ready.shared.set_preloading(false);
        self.transitioning.store(true, Ordering::Release);
        let signals = playback.queue_transition(
            Arc::clone(&ready.shared),
            TransitionPlan {
                earliest_sample,
                latest_sample,
                fade_samples,
                quiet_threshold,
                quiet_windows_required,
                auto_start_sample,
                level_ratio: automix.as_ref().map(|plan| plan.level_ratio),
                envelopes: validated_envelopes,
                gapless,
                form: transition_form,
                out_filter: validated_out_filter,
                in_filter: validated_in_filter,
                reverb_tail: validated_reverb_tail,
                mix_glide: validated_glide,
            },
        );
        let signals = match signals {
            Ok(signals) => signals,
            Err(error) => {
                self.transitioning.store(false, Ordering::Release);
                return Err(error);
            }
        };
        let ramp_back = if let Some(glide) = validated_glide {
            self.tempo.lock().arm_automix_glide(
                glide.outgoing_start_rate,
                glide.outgoing_end_rate,
                fade_secs,
            );
            if (glide.incoming_start_rate - 1.0).abs() >= 1e-4
                || (glide.incoming_end_rate - 1.0).abs() >= 1e-4
            {
                ready.tempo.lock().arm_automix_glide(
                    glide.incoming_start_rate,
                    glide.incoming_end_rate,
                    fade_secs,
                );
            }
            if glide.needs_ramp_back() {
                Some((glide.incoming_end_rate, glide.ramp_back_seconds))
            } else {
                None
            }
        } else {
            self.tempo.lock().set_automix_rate(auto_rate);
            None
        };
        self.transition_dsp = Some(TransitionDsp {
            id: id.to_owned(),
            start_position: ready.start_position,
            keep_vocal_balance: ready.keep_vocal_balance,
            initial_speed: ready.config.speed,
            shared: Arc::clone(&ready.shared),
            equalizer: Arc::clone(&ready.equalizer),
            tempo: Arc::clone(&ready.tempo),
            kind: if automix.is_some() {
                TransitionKind::AutoMix
            } else if gapless {
                TransitionKind::Gapless
            } else {
                TransitionKind::Crossfade
            },
            ramp_back,
        });
        Ok(Some(ArmedTransition {
            ready,
            started: signals.started,
            completed: signals.completed,
            decision: signals.decision,
            fade_seconds: fade_secs,
            token: self.load_token.load(Ordering::Acquire),
            cancelled: signals.cancelled,
        }))
    }

    /// 用户改变速度或音调时撤回自动混音
    pub(super) fn cancel_automix(&self) {
        self.tempo.lock().set_automix_rate(1.0);
        if let Some(dsp) = &self.transition_dsp {
            dsp.tempo.lock().set_automix_rate(1.0);
            if dsp.kind == TransitionKind::AutoMix {
                if let Some(playback) = &self.playback {
                    playback.cancel_transition();
                }
            }
        }
    }

    /// 实时回调撤回混音后恢复当前曲的普通播放状态
    pub fn finish_cancelled_transition(&mut self) {
        self.cancel_automix();
        self.transitioning.store(false, Ordering::Release);
        self.transition_dsp = None;
        if let Some(playback) = &self.playback {
            playback.drain_retired();
        }
    }

    /// 输出回调完成交接后，切换播放器的曲目状态和解码资源
    pub fn commit_prepared_transition(
        &mut self,
        mut transition: ArmedTransition,
    ) -> Option<AudioMetadata> {
        if transition.token != self.load_token.load(Ordering::Acquire)
            || !transition.completed.load(Ordering::Acquire)
        {
            return None;
        }
        self.stop_position_timer();
        if let Some(handle) = self.pending_load_handle.take() {
            handle.cancel();
        }
        if let Some(shared) = self.shared.replace(Arc::clone(&transition.ready.shared)) {
            shared.stop();
        }
        self.decoder_thread = transition.ready.decoder.take();
        self.pending_load_handle = transition.ready.cancel.take();
        self.replace_dsp(
            Arc::clone(&transition.ready.equalizer),
            Arc::clone(&transition.ready.tempo),
        );
        let pending_ramp_back = self.transition_dsp.as_ref().and_then(|dsp| dsp.ramp_back);
        if let Some((start_rate, duration_seconds)) = pending_ramp_back {
            self.tempo
                .lock()
                .arm_automix_ramp_back(start_rate, duration_seconds);
        }
        self.seek_base = transition.ready.start_position;
        self.current_source = Some(transition.ready.source.clone());
        self.audio_duration = transition.ready.metadata.duration_secs;
        self.original_sample_rate = transition.ready.metadata.original_sample_rate;
        self.original_bits = transition.ready.metadata.bits_per_sample;
        self.cover_raw = transition.ready.metadata.cover_raw.take();
        self.playback.as_ref()?.drain_retired();
        self.transitioning.store(false, Ordering::Release);
        self.transition_dsp = None;
        self.load_token.fetch_add(1, Ordering::AcqRel);
        self.start_position_timer();
        self.start_fft_timer();
        Some(transition.ready.metadata.clone())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_filter_sweep_bounds_and_modes() {
        assert!(validate_filter_leg(&FilterSweepLegSettings {
            mode: "hpf".to_string(),
            start_hz: 20.0,
            end_hz: 2000.0,
            q: Some(0.707),
        })
        .is_ok());
        assert!(validate_filter_leg(&FilterSweepLegSettings {
            mode: "bandpass".to_string(),
            start_hz: 100.0,
            end_hz: 1000.0,
            q: None,
        })
        .is_err());
        assert!(validate_filter_leg(&FilterSweepLegSettings {
            mode: "lpf".to_string(),
            start_hz: f64::NAN,
            end_hz: 1000.0,
            q: None,
        })
        .is_err());
        assert!(validate_filter_leg(&FilterSweepLegSettings {
            mode: "lpf".to_string(),
            start_hz: 200.0,
            end_hz: 30_000.0,
            q: None,
        })
        .is_err());
        assert!(validate_filter_leg(&FilterSweepLegSettings {
            mode: "hpf".to_string(),
            start_hz: 200.0,
            end_hz: 2000.0,
            q: Some(10.0),
        })
        .is_err());
    }

    #[test]
    fn validates_reverb_tail_and_mix_glide_bounds() {
        assert!(validate_reverb_tail(&ReverbTailSettings {
            decay_seconds: 2.4,
            damping: 0.45,
            wet_level: 0.65,
            send_cutoff: Some(0.6),
        })
        .is_ok());
        assert!(validate_reverb_tail(&ReverbTailSettings {
            decay_seconds: f64::INFINITY,
            damping: 0.45,
            wet_level: 0.65,
            send_cutoff: None,
        })
        .is_err());
        assert!(validate_reverb_tail(&ReverbTailSettings {
            decay_seconds: 2.0,
            damping: 0.99,
            wet_level: 0.5,
            send_cutoff: None,
        })
        .is_err());
        assert!(validate_mix_glide(
            &MixGlideSettings {
                outgoing_start_rate: None,
                outgoing_end_rate: 1.05,
                incoming_start_rate: 0.96,
                incoming_end_rate: Some(1.02),
                ramp_back_seconds: 3.0,
            },
            1.0
        )
        .is_ok());
        assert!(validate_mix_glide(
            &MixGlideSettings {
                outgoing_start_rate: Some(0.5),
                outgoing_end_rate: 1.0,
                incoming_start_rate: 1.0,
                incoming_end_rate: None,
                ramp_back_seconds: 2.0,
            },
            1.0
        )
        .is_err());
        assert!(validate_mix_glide(
            &MixGlideSettings {
                outgoing_start_rate: None,
                outgoing_end_rate: f64::NAN,
                incoming_start_rate: 1.0,
                incoming_end_rate: None,
                ramp_back_seconds: 2.0,
            },
            1.0
        )
        .is_err());
    }
}
