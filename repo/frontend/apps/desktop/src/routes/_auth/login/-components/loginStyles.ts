/** 矮窗口为品牌、操作区和间距留出 20rem，二维码含白边的边长在 168–216px 之间。 */
export const LOGIN_CARD_CLASS_NAME =
  "w-full max-w-100 shrink-0 rounded-3xl border p-6 [--login-qr-size:clamp(10.5rem,100dvh-20rem,13.5rem)] max-[400px]:px-4 [@media(max-height:600px)]:py-4";

export const LOGIN_TABS_LIST_CLASS_NAME = "grid h-10 w-full rounded-xl border-0 bg-content/5 p-1";

export const LOGIN_TAB_TRIGGER_CLASS_NAME =
  "rounded-lg text-xs font-medium data-[state=active]:bg-surface-elevated data-[state=active]:shadow-sm";

/** 给扫码状态和提示预留相同的空间，切换方式时底部平台选择器保持原位。 */
export const LOGIN_BODY_CLASS_NAME =
  "mt-5 flex min-h-[calc(var(--login-qr-size)+4.5rem)] flex-col justify-center";

export const LOGIN_QR_CLASS_NAME = "aspect-square w-(--login-qr-size) max-w-full rounded-2xl";
