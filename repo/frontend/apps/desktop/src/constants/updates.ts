import type { UpdatesManifest } from "@/types/updates/model";

export const UPDATES_SEEN_KEY = "scopify:updates:last-seen";
export const UPDATE_COMMIT_URL = "https://github.com/MT-SUPER-POWER/Scopify/commit/";
export const UPDATES_CHANGELOG_URL =
  "https://github.com/MT-SUPER-POWER/Scopify/blob/master/docs/CHANGELOG.md";
/** Select value for the dev-only preview of commits after the latest tag. */
export const UPDATES_UNRELEASED_KEY = "unreleased";
// 构建时由 electron.vite.config.ts 注入，离线也能显示更新说明。
export const UPDATES: UpdatesManifest = __SCOPIFY_UPDATES__;
