import { ipcMain } from "electron";
import { ipcLog } from "@main/utils/logger";
import { clearNotificationSession } from "@main/service/notifications";
import { readMusicSessionCookie, setMusicSessionCookies } from "@main/utils/musicCookieStore";

/** 注册音乐后端会话凭据的安全持久化和 Cookie 同步。 */
export function registerAuthenticationIpc() {
  ipcMain.handle("set-music-cookie", async (_event, cookieStr: string, backendOrigin: string) => {
    try {
      await clearNotificationSession();
      const installed = await setMusicSessionCookies(cookieStr, backendOrigin);
      if (installed) ipcLog.info("[IPC] set-music-cookie success");
      return installed;
    } catch (error) {
      ipcLog.error("[IPC] set-music-cookie failed", error);
      throw error;
    }
  });
  // 仅供旧 Renderer 完成升级迁移；新请求不得读取凭据或手动注入 Cookie。
  ipcMain.on("get-music-cookie", async (event) => {
    event.returnValue = await readMusicSessionCookie();
  });
}
