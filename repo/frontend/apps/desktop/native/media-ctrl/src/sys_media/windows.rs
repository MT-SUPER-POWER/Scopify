use std::sync::{Arc, OnceLock};

use anyhow::Result;
use parking_lot::Mutex;
use tokio::{runtime::Runtime, sync::mpsc};
use windows::{
    core::{Ref, HSTRING},
    Foundation::{TimeSpan, TypedEventHandler, Uri},
    Media::{
        MediaPlaybackStatus, MediaPlaybackType, Playback::MediaPlayer,
        PlaybackPositionChangeRequestedEventArgs, SystemMediaTransportControls,
        SystemMediaTransportControlsButton, SystemMediaTransportControlsButtonPressedEventArgs,
        SystemMediaTransportControlsTimelineProperties,
    },
    Storage::Streams::{DataWriter, InMemoryRandomAccessStream, RandomAccessStreamReference},
};

use super::{
    clamp_non_negative_ms, emit_command, emit_command_string, resolve_playback_rate,
    MediaCommandCallback, SystemMediaControls, SystemMediaMetadata,
};

const HNS_PER_MS: f64 = 10_000.0;

enum SmtcCommand {
    SetMetadata(SystemMediaMetadata),
    SetPlaybackState {
        is_playing: bool,
        playback_rate: Option<f64>,
    },
    SetTimeline {
        position_ms: f64,
        duration_ms: f64,
    },
    Clear,
}

static WINRT_RT: OnceLock<Runtime> = OnceLock::new();
static SMTC_TX: OnceLock<mpsc::UnboundedSender<SmtcCommand>> = OnceLock::new();

fn ensure_mta() {
    unsafe {
        let _ = windows::Win32::System::Com::CoIncrementMTAUsage();
    }
}

fn enqueue_command(command: SmtcCommand) {
    let tx = SMTC_TX.get_or_init(|| {
        let (tx, mut rx) = mpsc::unbounded_channel::<SmtcCommand>();
        let runtime = tokio::runtime::Builder::new_multi_thread()
            .worker_threads(1)
            .enable_all()
            .on_thread_start(ensure_mta)
            .build()
            .expect("Failed to initialize Windows SMTC runtime");
        runtime.spawn(async move {
            while let Some(cmd) = rx.recv().await {
                process_command(cmd).await;
            }
        });
        let _ = WINRT_RT.set(runtime);
        tx
    });
    let _ = tx.send(command);
}

struct SmtcContext {
    player: MediaPlayer,
    button_pressed_token: i64,
    seek_requested_token: i64,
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
            let _ = smtc.RemovePlaybackPositionChangeRequested(self.seek_requested_token);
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

fn dispatch_seek(position_ms: f64) {
    if !position_ms.is_finite() || position_ms < 0.0 {
        return;
    }
    let callback = CTX
        .lock()
        .as_ref()
        .and_then(|ctx| ctx.callback.clone());

    emit_command_string(callback.as_deref(), format!("seek:{position_ms:.0}"));
}

fn build_thumbnail_from_url(url: Option<&str>) -> Option<RandomAccessStreamReference> {
    let trimmed = url?.trim();
    if trimmed.is_empty() {
        return None;
    }
    let lower = trimmed.to_ascii_lowercase();
    if !lower.starts_with("http://") && !lower.starts_with("https://") {
        return None;
    }
    let uri = Uri::CreateUri(&HSTRING::from(trimmed)).ok()?;
    RandomAccessStreamReference::CreateFromUri(&uri).ok()
}

async fn build_thumbnail_from_bytes(bytes: &[u8]) -> Option<RandomAccessStreamReference> {
    if bytes.is_empty() {
        return None;
    }
    let result: windows::core::Result<RandomAccessStreamReference> = async {
        let stream = InMemoryRandomAccessStream::new()?;
        let writer = DataWriter::CreateDataWriter(&stream)?;
        writer.WriteBytes(bytes)?;
        writer.StoreAsync()?.await?;
        writer.DetachStream()?;
        stream.Seek(0)?;
        RandomAccessStreamReference::CreateFromStream(&stream)
    }
    .await;
    result.ok()
}

async fn build_thumbnail(meta: &SystemMediaMetadata) -> Option<RandomAccessStreamReference> {
    if let Some(bytes) = meta.cover_data.as_deref() {
        if let Some(thumb) = build_thumbnail_from_bytes(bytes).await {
            return Some(thumb);
        }
    }
    build_thumbnail_from_url(meta.cover_url.as_deref())
}

fn apply_metadata(
    ctx: &SmtcContext,
    meta: &SystemMediaMetadata,
    thumb: Option<&RandomAccessStreamReference>,
) -> Result<()> {
    let smtc = ctx.smtc()?;
    smtc.SetIsEnabled(true)?;

    let updater = smtc.DisplayUpdater()?;
    updater.SetType(MediaPlaybackType::Music)?;

    let props = updater.MusicProperties()?;
    props.SetTitle(&HSTRING::from(meta.title.as_str()))?;
    props.SetArtist(&HSTRING::from(meta.artist.as_str()))?;
    props.SetAlbumTitle(&HSTRING::from(meta.album.as_str()))?;

    updater.SetThumbnail(thumb)?;
    updater.Update()?;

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
        if let Ok(command_manager) = player.CommandManager() {
            let _ = command_manager.SetIsEnabled(false);
        }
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

        let seek_handler = TypedEventHandler::new(
            move |_: Ref<SystemMediaTransportControls>,
                  args: Ref<PlaybackPositionChangeRequestedEventArgs>| {
                if let Some(args) = args.as_ref() {
                    let pos_ms = (args.RequestedPlaybackPosition()?.Duration as f64) / HNS_PER_MS;
                    dispatch_seek(pos_ms);
                }
                Ok(())
            },
        );
        let seek_requested_token = smtc.PlaybackPositionChangeRequested(&seek_handler)?;

        let context = SmtcContext {
            player,
            button_pressed_token,
            seek_requested_token,
            callback,
        };

        *CTX.lock() = Some(context);
        Ok(())
    }
}

async fn process_command(command: SmtcCommand) {
    match command {
        SmtcCommand::SetMetadata(meta) => {
            let thumb = build_thumbnail(&meta).await;
            let guard = CTX.lock();
            if let Some(ctx) = guard.as_ref() {
                let _ = apply_metadata(ctx, &meta, thumb.as_ref());
            }
        }
        SmtcCommand::SetPlaybackState {
            is_playing,
            playback_rate,
        } => {
            let status = if is_playing {
                MediaPlaybackStatus::Playing
            } else {
                MediaPlaybackStatus::Paused
            };
            let rate = resolve_playback_rate(is_playing, playback_rate);
            let guard = CTX.lock();
            if let Some(ctx) = guard.as_ref() {
                if let Ok(smtc) = ctx.smtc() {
                    let _ = smtc.SetPlaybackStatus(status);
                    let _ = smtc.SetPlaybackRate(rate);
                }
            }
        }
        SmtcCommand::SetTimeline {
            position_ms,
            duration_ms,
        } => {
            let guard = CTX.lock();
            if let Some(ctx) = guard.as_ref() {
                let _ = apply_timeline(ctx, position_ms, duration_ms);
            }
        }
        SmtcCommand::Clear => {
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
        }
    }
}

impl SystemMediaControls for WindowsMediaControls {
    fn init(&self, on_command: Option<MediaCommandCallback>) -> bool {
        self.init_inner(on_command).is_ok()
    }

    fn set_metadata(&self, meta: SystemMediaMetadata) {
        enqueue_command(SmtcCommand::SetMetadata(meta));
    }

    fn set_playback_state(&self, is_playing: bool, playback_rate: Option<f64>) {
        enqueue_command(SmtcCommand::SetPlaybackState {
            is_playing,
            playback_rate,
        });
    }

    fn set_timeline(&self, position_ms: f64, duration_ms: f64) {
        enqueue_command(SmtcCommand::SetTimeline {
            position_ms,
            duration_ms,
        });
    }

    fn clear(&self) {
        enqueue_command(SmtcCommand::Clear);
    }

    fn shutdown(&self) {
        *CTX.lock() = None;
    }
}
