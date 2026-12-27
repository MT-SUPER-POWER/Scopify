import { desktopCapturer, session } from "electron";

function resolveAllowedOrigin(baseUrl: string): string | null {
  try {
    return new URL(baseUrl).origin;
  } catch {
    return null;
  }
}

function isAllowedFrameUrl(frameUrl: string | undefined, allowedOrigin: string | null): boolean {
  if (!frameUrl) return false;
  try {
    const parsed = new URL(frameUrl);
    if (allowedOrigin && parsed.origin === allowedOrigin) return true;
    return allowedOrigin === "file://" && parsed.protocol === "file:";
  } catch {
    return false;
  }
}

/**
 * 为听歌识曲注册受控的系统音频内录处理器，仅允许渲染层主源在请求音频时获取 loopback 流。
 */
export function registerSystemAudioLoopback(rendererBaseUrl: string) {
  const allowedOrigin = resolveAllowedOrigin(rendererBaseUrl);

  session.defaultSession.setDisplayMediaRequestHandler(
    async (request, callback) => {
      if (!request.audioRequested || !isAllowedFrameUrl(request.frame?.url, allowedOrigin)) {
        callback({});
        return;
      }

      try {
        const sources = await desktopCapturer.getSources({ types: ["screen"] });
        const primaryScreen = sources[0];
        if (!primaryScreen) {
          callback({});
          return;
        }
        callback({ video: primaryScreen, audio: "loopback" });
      } catch {
        callback({});
      }
    },
    { useSystemPicker: false },
  );
}
