import { app, ipcMain } from "electron";
import { DESKTOP_BRIDGE_PROTOCOL_VERSION, getDesktopBridgeCapabilities } from "@shared/contract";

/** 注册 Renderer 用于协商 Desktop 协议版本与能力的握手接口。 */
export function registerBridgeIpc() {
  ipcMain.handle("bridge:get-info", () => ({
    capabilities: getDesktopBridgeCapabilities(process.platform),
    desktopVersion: app.getVersion(),
    electronVersion: process.versions.electron,
    protocolVersion: DESKTOP_BRIDGE_PROTOCOL_VERSION,
  }));
}
