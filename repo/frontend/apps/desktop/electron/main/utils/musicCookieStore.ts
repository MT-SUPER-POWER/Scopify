import { mkdirSync, readFileSync, writeFileSync, unlinkSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { app, safeStorage, session } from "electron";
import type { StoredMusicSessionCookie } from "@/types/musicSession";
import { parseMusicSessionCookieBundle } from "./musicSessionCookie";

const MUSIC_SESSION_COOKIE_STORE_FILE = "scopify-music-session.json";
const MUSIC_SESSION_COOKIE_STORE_VERSION = 1;

const musicSessionCookieStorePath = join(app.getPath("userData"), MUSIC_SESSION_COOKIE_STORE_FILE);

// Serialise restores, sign-ins and sign-outs so a pending encryption cannot undo a later logout.
let sessionUpdates = Promise.resolve();

function queueSessionUpdate<T>(action: () => Promise<T>) {
  const result = sessionUpdates.then(action);
  sessionUpdates = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

export function readMusicSessionCookie() {
  return queueSessionUpdate(readStoredCookie);
}

export function setMusicSessionCookies(cookieValue: string, backendOrigin: string) {
  return queueSessionUpdate(async () => {
    const value = cookieValue.trim();
    if (!value) {
      await clearInstalledMusicSessionCookies(backendOrigin);
      return true;
    }
    if (!(await installMusicSessionCookies(value, backendOrigin))) return false;
    // Chromium already owns the new session. Never restore an older account if the backup fails.
    if (!(await writeStore(value))) clearMusicSessionCookie();
    return true;
  });
}

function clearMusicSessionCookie() {
  try {
    if (existsSync(musicSessionCookieStorePath)) unlinkSync(musicSessionCookieStorePath);
  } catch {
    // Best-effort persistence behavior for desktop-only recovery.
  }
}

/**
 * Import an aggregated NetEase Cookie/Set-Cookie string into Chromium's persistent CookieJar.
 * The backend origin deliberately replaces the upstream domain: requests target Scopify Backend,
 * which already maps its incoming cookies to the upstream NetEase request.
 */
async function installMusicSessionCookies(cookieValue: string, backendOrigin: string) {
  const origin = parseBackendOrigin(backendOrigin);
  const cookies = parseMusicSessionCookieBundle(cookieValue);
  if (!cookies.some((cookie) => cookie.name === "MUSIC_U" && cookie.value)) return false;

  for (const cookie of cookies) {
    const cookieUrl = new URL(cookie.path, `${origin}/`).toString();
    if (!cookie.value || cookie.maxAge === 0) {
      await session.defaultSession.cookies.remove(cookieUrl, cookie.name);
      continue;
    }

    const expirationDate = resolveExpirationDate(cookie.maxAge, cookie.expiresAt);
    await session.defaultSession.cookies.set({
      url: cookieUrl,
      name: cookie.name,
      value: cookie.value,
      path: cookie.path,
      httpOnly: cookie.httpOnly,
      secure: cookie.secure ?? origin.startsWith("https://"),
      ...(cookie.sameSite ? { sameSite: cookie.sameSite } : {}),
      ...(expirationDate === undefined ? {} : { expirationDate }),
    });
  }
  await session.defaultSession.cookies.flushStore();
  return true;
}

/** Restore the legacy safeStorage value into Chromium before the Renderer starts requesting data. */
export function restoreMusicSessionCookies(backendOrigin: string) {
  return queueSessionUpdate(async () => {
    const cookieValue = await readStoredCookie();
    return cookieValue ? installMusicSessionCookies(cookieValue, backendOrigin) : false;
  });
}

/** Clear both Chromium's active Backend cookies and the legacy encrypted recovery value. */
async function clearInstalledMusicSessionCookies(backendOrigin: string) {
  const origin = parseBackendOrigin(backendOrigin);
  const cookies = await session.defaultSession.cookies.get({ domain: new URL(origin).hostname });
  await Promise.all(
    cookies.map((cookie) =>
      session.defaultSession.cookies.remove(
        new URL(cookie.path || "/", `${origin}/`).toString(),
        cookie.name,
      ),
    ),
  );
  await session.defaultSession.cookies.flushStore();
  clearMusicSessionCookie();
}

async function readStoredCookie(): Promise<string | null> {
  const stored = readStore();
  if (!stored) return null;
  if (!stored.encrypted) return stored.value;
  try {
    if (!(await safeStorage.isAsyncEncryptionAvailable())) return null;
    const encrypted = Buffer.from(stored.value, "base64");
    const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(encrypted);
    if (shouldReEncrypt) await writeStore(result);
    return result;
  } catch {
    return null;
  }
}

function readStore(): StoredMusicSessionCookie | null {
  try {
    if (!existsSync(musicSessionCookieStorePath)) return null;
    const raw = readFileSync(musicSessionCookieStorePath, "utf8");
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      parsed.version !== MUSIC_SESSION_COOKIE_STORE_VERSION ||
      typeof parsed.value !== "string" ||
      typeof parsed.encrypted !== "boolean"
    ) {
      return null;
    }
    return {
      value: parsed.value,
      encrypted: parsed.encrypted,
      version: parsed.version,
    };
  } catch {
    return null;
  }
}

async function writeStore(value: string) {
  try {
    if (!(await safeStorage.isAsyncEncryptionAvailable())) return false;
    const encrypted = await safeStorage.encryptStringAsync(value);
    if (!encrypted.length) return false;
    const payload: StoredMusicSessionCookie = {
      encrypted: true,
      value: encrypted.toString("base64"),
      version: MUSIC_SESSION_COOKIE_STORE_VERSION,
    };

    mkdirSync(dirname(musicSessionCookieStorePath), { recursive: true });
    writeFileSync(musicSessionCookieStorePath, JSON.stringify(payload), { mode: 0o600 });
    return true;
  } catch {
    return false;
  }
}

function parseBackendOrigin(value: string) {
  const url = new URL(value);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Backend origin must use HTTP or HTTPS.");
  }
  return url.origin;
}

function resolveExpirationDate(maxAge: number | undefined, expiresAt: number | undefined) {
  if (maxAge !== undefined && maxAge > 0) return Date.now() / 1_000 + maxAge;
  return expiresAt === undefined ? undefined : expiresAt / 1_000;
}
