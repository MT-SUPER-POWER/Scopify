use std::{
    sync::{
        mpsc::{self, Receiver, Sender},
        Arc, OnceLock,
    },
    thread,
};

use discord_rich_presence::{
    activity::{Activity, ActivityType, Assets, Timestamps},
    DiscordIpc, DiscordIpcClient,
};
use napi_derive::napi;
use parking_lot::RwLock;
use tokio::sync::oneshot;

const MAX_DISCORD_TEXT_CHARS: usize = 128;

#[napi(object, use_nullable = true)]
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DiscordNativeStatus {
    pub connected: bool,
    pub application_id: Option<String>,
    pub error: Option<String>,
}

impl Default for DiscordNativeStatus {
    fn default() -> Self {
        Self {
            connected: false,
            application_id: None,
            error: None,
        }
    }
}

#[napi(object)]
#[derive(Debug, Clone, PartialEq)]
pub struct DiscordNativeActivity {
    pub application_id: String,
    pub details: String,
    pub state: String,
    pub large_image_key: Option<String>,
    pub large_image_text: Option<String>,
    pub small_image_key: Option<String>,
    pub small_image_text: Option<String>,
    pub start_timestamp_ms: Option<f64>,
    pub end_timestamp_ms: Option<f64>,
}

/// Owned, sanitized representation of a Discord Listening activity payload.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct PreparedActivity {
    pub application_id: String,
    pub details: Option<String>,
    pub state: Option<String>,
    pub large_image_key: Option<String>,
    pub large_image_text: Option<String>,
    pub small_image_key: Option<String>,
    pub small_image_text: Option<String>,
    pub start_timestamp_ms: Option<i64>,
    pub end_timestamp_ms: Option<i64>,
}

fn sanitize_text(value: &str) -> Option<String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return None;
    }
    let truncated: String = trimmed.chars().take(MAX_DISCORD_TEXT_CHARS).collect();
    Some(truncated)
}

fn sanitize_optional_text(value: Option<&str>) -> Option<String> {
    value.and_then(sanitize_text)
}

fn sanitize_timestamp_ms(value: Option<f64>) -> Option<i64> {
    let ms = value?;
    if !ms.is_finite() || ms < 0.0 {
        return None;
    }
    Some(ms.round() as i64)
}

pub(crate) fn normalize_application_id(value: &str) -> Option<String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    }
}

pub(crate) fn prepare_activity(payload: &DiscordNativeActivity) -> Result<PreparedActivity, String> {
    let application_id = normalize_application_id(&payload.application_id)
        .ok_or_else(|| "A valid Discord Application ID is required.".to_string())?;

    let details = sanitize_text(&payload.details);
    let state = sanitize_text(&payload.state);
    if details.is_none() && state.is_none() {
        return Err("Discord activity requires details or state.".to_string());
    }

    let start_timestamp_ms = sanitize_timestamp_ms(payload.start_timestamp_ms);
    let end_timestamp_ms = sanitize_timestamp_ms(payload.end_timestamp_ms).filter(|end| {
        start_timestamp_ms.map_or(true, |start| *end >= start)
    });

    Ok(PreparedActivity {
        application_id,
        details,
        state,
        large_image_key: sanitize_optional_text(payload.large_image_key.as_deref()),
        large_image_text: sanitize_optional_text(payload.large_image_text.as_deref()),
        small_image_key: sanitize_optional_text(payload.small_image_key.as_deref()),
        small_image_text: sanitize_optional_text(payload.small_image_text.as_deref()),
        start_timestamp_ms,
        end_timestamp_ms,
    })
}

fn build_discord_activity<'a>(prepared: &'a PreparedActivity) -> Activity<'a> {
    let mut activity = Activity::new().activity_type(ActivityType::Listening);

    if let Some(details) = prepared.details.as_deref() {
        activity = activity.details(details);
    }
    if let Some(state) = prepared.state.as_deref() {
        activity = activity.state(state);
    }

    let has_assets = prepared.large_image_key.is_some()
        || prepared.large_image_text.is_some()
        || prepared.small_image_key.is_some()
        || prepared.small_image_text.is_some();
    if has_assets {
        let mut assets = Assets::new();
        if let Some(key) = prepared.large_image_key.as_deref() {
            assets = assets.large_image(key);
        }
        if let Some(text) = prepared.large_image_text.as_deref() {
            assets = assets.large_text(text);
        }
        if let Some(key) = prepared.small_image_key.as_deref() {
            assets = assets.small_image(key);
        }
        if let Some(text) = prepared.small_image_text.as_deref() {
            assets = assets.small_text(text);
        }
        activity = activity.assets(assets);
    }

    if prepared.start_timestamp_ms.is_some() || prepared.end_timestamp_ms.is_some() {
        let mut timestamps = Timestamps::new();
        if let Some(start) = prepared.start_timestamp_ms {
            timestamps = timestamps.start(start);
        }
        if let Some(end) = prepared.end_timestamp_ms {
            timestamps = timestamps.end(end);
        }
        activity = activity.timestamps(timestamps);
    }

    activity
}

pub(crate) trait DiscordTransport {
    fn connect(&mut self) -> Result<(), String>;
    fn set_activity(&mut self, activity: &PreparedActivity) -> Result<(), String>;
    fn clear_activity(&mut self) -> Result<(), String>;
    fn close(&mut self) -> Result<(), String>;
}

pub(crate) trait DiscordTransportFactory {
    type Transport: DiscordTransport;
    fn create(&mut self, application_id: &str) -> Self::Transport;
}

struct RealDiscordTransport {
    client: DiscordIpcClient,
}

impl DiscordTransport for RealDiscordTransport {
    fn connect(&mut self) -> Result<(), String> {
        self.client.connect().map_err(|e| e.to_string())
    }

    fn set_activity(&mut self, prepared: &PreparedActivity) -> Result<(), String> {
        let activity = build_discord_activity(prepared);
        self.client
            .set_activity(activity)
            .map_err(|e| e.to_string())
    }

    fn clear_activity(&mut self) -> Result<(), String> {
        self.client.clear_activity().map_err(|e| e.to_string())
    }

    fn close(&mut self) -> Result<(), String> {
        self.client.close().map_err(|e| e.to_string())
    }
}

struct RealDiscordTransportFactory;

impl DiscordTransportFactory for RealDiscordTransportFactory {
    type Transport = RealDiscordTransport;

    fn create(&mut self, application_id: &str) -> Self::Transport {
        RealDiscordTransport {
            client: DiscordIpcClient::new(application_id),
        }
    }
}

pub(crate) struct DiscordSession<F: DiscordTransportFactory> {
    factory: F,
    client: Option<F::Transport>,
    status: DiscordNativeStatus,
}

impl<F: DiscordTransportFactory> DiscordSession<F> {
    pub(crate) fn new(factory: F) -> Self {
        Self {
            factory,
            client: None,
            status: DiscordNativeStatus::default(),
        }
    }

    pub(crate) fn status(&self) -> DiscordNativeStatus {
        self.status.clone()
    }

    fn close_current_client(&mut self, clear_first: bool) {
        if let Some(mut client) = self.client.take() {
            if clear_first {
                let _ = client.clear_activity();
            }
            let _ = client.close();
        }
    }

    pub(crate) fn connect(&mut self, raw_application_id: &str) -> DiscordNativeStatus {
        let Some(application_id) = normalize_application_id(raw_application_id) else {
            self.close_current_client(true);
            self.status = DiscordNativeStatus {
                connected: false,
                application_id: None,
                error: Some("A valid Discord Application ID is required.".to_string()),
            };
            return self.status();
        };

        if self.client.is_some()
            && self.status.connected
            && self.status.application_id.as_deref() == Some(application_id.as_str())
        {
            self.status.error = None;
            return self.status();
        }

        // Switching application IDs or reconnecting from a broken state.
        self.close_current_client(true);

        let mut client = self.factory.create(&application_id);
        match client.connect() {
            Ok(()) => {
                self.client = Some(client);
                self.status = DiscordNativeStatus {
                    connected: true,
                    application_id: Some(application_id),
                    error: None,
                };
            }
            Err(error) => {
                self.status = DiscordNativeStatus {
                    connected: false,
                    application_id: Some(application_id),
                    error: Some(error),
                };
            }
        }
        self.status()
    }

    pub(crate) fn set_activity(&mut self, payload: &DiscordNativeActivity) -> DiscordNativeStatus {
        let prepared = match prepare_activity(payload) {
            Ok(p) => p,
            Err(error) => {
                if normalize_application_id(&payload.application_id).is_none() {
                    self.close_current_client(true);
                    self.status = DiscordNativeStatus {
                        connected: false,
                        application_id: None,
                        error: Some(error),
                    };
                } else {
                    self.status.error = Some(error);
                }
                return self.status();
            }
        };

        let status = self.connect(&prepared.application_id);
        if !status.connected {
            return status;
        }

        let first_attempt = self
            .client
            .as_mut()
            .ok_or_else(|| "Discord IPC client is not connected.".to_string())
            .and_then(|client| client.set_activity(&prepared));

        match first_attempt {
            Ok(()) => {
                self.status.connected = true;
                self.status.error = None;
                return self.status();
            }
            Err(_) => {
                // Broken pipe or restarted Discord desktop client: retry once with a fresh connection.
                self.close_current_client(false);
                self.status.connected = false;
                let reconnect_status = self.connect(&prepared.application_id);
                if !reconnect_status.connected {
                    return reconnect_status;
                }
            }
        }

        let retry_attempt = self
            .client
            .as_mut()
            .ok_or_else(|| "Discord IPC client is not connected.".to_string())
            .and_then(|client| client.set_activity(&prepared));

        match retry_attempt {
            Ok(()) => {
                self.status.connected = true;
                self.status.error = None;
            }
            Err(error) => {
                self.close_current_client(false);
                self.status.connected = false;
                self.status.error = Some(error);
            }
        }

        self.status()
    }

    pub(crate) fn clear_activity(&mut self) -> DiscordNativeStatus {
        let Some(client) = self.client.as_mut() else {
            self.status.connected = false;
            return self.status();
        };

        match client.clear_activity() {
            Ok(()) => {
                self.status.connected = true;
                self.status.error = None;
            }
            Err(error) => {
                self.close_current_client(false);
                self.status.connected = false;
                self.status.error = Some(error);
            }
        }
        self.status()
    }

    pub(crate) fn disconnect(&mut self) -> DiscordNativeStatus {
        self.close_current_client(true);
        self.status = DiscordNativeStatus::default();
        self.status()
    }
}

enum DiscordCommand {
    Connect {
        application_id: String,
        reply: oneshot::Sender<DiscordNativeStatus>,
    },
    SetActivity {
        payload: DiscordNativeActivity,
        reply: oneshot::Sender<DiscordNativeStatus>,
    },
    ClearActivity {
        reply: oneshot::Sender<DiscordNativeStatus>,
    },
    Disconnect {
        reply: oneshot::Sender<DiscordNativeStatus>,
    },
}

struct DiscordWorker {
    sender: Sender<DiscordCommand>,
    status: Arc<RwLock<DiscordNativeStatus>>,
}

static WORKER: OnceLock<DiscordWorker> = OnceLock::new();

fn worker_loop(rx: Receiver<DiscordCommand>, shared_status: Arc<RwLock<DiscordNativeStatus>>) {
    let mut session = DiscordSession::new(RealDiscordTransportFactory);

    while let Ok(command) = rx.recv() {
        let (next_status, reply) = match command {
            DiscordCommand::Connect {
                application_id,
                reply,
            } => (session.connect(&application_id), reply),
            DiscordCommand::SetActivity { payload, reply } => {
                (session.set_activity(&payload), reply)
            }
            DiscordCommand::ClearActivity { reply } => (session.clear_activity(), reply),
            DiscordCommand::Disconnect { reply } => (session.disconnect(), reply),
        };

        *shared_status.write() = next_status.clone();
        let _ = reply.send(next_status);
    }

    let _ = session.disconnect();
}

fn get_worker() -> &'static DiscordWorker {
    WORKER.get_or_init(|| {
        let (tx, rx) = mpsc::channel();
        let status = Arc::new(RwLock::new(DiscordNativeStatus::default()));
        let thread_status = Arc::clone(&status);

        let _ = thread::Builder::new()
            .name("scopify-discord-rpc".to_string())
            .spawn(move || worker_loop(rx, thread_status));

        DiscordWorker { sender: tx, status }
    })
}

async fn send_command<F>(build: F) -> DiscordNativeStatus
where
    F: FnOnce(oneshot::Sender<DiscordNativeStatus>) -> DiscordCommand,
{
    let worker = get_worker();
    let (reply_tx, reply_rx) = oneshot::channel();
    if worker.sender.send(build(reply_tx)).is_err() {
        return DiscordNativeStatus {
            connected: false,
            application_id: worker.status.read().application_id.clone(),
            error: Some("Discord RPC worker thread is unavailable.".to_string()),
        };
    }

    match reply_rx.await {
        Ok(status) => status,
        Err(_) => DiscordNativeStatus {
            connected: false,
            application_id: worker.status.read().application_id.clone(),
            error: Some("Discord RPC worker stopped before responding.".to_string()),
        },
    }
}

pub async fn connect(application_id: String) -> DiscordNativeStatus {
    send_command(|reply| DiscordCommand::Connect {
        application_id,
        reply,
    })
    .await
}

pub async fn set_activity(payload: DiscordNativeActivity) -> DiscordNativeStatus {
    send_command(|reply| DiscordCommand::SetActivity { payload, reply }).await
}

pub async fn clear_activity() -> DiscordNativeStatus {
    send_command(|reply| DiscordCommand::ClearActivity { reply }).await
}

pub async fn disconnect() -> DiscordNativeStatus {
    send_command(|reply| DiscordCommand::Disconnect { reply }).await
}

pub fn get_status() -> DiscordNativeStatus {
    match WORKER.get() {
        Some(worker) => worker.status.read().clone(),
        None => DiscordNativeStatus::default(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::VecDeque;

    #[derive(Debug, Clone, PartialEq, Eq)]
    enum MockOp {
        Created(String),
        Connect(String),
        SetActivity(String, PreparedActivity),
        ClearActivity(String),
        Close(String),
    }

    #[derive(Default)]
    struct MockScript {
        connect_results: VecDeque<Result<(), String>>,
        set_results: VecDeque<Result<(), String>>,
        clear_results: VecDeque<Result<(), String>>,
        ops: Vec<MockOp>,
    }

    struct MockTransport {
        app_id: String,
        script: Arc<parking_lot::Mutex<MockScript>>,
    }

    impl DiscordTransport for MockTransport {
        fn connect(&mut self) -> Result<(), String> {
            let mut s = self.script.lock();
            s.ops.push(MockOp::Connect(self.app_id.clone()));
            s.connect_results.pop_front().unwrap_or(Ok(()))
        }

        fn set_activity(&mut self, activity: &PreparedActivity) -> Result<(), String> {
            let mut s = self.script.lock();
            s.ops
                .push(MockOp::SetActivity(self.app_id.clone(), activity.clone()));
            s.set_results.pop_front().unwrap_or(Ok(()))
        }

        fn clear_activity(&mut self) -> Result<(), String> {
            let mut s = self.script.lock();
            s.ops.push(MockOp::ClearActivity(self.app_id.clone()));
            s.clear_results.pop_front().unwrap_or(Ok(()))
        }

        fn close(&mut self) -> Result<(), String> {
            let mut s = self.script.lock();
            s.ops.push(MockOp::Close(self.app_id.clone()));
            Ok(())
        }
    }

    struct MockFactory {
        script: Arc<parking_lot::Mutex<MockScript>>,
    }

    impl DiscordTransportFactory for MockFactory {
        type Transport = MockTransport;

        fn create(&mut self, application_id: &str) -> Self::Transport {
            let mut s = self.script.lock();
            s.ops.push(MockOp::Created(application_id.to_string()));
            MockTransport {
                app_id: application_id.to_string(),
                script: Arc::clone(&self.script),
            }
        }
    }

    fn sample_activity(app_id: &str) -> DiscordNativeActivity {
        DiscordNativeActivity {
            application_id: app_id.to_string(),
            details: "Nightcall".to_string(),
            state: "Kavinsky".to_string(),
            large_image_key: Some("https://cdn.example.com/cover.jpg".to_string()),
            large_image_text: Some("OutRun".to_string()),
            small_image_key: None,
            small_image_text: Some("Playing".to_string()),
            start_timestamp_ms: Some(1_700_000_000_000.0),
            end_timestamp_ms: Some(1_700_000_258_000.0),
        }
    }

    #[test]
    fn prepare_activity_sanitizes_and_truncates_utf8_safely() {
        let long_title = "音".repeat(150);
        let payload = DiscordNativeActivity {
            application_id: "  123456789012345678  ".to_string(),
            details: long_title,
            state: "  Artist Name  ".to_string(),
            large_image_key: Some("   ".to_string()),
            large_image_text: Some("Album".to_string()),
            small_image_key: None,
            small_image_text: Some("Playing".to_string()),
            start_timestamp_ms: Some(1_700_000_000_000.4),
            end_timestamp_ms: Some(1_700_000_100_000.6),
        };

        let prepared = prepare_activity(&payload).expect("should prepare");
        assert_eq!(prepared.application_id, "123456789012345678");
        assert_eq!(prepared.details.as_ref().unwrap().chars().count(), 128);
        assert_eq!(prepared.state.as_deref(), Some("Artist Name"));
        assert_eq!(prepared.large_image_key, None);
        assert_eq!(prepared.large_image_text.as_deref(), Some("Album"));
        assert_eq!(prepared.small_image_text.as_deref(), Some("Playing"));
        assert_eq!(prepared.start_timestamp_ms, Some(1_700_000_000_000));
        assert_eq!(prepared.end_timestamp_ms, Some(1_700_000_100_001));

        // Verify activity builder runs cleanly against prepared payload.
        let _activity = build_discord_activity(&prepared);
    }

    #[test]
    fn prepare_activity_rejects_empty_app_id_and_filters_invalid_timestamps() {
        let mut payload = sample_activity("   ");
        assert!(prepare_activity(&payload).is_err());

        payload.application_id = "123456789012345678".to_string();
        payload.start_timestamp_ms = Some(2_000.0);
        payload.end_timestamp_ms = Some(1_000.0); // end < start should be dropped
        let prepared = prepare_activity(&payload).expect("valid payload");
        assert_eq!(prepared.start_timestamp_ms, Some(2_000));
        assert_eq!(prepared.end_timestamp_ms, None);

        payload.start_timestamp_ms = Some(f64::NAN);
        payload.end_timestamp_ms = Some(-5.0);
        let prepared = prepare_activity(&payload).expect("valid payload");
        assert_eq!(prepared.start_timestamp_ms, None);
        assert_eq!(prepared.end_timestamp_ms, None);
    }

    #[test]
    fn session_connect_reuses_same_app_id_and_reconnects_on_change() {
        let script = Arc::new(parking_lot::Mutex::new(MockScript::default()));
        let mut session = DiscordSession::new(MockFactory {
            script: Arc::clone(&script),
        });

        let s1 = session.connect("111111111111111111");
        assert!(s1.connected);
        assert_eq!(s1.application_id.as_deref(), Some("111111111111111111"));
        assert_eq!(s1.error, None);

        // Same appId should reuse existing connection.
        let s2 = session.connect("111111111111111111");
        assert!(s2.connected);
        assert_eq!(script.lock().ops.len(), 2); // Created + Connect only

        // Switching appId clears + closes old client, then connects new one.
        let s3 = session.connect("222222222222222222");
        assert!(s3.connected);
        assert_eq!(s3.application_id.as_deref(), Some("222222222222222222"));

        let ops = script.lock().ops.clone();
        assert_eq!(
            ops,
            vec![
                MockOp::Created("111111111111111111".to_string()),
                MockOp::Connect("111111111111111111".to_string()),
                MockOp::ClearActivity("111111111111111111".to_string()),
                MockOp::Close("111111111111111111".to_string()),
                MockOp::Created("222222222222222222".to_string()),
                MockOp::Connect("222222222222222222".to_string()),
            ]
        );
    }

    #[test]
    fn session_retries_once_when_set_activity_hits_broken_pipe() {
        let script = Arc::new(parking_lot::Mutex::new(MockScript {
            connect_results: VecDeque::from([Ok(()), Ok(())]),
            set_results: VecDeque::from([Err("broken pipe".to_string()), Ok(())]),
            clear_results: VecDeque::new(),
            ops: Vec::new(),
        }));
        let mut session = DiscordSession::new(MockFactory {
            script: Arc::clone(&script),
        });

        let status = session.set_activity(&sample_activity("111111111111111111"));
        assert!(status.connected);
        assert_eq!(status.error, None);

        let ops = script.lock().ops.clone();
        assert_eq!(ops.len(), 7);
        assert!(matches!(ops[0], MockOp::Created(_)));
        assert!(matches!(ops[1], MockOp::Connect(_)));
        assert!(matches!(ops[2], MockOp::SetActivity(_, _)));
        assert!(matches!(ops[3], MockOp::Close(_)));
        assert!(matches!(ops[4], MockOp::Created(_)));
        assert!(matches!(ops[5], MockOp::Connect(_)));
        assert!(matches!(ops[6], MockOp::SetActivity(_, _)));
    }

    #[test]
    fn session_clear_and_disconnect_update_status_cleanly() {
        let script = Arc::new(parking_lot::Mutex::new(MockScript::default()));
        let mut session = DiscordSession::new(MockFactory {
            script: Arc::clone(&script),
        });

        // Clearing when disconnected is a safe no-op.
        let idle = session.clear_activity();
        assert!(!idle.connected);
        assert_eq!(idle.application_id, None);
        assert_eq!(idle.error, None);

        let connected = session.connect("111111111111111111");
        assert!(connected.connected);

        let cleared = session.clear_activity();
        assert!(cleared.connected);
        assert_eq!(cleared.error, None);

        let disconnected = session.disconnect();
        assert!(!disconnected.connected);
        assert_eq!(disconnected.application_id, None);
        assert_eq!(disconnected.error, None);
    }

    #[test]
    fn session_surfaces_connect_errors_and_empty_app_id() {
        let script = Arc::new(parking_lot::Mutex::new(MockScript {
            connect_results: VecDeque::from([Err("Discord IPC pipe not found".to_string())]),
            ..Default::default()
        }));
        let mut session = DiscordSession::new(MockFactory {
            script: Arc::clone(&script),
        });

        let failed = session.connect("111111111111111111");
        assert!(!failed.connected);
        assert_eq!(failed.application_id.as_deref(), Some("111111111111111111"));
        assert_eq!(failed.error.as_deref(), Some("Discord IPC pipe not found"));

        let empty = session.connect("   ");
        assert!(!empty.connected);
        assert_eq!(empty.application_id, None);
        assert!(empty.error.is_some());
    }
}
