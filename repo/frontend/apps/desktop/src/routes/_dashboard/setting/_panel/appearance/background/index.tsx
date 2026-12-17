import { createFileRoute, redirect } from "@tanstack/react-router";
// import { BackgroundThemeEditorPage } from "./-components/BackgroundThemeEditorPage";

// function Page() {
//   return <BackgroundThemeEditorPage />;
// }

export const Route = createFileRoute("/_dashboard/setting/_panel/appearance/background/")({
  // component: Page,
  // 首页渐变停用期间，旧的编辑器链接仍能回到外观设置。
  beforeLoad: () => {
    throw redirect({ to: "/setting", search: { tab: "appearance" }, replace: true });
  },
});
