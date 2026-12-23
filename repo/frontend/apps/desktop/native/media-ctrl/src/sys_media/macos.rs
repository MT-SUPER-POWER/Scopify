use std::{
    ptr::NonNull,
    sync::{Arc, Mutex},
    time::{SystemTime, UNIX_EPOCH},
};

use block2::RcBlock;
use objc2::{
    rc::Retained,
    runtime::{AnyObject, ProtocolObject},
    AnyThread, Message,
};
use objc2_app_kit::NSImage;
use objc2_foundation::{NSData, NSMutableDictionary, NSNumber, NSSize, NSString};
use objc2_media_player::{
    MPChangePlaybackPositionCommandEvent, MPMediaItemArtwork, MPMediaItemPropertyAlbumTitle,
    MPMediaItemPropertyArtist, MPMediaItemPropertyArtwork, MPMediaItemPropertyPersistentID,
    MPMediaItemPropertyPlaybackDuration, MPMediaItemPropertyTitle, MPNowPlayingInfoCenter,
    MPNowPlayingInfoPropertyDefaultPlaybackRate, MPNowPlayingInfoPropertyElapsedPlaybackTime,
    MPNowPlayingInfoPropertyPlaybackRate, MPNowPlayingPlaybackState, MPRemoteCommand,
    MPRemoteCommandCenter, MPRemoteCommandEvent, MPRemoteCommandHandlerStatus,
};

use super::{
    clamp_non_negative_ms, emit_command, emit_command_string, resolve_playback_rate,
    MediaCommandCallback, SystemMediaControls, SystemMediaMetadata,
};

pub struct MacosMediaControls {
    np_info_ctr: Retained<MPNowPlayingInfoCenter>,
    cmd_ctr: Retained<MPRemoteCommandCenter>,
    info: Mutex<Retained<NSMutableDictionary<NSString, AnyObject>>>,
    event_handler: Arc<Mutex<Option<MediaCommandCallback>>>,
    target_tokens: Mutex<Vec<(Retained<MPRemoteCommand>, Retained<AnyObject>)>>,
}

unsafe impl Send for MacosMediaControls {}
unsafe impl Sync for MacosMediaControls {}

impl MacosMediaControls {
    pub fn new() -> Self {
        unsafe {
            Self {
                np_info_ctr: MPNowPlayingInfoCenter::defaultCenter(),
                cmd_ctr: MPRemoteCommandCenter::sharedCommandCenter(),
                info: Mutex::new(NSMutableDictionary::new()),
                event_handler: Arc::new(Mutex::new(None)),
                target_tokens: Mutex::new(Vec::new()),
            }
        }
    }

    fn store_token(&self, command: &MPRemoteCommand, token: Retained<AnyObject>) {
        if let Ok(mut tokens) = self.target_tokens.lock() {
            tokens.push((command.retain(), token));
        }
    }

    fn clear_targets(&self) {
        if let Ok(mut tokens) = self.target_tokens.lock() {
            for (cmd, token) in tokens.drain(..) {
                unsafe {
                    cmd.removeTarget(Some(&token));
                }
            }
        }
    }

    fn add_handler(&self, command: &MPRemoteCommand, command_name: &'static str) {
        let handler_arc = Arc::clone(&self.event_handler);
        let block = RcBlock::new(
            move |_: NonNull<MPRemoteCommandEvent>| -> MPRemoteCommandHandlerStatus {
                if let Ok(guard) = handler_arc.lock() {
                    emit_command(guard.as_ref(), command_name);
                }
                MPRemoteCommandHandlerStatus::Success
            },
        );
        unsafe {
            command.setEnabled(true);
            let token = command.addTargetWithHandler(&block);
            self.store_token(command, token);
        }
    }

    fn add_seek_handler(&self) {
        let command = unsafe { self.cmd_ctr.changePlaybackPositionCommand() };
        let handler_arc = Arc::clone(&self.event_handler);
        let block = RcBlock::new(
            move |event: NonNull<MPRemoteCommandEvent>| -> MPRemoteCommandHandlerStatus {
                let seek_evt = unsafe { Retained::retain(event.as_ptr()) }
                    .and_then(|e| e.downcast::<MPChangePlaybackPositionCommandEvent>().ok());
                if let Some(e) = seek_evt {
                    let position_ms = unsafe { e.positionTime() } * 1000.0;
                    if position_ms.is_finite() && position_ms >= 0.0 {
                        if let Ok(guard) = handler_arc.lock() {
                            emit_command_string(guard.as_ref(), format!("seek:{position_ms:.0}"));
                        }
                    }
                }
                MPRemoteCommandHandlerStatus::Success
            },
        );
        unsafe {
            command.setEnabled(true);
            let token = command.addTargetWithHandler(&block);
            self.store_token(&command, token);
        }
    }

    fn set_commands_enabled(&self, enabled: bool) {
        unsafe {
            self.cmd_ctr.playCommand().setEnabled(enabled);
            self.cmd_ctr.pauseCommand().setEnabled(enabled);
            self.cmd_ctr.togglePlayPauseCommand().setEnabled(enabled);
            self.cmd_ctr.nextTrackCommand().setEnabled(enabled);
            self.cmd_ctr.previousTrackCommand().setEnabled(enabled);
            self.cmd_ctr.stopCommand().setEnabled(enabled);
            self.cmd_ctr
                .changePlaybackPositionCommand()
                .setEnabled(enabled);
        }
    }

    fn setup_listeners(&self) {
        self.clear_targets();
        unsafe {
            self.add_handler(&self.cmd_ctr.playCommand(), "play");
            self.add_handler(&self.cmd_ctr.pauseCommand(), "pause");
            self.add_handler(&self.cmd_ctr.togglePlayPauseCommand(), "toggle");
            self.add_handler(&self.cmd_ctr.previousTrackCommand(), "prev");
            self.add_handler(&self.cmd_ctr.nextTrackCommand(), "next");
            self.add_handler(&self.cmd_ctr.stopCommand(), "stop");
        }
        self.add_seek_handler();
    }

    fn load_local_cover_bytes(cover_url: Option<&str>) -> Option<Vec<u8>> {
        let trimmed = cover_url?.trim();
        if trimmed.is_empty() {
            return None;
        }
        let path = if let Some(stripped) = trimmed.strip_prefix("file://") {
            stripped
        } else if trimmed.starts_with('/') {
            trimmed
        } else {
            return None;
        };
        std::fs::read(path).ok()
    }
}

impl Drop for MacosMediaControls {
    fn drop(&mut self) {
        self.shutdown();
    }
}

impl SystemMediaControls for MacosMediaControls {
    fn init(&self, on_command: Option<MediaCommandCallback>) -> bool {
        if let Ok(mut guard) = self.event_handler.lock() {
            if on_command.is_some() {
                *guard = on_command;
            }
        }
        self.setup_listeners();
        self.set_commands_enabled(true);
        true
    }

    fn set_metadata(&self, meta: SystemMediaMetadata) {
        let Ok(info) = self.info.lock() else { return };
        unsafe {
            info.setObject_forKey(
                &NSString::from_str(&meta.title),
                ProtocolObject::from_ref(MPMediaItemPropertyTitle),
            );
            info.setObject_forKey(
                &NSString::from_str(&meta.artist),
                ProtocolObject::from_ref(MPMediaItemPropertyArtist),
            );
            info.setObject_forKey(
                &NSString::from_str(&meta.album),
                ProtocolObject::from_ref(MPMediaItemPropertyAlbumTitle),
            );
            if info
                .objectForKey(MPNowPlayingInfoPropertyElapsedPlaybackTime)
                .is_none()
            {
                info.setObject_forKey(
                    &NSNumber::new_f64(0.0),
                    ProtocolObject::from_ref(MPNowPlayingInfoPropertyElapsedPlaybackTime),
                );
            }

            let persistent_id = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_millis() as i64;
            info.setObject_forKey(
                &NSNumber::new_i64(persistent_id),
                ProtocolObject::from_ref(MPMediaItemPropertyPersistentID),
            );

            if let Some(dur_ms) = meta.duration_ms {
                let dur = clamp_non_negative_ms(dur_ms);
                if dur > 0.0 {
                    info.setObject_forKey(
                        &NSNumber::new_f64(dur / 1000.0),
                        ProtocolObject::from_ref(MPMediaItemPropertyPlaybackDuration),
                    );
                } else {
                    info.removeObjectForKey(MPMediaItemPropertyPlaybackDuration);
                }
            } else {
                info.removeObjectForKey(MPMediaItemPropertyPlaybackDuration);
            }

            if let Some(data) = meta
                .cover_data
                .or_else(|| Self::load_local_cover_bytes(meta.cover_url.as_deref()))
            {
                let ns_data = NSData::from_vec(data);
                let img = NSImage::alloc();
                if let Some(img) = NSImage::initWithData(img, &ns_data) {
                    let img_size = img.size();
                    let handler = RcBlock::new(move |_: NSSize| -> NonNull<NSImage> {
                        NonNull::new(Retained::as_ptr(&img).cast_mut()).expect("NSImage null")
                    });
                    let artwork = MPMediaItemArtwork::alloc();
                    let artwork = MPMediaItemArtwork::initWithBoundsSize_requestHandler(
                        artwork, img_size, &handler,
                    );
                    info.setObject_forKey(
                        &artwork,
                        ProtocolObject::from_ref(MPMediaItemPropertyArtwork),
                    );
                }
            } else {
                info.removeObjectForKey(MPMediaItemPropertyArtwork);
            }

            self.np_info_ctr.setNowPlayingInfo(Some(&*info));
        }
    }

    fn set_playback_state(&self, is_playing: bool, playback_rate: Option<f64>) {
        let state = if is_playing {
            MPNowPlayingPlaybackState::Playing
        } else {
            MPNowPlayingPlaybackState::Paused
        };
        let rate = resolve_playback_rate(is_playing, playback_rate);

        unsafe {
            self.np_info_ctr.setPlaybackState(state);
        }

        if let Ok(info) = self.info.lock() {
            unsafe {
                info.setObject_forKey(
                    &NSNumber::new_f64(rate),
                    ProtocolObject::from_ref(MPNowPlayingInfoPropertyPlaybackRate),
                );
                info.setObject_forKey(
                    &NSNumber::new_f64(1.0),
                    ProtocolObject::from_ref(MPNowPlayingInfoPropertyDefaultPlaybackRate),
                );
                self.np_info_ctr.setNowPlayingInfo(Some(&*info));
            }
        }
    }

    fn set_timeline(&self, position_ms: f64, duration_ms: f64) {
        let pos = clamp_non_negative_ms(position_ms);
        let dur = clamp_non_negative_ms(duration_ms);

        if let Ok(info) = self.info.lock() {
            unsafe {
                info.setObject_forKey(
                    &NSNumber::new_f64(pos / 1000.0),
                    ProtocolObject::from_ref(MPNowPlayingInfoPropertyElapsedPlaybackTime),
                );
                if dur > 0.0 {
                    info.setObject_forKey(
                        &NSNumber::new_f64(dur / 1000.0),
                        ProtocolObject::from_ref(MPMediaItemPropertyPlaybackDuration),
                    );
                }
                self.np_info_ctr.setNowPlayingInfo(Some(&*info));
            }
        }
    }

    fn clear(&self) {
        if let Ok(info) = self.info.lock() {
            unsafe {
                info.removeAllObjects();
            }
        }
        unsafe {
            self.np_info_ctr.setNowPlayingInfo(None);
            self.np_info_ctr
                .setPlaybackState(MPNowPlayingPlaybackState::Stopped);
        }
    }

    fn shutdown(&self) {
        self.set_commands_enabled(false);
        self.clear_targets();
        if let Ok(mut guard) = self.event_handler.lock() {
            *guard = None;
        }
        self.clear();
    }
}
