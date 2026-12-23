//! Cross-platform Discord Rich Presence and system media controls NAPI-RS module for Scopify.

mod discord;
mod sys_media;

use napi_derive::napi;

pub use discord::{DiscordNativeActivity, DiscordNativeStatus};
pub use sys_media::{MediaCommandCallback, MediaCtrlMetadata};

#[napi]
pub async fn discord_connect(application_id: String) -> DiscordNativeStatus {
    discord::connect(application_id).await
}

#[napi]
pub async fn discord_set_activity(payload: DiscordNativeActivity) -> DiscordNativeStatus {
    discord::set_activity(payload).await
}

#[napi]
pub async fn discord_clear_activity() -> DiscordNativeStatus {
    discord::clear_activity().await
}

#[napi]
pub async fn discord_disconnect() -> DiscordNativeStatus {
    discord::disconnect().await
}

#[napi]
pub fn discord_get_status() -> DiscordNativeStatus {
    discord::get_status()
}

#[napi(ts_args_type = "onCommand?: (err: Error | null, command: string) => void")]
pub fn media_ctrl_init(on_command: Option<MediaCommandCallback>) -> bool {
    sys_media::get_platform_controls().init(on_command)
}

#[napi]
pub fn media_ctrl_set_metadata(meta: MediaCtrlMetadata) {
    sys_media::get_platform_controls().set_metadata(meta.into_system_metadata());
}

#[napi]
pub fn media_ctrl_set_playback_state(is_playing: bool, playback_rate: Option<f64>) {
    sys_media::get_platform_controls().set_playback_state(is_playing, playback_rate);
}

#[napi]
pub fn media_ctrl_set_timeline(position_ms: f64, duration_ms: f64) {
    sys_media::get_platform_controls().set_timeline(position_ms, duration_ms);
}

#[napi]
pub fn media_ctrl_clear() {
    sys_media::get_platform_controls().clear();
}

#[napi]
pub fn media_ctrl_shutdown() {
    sys_media::get_platform_controls().shutdown();
}
