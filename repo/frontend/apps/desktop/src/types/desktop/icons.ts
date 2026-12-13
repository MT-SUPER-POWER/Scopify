import type { DesktopIconVisibilityState } from "@shared/contract";

export interface DesktopIconVisibilityControllerState {
  isPending: boolean;
  refresh(): Promise<DesktopIconVisibilityState>;
  setVisible(visible: boolean): Promise<DesktopIconVisibilityState>;
  state: DesktopIconVisibilityState | null;
}
