use std::sync::{Arc, OnceLock};

use anyhow::Result;
use parking_lot::Mutex;
use tokio::runtime::Runtime;
use windows::{
    core::{Ref, HSTRING},
    Foundation::{TimeSpan, TypedEventHandler, Uri},
    Media::{
        MediaPlaybackStatus, MediaPlaybackType, Playback::MediaPlayer,
        SystemMediaTransportControls, SystemMediaTransportControlsButton,
        SystemMediaTransportControlsButtonPressedEventArgs,
        SystemMediaTransportControlsTimelineProperties,
    },
    Storage::Streams::RandomAccessStreamReference,
};

use super::{
    clamp_non_negative_ms, emit_command, MediaCommandCallback, SystemMediaControls,
    SystemMediaMetadata,
};

const HNS_PER_MS: f64 = 10_000.0;

static WINRT_RT: OnceLock<Runtime> = OnceLock::new();

fn ensure_mta() {
    unsafe {
        let _ = windows::Win32::System::Com::CoIncrementMTAUsage();
    }
}

fn winrt_runtime() -> &'static Runtime {
    WINRT_RT.get_or_init(|| {
        tokio::runtime::Builder::new_multi_thread()
            .worker_threads(2)
            .enable_all()
            .on_thread_start(ensure_mta)
            .build()
            .expect("Failed to initialize Windows SMTC runtime")
    })
}

struct SmtcContext {
    player: MediaPlayer,
    button_pressed_token: i64,
    callback: Option<Arc<MediaCommandCallback>>,
}

impl SmtcContext {
    fn smtc(&self) -> Result<SystemMediaTransportControls> {
        Ok(self.player.SystemMediaTransportControls()?)
    }
}

impl Drop for SmtcContext {
    fn drop(&mut self) {
        if let Ok(smtc) = self.smtc() {
            let _ = smtc.RemoveButtonPressed(self.button_pressed_token);
            let _ = smtc.SetIsEnabled(false);
        }
    }
}

static CTX: Mutex<Option<SmtcContext>> = Mutex::new(None);

fn dispatch_button(button: SystemMediaTransportControlsButton) {
    let command = match button {
        SystemMediaTransportControlsButton::Play => Some("play"),
        SystemMediaTransportControlsButton::Pause => Some("pause"),
        SystemMediaTransportControlsButton::Stop => Some("stop"),
        SystemMediaTransportControlsButton::Next => Some("next"),
        SystemMediaTransportControlsButton::Previous => Some("prev"),
        _ => None,
    };

    let Some(command) = command else {
        return;
    };

    let callback = CTX
        .lock()
        .as_ref()
        .and_then(|ctx| ctx.callback.clone());

    emit_command(callback.as_deref(), command);
}

fn build_thumbnail_from_url(url: Option<&str>) -> Option<RandomAccessStreamReference> {
    let trimmed = url?.trim();
    if trimmed.is_empty() {
        return None;
    }
    let uri = Uri::CreateUri(&HSTRING::from(trimmed)).ok()?;
    RandomAccessStreamReference::CreateFromUri(&uri).ok()
}

fn apply_metadata(ctx: &SmtcContext, meta: &SystemMediaMetadata) -> Result<()> {
    let smtc = ctx.smtc()?;
    smtc.SetIsEnabled(true)?;

    let updater = smtc.DisplayUpdater()?;
    updater.SetType(MediaPlaybackType::Music)?;

    let props = updater.MusicProperties()?;
    props.SetTitle(&HSTRING::from(meta.title.as_str()))?;
    props.SetArtist(&HSTRING::from(meta.artist.as_str()))?;
    props.SetAlbumTitle(&HSTRING::from(meta.album.as_str()))?;

    let thumb = build_thumbnail_from_url(meta.cover_url.as_deref());
    updater.SetThumbnail(thumb.as_ref())?;
    updater.Update()?;

    if let Some(duration_ms) = meta.duration_ms {
        let clamped_duration = clamp_non_negative_ms(duration_ms);
        if clamped_duration > 0.0 {
            let _ = apply_timeline(ctx, 0.0, clamped_duration);
        }
    }

    Ok(())
}

fn apply_timeline(ctx: &SmtcContext, position_ms: f64, duration_ms: f64) -> Result<()> {
    let pos = clamp_non_negative_ms(position_ms);
    let dur = clamp_non_negative_ms(duration_ms).max(pos);

    let props = SystemMediaTransportControlsTimelineProperties::new()?;
    props.SetStartTime(TimeSpan { Duration: 0 })?;
    props.SetMinSeekTime(TimeSpan { Duration: 0 })?;
    props.SetPosition(TimeSpan {
        Duration: (pos * HNS_PER_MS) as i64,
    })?;
    props.SetEndTime(TimeSpan {
        Duration: (dur * HNS_PER_MS) as i64,
    })?;
    props.SetMaxSeekTime(TimeSpan {
        Duration: (dur * HNS_PER_MS) as i64,
    })?;

    ctx.smtc()?.UpdateTimelineProperties(&props)?;
    Ok(())
}

pub struct WindowsMediaControls;

impl WindowsMediaControls {
    pub const fn new() -> Self {
        Self
    }

    fn init_inner(&self, on_command: Option<MediaCommandCallback>) -> Result<()> {
        ensure_mta();

        let callback = on_command.map(Arc::new);
        {
            let mut guard = CTX.lock();
            if let Some(ctx) = guard.as_mut() {
                if callback.is_some() {
                    ctx.callback = callback;
                }
                ctx.smtc()?.SetIsEnabled(true)?;
                return Ok(());
            }
        }

        let player = MediaPlayer::new()?;
        let smtc = player.SystemMediaTransportControls()?;

        smtc.SetIsEnabled(true)?;
        smtc.SetIsPlayEnabled(true)?;
        smtc.SetIsPauseEnabled(true)?;
        smtc.SetIsStopEnabled(true)?;
        smtc.SetIsNextEnabled(true)?;
        smtc.SetIsPreviousEnabled(true)?;

        let btn_handler = TypedEventHandler::new(
            move |_: Ref<SystemMediaTransportControls>,
                  args: Ref<SystemMediaTransportControlsButtonPressedEventArgs>| {
                if let Some(args) = args.as_ref() {
                    dispatch_button(args.Button()?);
                }
                Ok(())
            },
        );
        let button_pressed_token = smtc.ButtonPressed(&btn_handler)?;

        let context = SmtcContext {
            player,
            button_pressed_token,
            callback,
        };

        *CTX.lock() = Some(context);
        Ok(())
    }
}

impl SystemMediaControls for WindowsMediaControls {
    fn init(&self, on_command: Option<MediaCommandCallback>) -> bool {
        self.init_inner(on_command).is_ok()
    }

    fn set_metadata(&self, meta: SystemMediaMetadata) {
        winrt_runtime().spawn(async move {
            let guard = CTX.lock();
            if let Some(ctx) = guard.as_ref() {
                let _ = apply_metadata(ctx, &meta);
            }
        });
    }

    fn set_playback_state(&self, is_playing: bool) {
        let status = if is_playing {
            MediaPlaybackStatus::Playing
        } else {
            MediaPlaybackStatus::Paused
        };
        winrt_runtime().spawn(async move {
            let guard = CTX.lock();
            if let Some(ctx) = guard.as_ref() {
                if let Ok(smtc) = ctx.smtc() {
                    let _ = smtc.SetPlaybackStatus(status);
                }
            }
        });
    }

    fn set_timeline(&self, position_ms: f64, duration_ms: f64) {
        winrt_runtime().spawn(async move {
            let guard = CTX.lock();
            if let Some(ctx) = guard.as_ref() {
                let _ = apply_timeline(ctx, position_ms, duration_ms);
            }
        });
    }

    fn clear(&self) {
        winrt_runtime().spawn(async move {
            let guard = CTX.lock();
            if let Some(ctx) = guard.as_ref() {
                if let Ok(smtc) = ctx.smtc() {
                    if let Ok(updater) = smtc.DisplayUpdater() {
                        let _ = updater.ClearAll();
                        let _ = updater.Update();
                    }
                    let _ = smtc.SetPlaybackStatus(MediaPlaybackStatus::Stopped);
                }
            }
        });
    }

    fn shutdown(&self) {
        *CTX.lock() = None;
    }
}
