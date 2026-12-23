use std::sync::OnceLock;

use napi::{
    bindgen_prelude::Buffer,
    threadsafe_function::{ThreadsafeFunction, ThreadsafeFunctionCallMode, UnknownReturnValue},
    Status,
};
use napi_derive::napi;

/// Cross-platform media command callback: `(err: Error | null, command: string) => void`.
/// Weak = true keeps the Node/Electron event loop from hanging on shutdown.
pub type MediaCommandCallback =
    ThreadsafeFunction<String, UnknownReturnValue, String, Status, true, true>;

#[napi(object)]
pub struct MediaCtrlMetadata {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub cover_url: Option<String>,
    pub cover_data: Option<Buffer>,
    pub duration_ms: Option<f64>,
}

/// Send + Sync internal metadata converted from NAPI input so platforms like Windows
/// can safely move it onto background WinRT threads.
#[derive(Debug, Clone, PartialEq)]
pub struct SystemMediaMetadata {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub cover_url: Option<String>,
    pub cover_data: Option<Vec<u8>>,
    pub duration_ms: Option<f64>,
}

impl MediaCtrlMetadata {
    pub fn into_system_metadata(self) -> SystemMediaMetadata {
        SystemMediaMetadata {
            title: self.title,
            artist: self.artist,
            album: self.album,
            cover_url: self.cover_url,
            cover_data: self.cover_data.map(|buffer| buffer.to_vec()),
            duration_ms: self.duration_ms,
        }
    }
}

pub(crate) fn emit_command(callback: Option<&MediaCommandCallback>, command: &'static str) {
    emit_command_string(callback, command.to_string());
}

pub(crate) fn emit_command_string(callback: Option<&MediaCommandCallback>, command: String) {
    if let Some(tsfn) = callback {
        let _ = tsfn.call(Ok(command), ThreadsafeFunctionCallMode::NonBlocking);
    }
}

pub(crate) fn clamp_non_negative_ms(value: f64) -> f64 {
    if value.is_finite() && value > 0.0 {
        value
    } else {
        0.0
    }
}

pub(crate) fn resolve_playback_rate(is_playing: bool, playback_rate: Option<f64>) -> f64 {
    if !is_playing {
        return 0.0;
    }
    match playback_rate {
        Some(rate) if rate.is_finite() && rate > 0.0 => rate,
        _ => 1.0,
    }
}

pub trait SystemMediaControls: Send + Sync {
    fn init(&self, on_command: Option<MediaCommandCallback>) -> bool;
    fn set_metadata(&self, meta: SystemMediaMetadata);
    fn set_playback_state(&self, is_playing: bool, playback_rate: Option<f64>);
    fn set_timeline(&self, position_ms: f64, duration_ms: f64);
    fn clear(&self);
    fn shutdown(&self);
}

#[cfg(target_os = "windows")]
mod windows;

#[cfg(target_os = "macos")]
mod macos;

static CONTROLS: OnceLock<Box<dyn SystemMediaControls>> = OnceLock::new();

pub fn get_platform_controls() -> &'static dyn SystemMediaControls {
    CONTROLS
        .get_or_init(|| {
            #[cfg(target_os = "windows")]
            {
                Box::new(windows::WindowsMediaControls::new())
            }

            #[cfg(target_os = "macos")]
            {
                Box::new(macos::MacosMediaControls::new())
            }

            #[cfg(not(any(target_os = "windows", target_os = "macos")))]
            {
                Box::new(NoOpMediaControls)
            }
        })
        .as_ref()
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
struct NoOpMediaControls;

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
impl SystemMediaControls for NoOpMediaControls {
    fn init(&self, _on_command: Option<MediaCommandCallback>) -> bool {
        false
    }
    fn set_metadata(&self, _meta: SystemMediaMetadata) {}
    fn set_playback_state(&self, _is_playing: bool, _playback_rate: Option<f64>) {}
    fn set_timeline(&self, _position_ms: f64, _duration_ms: f64) {}
    fn clear(&self) {}
    fn shutdown(&self) {}
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clamp_non_negative_ms_handles_invalid_and_negative_values() {
        assert_eq!(clamp_non_negative_ms(1234.5), 1234.5);
        assert_eq!(clamp_non_negative_ms(-100.0), 0.0);
        assert_eq!(clamp_non_negative_ms(f64::NAN), 0.0);
        assert_eq!(clamp_non_negative_ms(f64::INFINITY), 0.0);
    }

    #[test]
    fn resolve_playback_rate_normalizes_state_and_invalid_rates() {
        assert_eq!(resolve_playback_rate(true, None), 1.0);
        assert_eq!(resolve_playback_rate(true, Some(1.5)), 1.5);
        assert_eq!(resolve_playback_rate(true, Some(0.0)), 1.0);
        assert_eq!(resolve_playback_rate(true, Some(-0.5)), 1.0);
        assert_eq!(resolve_playback_rate(true, Some(f64::NAN)), 1.0);
        assert_eq!(resolve_playback_rate(true, Some(f64::INFINITY)), 1.0);
        assert_eq!(resolve_playback_rate(false, None), 0.0);
        assert_eq!(resolve_playback_rate(false, Some(1.5)), 0.0);
    }
}
