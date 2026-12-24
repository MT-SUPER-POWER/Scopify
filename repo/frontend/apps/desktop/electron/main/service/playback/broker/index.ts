import type {
  PlaybackBrokerRejectionReason,
  PlaybackBrokerRejection,
  PlaybackBrokerDiagnostics,
  PlaybackBroker,
  PlaybackBrokerStateListener,
  PlaybackBrokerOptions,
  PortConnection,
  PendingCommand,
  AuthorityDisconnectReason,
  ReplicaDisconnectReason,
} from "@/types/service/playback/broker";
export type {
  PlaybackBrokerRejectionReason,
  PlaybackBrokerRejection,
  PlaybackBrokerDiagnostics,
  PlaybackBroker,
  PlaybackBrokerStateListener,
  PlaybackBrokerOptions,
} from "@/types/service/playback/broker";
import type {
  PlaybackBootstrapRequest,
  PlaybackClockAnchorRequest,
  PlaybackBootstrap,
  PlaybackCommandReceipt,
  PlaybackMessage,
} from "@shared/contract";
import {
  isPlaybackCommand,
  isPlaybackCommandReceipt,
  validatePlaybackMessage,
} from "@shared/contract";

import type { PlaybackBrokerPort } from "@/types/service/playback/broker/port";

const MAXIMUM_REMEMBERED_COMMAND_IDS = 2_048;
const DEFAULT_COMMAND_RECEIPT_TIMEOUT_MS = 20_000;
const MAXIMUM_COMMAND_RECEIPT_TIMEOUT_MS = 60_000;
/** 主窗口隐藏并关闭后台渲染后，渲染层 setInterval 可能被 Chromium 节流；由主进程按需补发锚点请求保活。 */
const CLOCK_ANCHOR_KEEPALIVE_INTERVAL_MS = 1_000;
const CLOCK_ANCHOR_KEEPALIVE_STALE_MS = 1_500;

export function createPlaybackBroker<TLyrics = unknown>(
  options: PlaybackBrokerOptions = {},
): PlaybackBroker<TLyrics> {
  const commandReceiptTimeoutMs =
    options.commandReceiptTimeoutMs ?? DEFAULT_COMMAND_RECEIPT_TIMEOUT_MS;
  if (
    !Number.isFinite(commandReceiptTimeoutMs) ||
    commandReceiptTimeoutMs <= 0 ||
    commandReceiptTimeoutMs > MAXIMUM_COMMAND_RECEIPT_TIMEOUT_MS
  ) {
    throw new RangeError(
      `commandReceiptTimeoutMs must be between 1 and ${MAXIMUM_COMMAND_RECEIPT_TIMEOUT_MS}`,
    );
  }

  let authority: PortConnection | null = null;
  let activeAuthorityId: string | null = null;
  let activeSessionId: string | null = null;
  let bootstrap: PlaybackBootstrap<TLyrics> | null = null;
  let bootstrapRequested = false;
  let disposed = false;
  let lastAuthorityMessageAtMs: number | null = null;
  let clockAnchorKeepaliveTimer: ReturnType<typeof setInterval> | null = null;
  let lastSequence: number | null = null;
  let lastRejection: PlaybackBrokerRejection | null = null;

  const replicas = new Map<string, PortConnection>();
  const pendingCommands = new Map<string, PendingCommand>();
  const rememberedCommandIds = new Set<string>();
  const rememberedCommandOrder: string[] = [];
  const rejectionCounts = createRejectionCounts();
  const stateListeners = new Set<PlaybackBrokerStateListener>();

  const counters = {
    acceptedMessages: 0,
    authorityDisconnects: 0,
    authorityReplacements: 0,
    bootstrapReplays: 0,
    commandReceiptsRouted: 0,
    commandsForwarded: 0,
    messageDeliveries: 0,
    replicaDisconnects: 0,
    replicaReplacements: 0,
  };

  function registerAuthority(authorityId: string, port: PlaybackBrokerPort) {
    requireConnectionId(authorityId, "authority");
    requireActiveBroker();

    if (authority) disconnectAuthority(authority, "replaced", true);

    const connection = createConnection(authorityId, port);
    authority = connection;
    try {
      attachConnection(
        connection,
        (message) => handleAuthorityMessage(connection, message),
        () => disconnectAuthority(connection, "disconnected", false),
      );
    } catch (error) {
      authority = null;
      closeConnection(connection, true);
      throw error;
    }
    syncClockAnchorKeepalive();

    return once(() => disconnectAuthority(connection, "disconnected", true));
  }

  function registerReplica(replicaId: string, port: PlaybackBrokerPort) {
    requireConnectionId(replicaId, "replica");
    requireActiveBroker();

    const current = replicas.get(replicaId);
    if (current) disconnectReplica(current, "replaced", true);

    const connection = createConnection(replicaId, port);
    replicas.set(replicaId, connection);
    try {
      attachConnection(
        connection,
        (message) => handleReplicaMessage(connection, message),
        () => disconnectReplica(connection, "disconnected", false),
      );
      replayBootstrap(connection);
    } catch (error) {
      disconnectReplica(connection, "transport-error", true);
      throw error;
    }
    syncClockAnchorKeepalive();

    return once(() => disconnectReplica(connection, "disconnected", true));
  }

  function handleAuthorityMessage(connection: PortConnection, value: unknown) {
    if (authority !== connection) {
      reject(connection, "authority", "inactive-authority", value);
      return;
    }

    const validation = validatePlaybackMessage<TLyrics>(value);
    if (validation.success) {
      handleReliableMessage(connection, validation.message);
      return;
    }

    if (isPlaybackCommandReceipt(value)) {
      handleCommandReceipt(connection, value);
      return;
    }

    reject(connection, "authority", "invalid-authority-payload", value, validation.reason);
  }

  function handleReliableMessage(connection: PortConnection, message: PlaybackMessage<TLyrics>) {
    if (activeAuthorityId !== null && message.authorityId !== activeAuthorityId) {
      reject(connection, "authority", "authority-id-mismatch", message);
      return;
    }
    if (lastSequence !== null && message.sequence <= lastSequence) {
      reject(connection, "authority", "stale-sequence", message);
      return;
    }
    if (!bootstrap && message.type !== "bootstrap") {
      reject(connection, "authority", "bootstrap-required", message);
      requestBootstrap();
      return;
    }
    if (
      activeSessionId !== null &&
      message.sessionId !== activeSessionId &&
      message.type !== "bootstrap"
    ) {
      reject(connection, "authority", "session-bootstrap-required", message);
      return;
    }

    let acceptedMessage: PlaybackMessage<TLyrics>;
    try {
      acceptedMessage = structuredClone(message);
    } catch {
      reject(connection, "authority", "uncloneable-message", message);
      return;
    }

    lastSequence = acceptedMessage.sequence;
    lastAuthorityMessageAtMs = Date.now();
    counters.acceptedMessages += 1;
    if (acceptedMessage.type === "bootstrap") {
      bootstrapRequested = false;
      activeAuthorityId = acceptedMessage.authorityId;
      activeSessionId = acceptedMessage.sessionId;
      bootstrap = acceptedMessage;
    } else if (bootstrap) {
      bootstrap = synthesizeBootstrap(bootstrap, acceptedMessage);
    }

    for (const replica of [...replicas.values()]) {
      if (postToConnection(replica, acceptedMessage)) {
        counters.messageDeliveries += 1;
      } else {
        disconnectReplica(replica, "transport-error", true);
      }
    }
    notifyStateListeners();
  }

  function handleCommandReceipt(connection: PortConnection, receipt: PlaybackCommandReceipt) {
    const pending = takePendingCommand(receipt.commandId);
    if (!pending) {
      reject(connection, "authority", "unknown-command-receipt", receipt);
      return;
    }
    if (replicas.get(pending.replica.id) !== pending.replica) return;

    if (postToConnection(pending.replica, receipt)) {
      counters.commandReceiptsRouted += 1;
    } else {
      disconnectReplica(pending.replica, "transport-error", true);
    }
  }

  function handleReplicaMessage(connection: PortConnection, value: unknown) {
    if (replicas.get(connection.id) !== connection) {
      reject(connection, "replica", "inactive-replica", value);
      return;
    }
    if (!isPlaybackCommand(value)) {
      reject(connection, "replica", "invalid-command", value);
      return;
    }
    if (pendingCommands.has(value.commandId)) {
      reject(connection, "replica", "duplicate-command-id", value);
      postToConnection(connection, {
        commandId: value.commandId,
        reason: "duplicate-command-id",
        status: "rejected",
      } satisfies PlaybackCommandReceipt);
      return;
    }
    if (!rememberCommandId(value.commandId)) {
      reject(connection, "replica", "duplicate-command-id", value);
      postToConnection(connection, {
        commandId: value.commandId,
        reason: "duplicate-command-id",
        status: "rejected",
      } satisfies PlaybackCommandReceipt);
      return;
    }
    if (!authority) {
      postUnavailable(connection, value.commandId, "playback-authority-unavailable");
      return;
    }

    const timeout = setTimeout(() => {
      const pending = takePendingCommand(value.commandId);
      if (!pending || replicas.get(pending.replica.id) !== pending.replica) return;
      postUnavailable(pending.replica, value.commandId, "command-receipt-timeout");
    }, commandReceiptTimeoutMs);
    if (typeof timeout === "object" && timeout && "unref" in timeout) {
      (timeout as { unref(): void }).unref();
    }
    pendingCommands.set(value.commandId, { replica: connection, timeout });
    if (postToConnection(authority, value)) {
      counters.commandsForwarded += 1;
      return;
    }

    disconnectAuthority(authority, "transport-error", true);
  }

  function rememberCommandId(commandId: string) {
    if (rememberedCommandIds.has(commandId)) return false;
    rememberedCommandIds.add(commandId);
    rememberedCommandOrder.push(commandId);
    if (rememberedCommandOrder.length > MAXIMUM_REMEMBERED_COMMAND_IDS) {
      const forgotten = rememberedCommandOrder.shift();
      if (forgotten !== undefined) rememberedCommandIds.delete(forgotten);
    }
    return true;
  }

  function replayBootstrap(connection: PortConnection) {
    if (!bootstrap) {
      requestBootstrap();
      return;
    }
    let replay: PlaybackBootstrap<TLyrics>;
    try {
      replay = structuredClone(bootstrap);
    } catch {
      bootstrap = null;
      requestBootstrap();
      return;
    }
    if (!postToConnection(connection, replay)) {
      throw new Error("Failed to replay playback bootstrap to the replica.");
    }
    counters.bootstrapReplays += 1;
  }

  function disconnectAuthority(
    connection: PortConnection,
    reason: AuthorityDisconnectReason,
    closePort: boolean,
  ) {
    if (authority !== connection) {
      closeConnection(connection, closePort);
      return;
    }

    authority = null;
    activeAuthorityId = null;
    activeSessionId = null;
    bootstrap = null;
    bootstrapRequested = false;
    lastAuthorityMessageAtMs = null;
    lastSequence = null;
    closeConnection(connection, closePort);
    syncClockAnchorKeepalive();

    if (reason === "replaced") counters.authorityReplacements += 1;
    else counters.authorityDisconnects += 1;

    failPendingCommands(
      reason === "replaced"
        ? "playback-authority-replaced"
        : reason === "disposed"
          ? "playback-broker-disposed"
          : "playback-authority-disconnected",
    );
    notifyStateListeners();
  }

  function disconnectReplica(
    connection: PortConnection,
    reason: ReplicaDisconnectReason,
    closePort: boolean,
  ) {
    if (replicas.get(connection.id) !== connection) {
      closeConnection(connection, closePort);
      return;
    }

    replicas.delete(connection.id);
    closeConnection(connection, closePort);
    clearPendingCommandsForReplica(connection);
    syncClockAnchorKeepalive();
    if (reason === "replaced") counters.replicaReplacements += 1;
    else counters.replicaDisconnects += 1;
  }

  function failPendingCommands(reason: string) {
    for (const commandId of [...pendingCommands.keys()]) {
      const pending = takePendingCommand(commandId);
      if (!pending) continue;
      if (replicas.get(pending.replica.id) === pending.replica) {
        postUnavailable(pending.replica, commandId, reason);
      }
    }
  }

  function clearPendingCommandsForReplica(connection: PortConnection) {
    for (const [commandId, pending] of [...pendingCommands]) {
      if (pending.replica === connection) takePendingCommand(commandId);
    }
  }

  function takePendingCommand(commandId: string): PendingCommand | null {
    const pending = pendingCommands.get(commandId);
    if (!pending) return null;
    pendingCommands.delete(commandId);
    clearTimeout(pending.timeout);
    return pending;
  }

  function requestBootstrap() {
    if (!authority || bootstrapRequested) return;
    const request = { type: "request-bootstrap" } satisfies PlaybackBootstrapRequest;
    if (postToConnection(authority, request)) {
      bootstrapRequested = true;
      return;
    }
    disconnectAuthority(authority, "transport-error", true);
  }

  function requestClockAnchor() {
    if (!authority || !bootstrap) return;
    const request = { type: "request-clock-anchor" } satisfies PlaybackClockAnchorRequest;
    if (postToConnection(authority, request)) return;
    disconnectAuthority(authority, "transport-error", true);
  }

  function syncClockAnchorKeepalive() {
    const shouldRun = !disposed && authority !== null && replicas.size > 0;
    if (!shouldRun) {
      if (clockAnchorKeepaliveTimer !== null) {
        clearInterval(clockAnchorKeepaliveTimer);
        clockAnchorKeepaliveTimer = null;
      }
      return;
    }
    if (clockAnchorKeepaliveTimer !== null) return;
    const timer = setInterval(() => {
      if (!authority || !bootstrap || replicas.size === 0) return;
      if (
        lastAuthorityMessageAtMs !== null &&
        Date.now() - lastAuthorityMessageAtMs < CLOCK_ANCHOR_KEEPALIVE_STALE_MS
      ) {
        return;
      }
      requestClockAnchor();
    }, CLOCK_ANCHOR_KEEPALIVE_INTERVAL_MS);
    if (typeof timer === "object" && timer && "unref" in timer) {
      (timer as { unref(): void }).unref();
    }
    clockAnchorKeepaliveTimer = timer;
  }

  function postUnavailable(connection: PortConnection, commandId: string, reason: string) {
    if (
      !postToConnection(connection, {
        commandId,
        reason,
        status: "unavailable",
      } satisfies PlaybackCommandReceipt)
    ) {
      disconnectReplica(connection, "transport-error", true);
    }
  }

  function postToConnection(connection: PortConnection, value: unknown) {
    if (connection.closed) return false;
    try {
      connection.port.postMessage(value);
      return true;
    } catch {
      return false;
    }
  }

  function reject(
    connection: PortConnection,
    source: "authority" | "replica",
    reason: PlaybackBrokerRejectionReason,
    value: unknown,
    validationReason?: string,
  ) {
    const details = describePayload(value);
    lastRejection = {
      connectionId: connection.id,
      reason,
      source,
      validationReason,
      ...details,
    };
    rejectionCounts[reason] += 1;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    syncClockAnchorKeepalive();
    if (authority) disconnectAuthority(authority, "disposed", true);
    else failPendingCommands("playback-broker-disposed");
    for (const replica of [...replicas.values()]) {
      disconnectReplica(replica, "disposed", true);
    }
    stateListeners.clear();
  }

  function getBootstrap(): PlaybackBootstrap<TLyrics> | null {
    if (!bootstrap) return null;
    return structuredClone(bootstrap);
  }

  function subscribe(listener: PlaybackBrokerStateListener) {
    stateListeners.add(listener);
    return once(() => stateListeners.delete(listener));
  }

  function notifyStateListeners() {
    for (const listener of [...stateListeners]) {
      try {
        listener();
      } catch {
        // A Main-process observer must not break the reliable Renderer
        // transport. Observers can read the current state again on their next
        // notification.
      }
    }
  }

  function getDiagnostics(): PlaybackBrokerDiagnostics {
    return {
      ...counters,
      activeAuthorityId,
      activeSessionId,
      authorityConnectionId: authority?.id ?? null,
      bootstrapSequence: bootstrap?.sequence ?? null,
      disposed,
      lastRejection: lastRejection ? { ...lastRejection } : null,
      lastSequence,
      pendingCommandCount: pendingCommands.size,
      rejectionCounts: { ...rejectionCounts },
      replicaCount: replicas.size,
      replicaIds: [...replicas.keys()].sort(),
    };
  }

  function requireActiveBroker() {
    if (disposed) throw new Error("The playback broker is disposed.");
  }

  return { dispose, getBootstrap, getDiagnostics, registerAuthority, registerReplica, subscribe };
}

function synthesizeBootstrap<TLyrics>(
  current: PlaybackBootstrap<TLyrics>,
  message: Exclude<PlaybackMessage<TLyrics>, PlaybackBootstrap<TLyrics>>,
): PlaybackBootstrap<TLyrics> {
  return structuredClone({
    ...current,
    anchor: "anchor" in message ? message.anchor : current.anchor,
    authorityId: message.authorityId,
    sequence: message.sequence,
    sessionId: message.sessionId,
    state: message.type === "state-changed" ? message.state : current.state,
  });
}

function createConnection(id: string, port: PlaybackBrokerPort): PortConnection {
  return {
    closed: false,
    id,
    port,
    unsubscribeClose: () => undefined,
    unsubscribeMessage: () => undefined,
  };
}

function attachConnection(
  connection: PortConnection,
  onMessage: (message: unknown) => void,
  onClose: () => void,
) {
  connection.unsubscribeClose = connection.port.onClose(onClose);
  connection.unsubscribeMessage = connection.port.onMessage(onMessage);
}

function closeConnection(connection: PortConnection, closePort: boolean) {
  if (connection.closed) return;
  connection.closed = true;
  connection.unsubscribeMessage();
  connection.unsubscribeClose();
  if (!closePort) return;
  try {
    connection.port.close();
  } catch {
    // Closing is best-effort; all broker-owned listeners and state are already detached.
  }
}

function requireConnectionId(id: string, role: "authority" | "replica") {
  if (id.length === 0) throw new TypeError(`Playback ${role} ID must not be empty.`);
}

function describePayload(
  value: unknown,
): Pick<PlaybackBrokerRejection, "messageType" | "sequence"> {
  if (typeof value !== "object" || value === null) return {};
  const record = value as Record<string, unknown>;
  return {
    ...(typeof record.type === "string" ? { messageType: record.type } : {}),
    ...(typeof record.sequence === "number" ? { sequence: record.sequence } : {}),
  };
}

function createRejectionCounts(): Record<PlaybackBrokerRejectionReason, number> {
  return {
    "authority-id-mismatch": 0,
    "bootstrap-required": 0,
    "duplicate-command-id": 0,
    "inactive-authority": 0,
    "inactive-replica": 0,
    "invalid-authority-payload": 0,
    "invalid-command": 0,
    "session-bootstrap-required": 0,
    "stale-sequence": 0,
    "uncloneable-message": 0,
    "unknown-command-receipt": 0,
  };
}

function once(action: () => void) {
  let called = false;
  return () => {
    if (called) return;
    called = true;
    action();
  };
}

export { adaptElectronPlaybackPort } from "./electronPort";
export type { PlaybackBrokerPort } from "@/types/service/playback/broker/port";
