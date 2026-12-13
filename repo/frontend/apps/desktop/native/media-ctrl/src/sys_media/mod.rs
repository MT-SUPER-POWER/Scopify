use std::sync::OnceLock;

use napi::{
    threadsafe_function::{ThreadsafeFunction, ThreadsafeFunctionCallMode, UnknownReturnValue},
    Status,
};
use napi_derive::napi;

/// Cross-platform media command callback: `(err: Error | null, command: string) => void`.
/// Weak = true keeps the Node/Electron event loop from hanging on shutdown.
pub type MediaCommandCallback =
    ThreadsafeFunction<String, UnknownReturnValue, String, Status, true, true>;

#[napi(object)]
#[derive(Debug, Clone, PartialEq)]
pub struct MediaCtrlMetadata {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub cover_url: Option<String>,
    pub duration_ms: Option<f64>,
}

pub(crate) fn emit_command(callback: Option<&MediaCommandCallback>, command: &'static str) {
    if let Some(tsfn) = callback {
        let _ = tsfn.call(Ok(command.to_string()), ThreadsafeFunctionCallMode::NonBlocking);
    }
}

pub(crate) fn clamp_non_negative_ms(value: f64) -> f64 {
    if value.is_finite() && value > 0.0 {
        value
    } else {
        0.0
    }
}

pub trait SystemMediaControls: Send + Sync {
    fn init(&self, on_command: Option<MediaCommandCallback>) -> bool;
    fn set_metadata(&self, meta: MediaCtrlMetadata);
    fn set_playback_state(&self, is_playing: bool);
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
    fn set_metadata(&self, _meta: MediaCtrlMetadata) {}
    fn set_playback_state(&self, _is_playing: bool) {}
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
}
