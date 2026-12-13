import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import {
  resolveElectronOutputDirectory,
  resolvePackagedRendererDirectory,
} from "./lib/runtimePaths";
import { buildReleaseNotes } from "./scripts/renderer/release-notes";

const root = __dirname;

/**
 * 与 src/lib/layout/layoutBootScript.ts 保持一致的首帧前内联脚本，
 * 在 Vite 配置阶段以纯逻辑生成，避免 Node 侧解析 src/ 路径别名或浏览器模块。
 */
function createLayoutBootHtmlScript(): string {
  const config = JSON.stringify({
    collapsedWidth: 74,
    ids: {
      sidebar: "sidebar",
      main: "main",
      nowPlaying: "now-playing",
    },
    latticeKey: "scopify-lattice-preferences",
    layoutPrefix: "react-resizable-panels:music-player-layout",
    media: "(min-width: 1100px)",
    sessionKey: "music_cookie",
    uiKey: "ui-storage",
  });

  return `(function(c){try{
var d=document.documentElement,s=window.localStorage;
function read(k){try{return JSON.parse(s.getItem(k)||"null")}catch(e){return null}}
var ui=(read(c.uiKey)||{}).state||{};
var np=window.matchMedia(c.media).matches?(ui.isNowPlayingPanelOpen===false?"rail":"panel"):"none";
var ids=[c.ids.sidebar,c.ids.main];if(np!=="none")ids.push(c.ids.nowPlaying);
var layout=read([c.layoutPrefix].concat(ids).join(":"))||{};
var sidebar=ui.isCollapsed?c.collapsedWidth+"px":layout[c.ids.sidebar]>0?layout[c.ids.sidebar]+"%":"";
if(sidebar)d.style.setProperty("--boot-sidebar-width",sidebar);
if(np==="panel"&&layout[c.ids.nowPlaying]>0)d.style.setProperty("--boot-now-playing-width",layout[c.ids.nowPlaying]+"%");
d.setAttribute("data-boot-now-playing",np);
if(Boolean(window.electronAPI))d.setAttribute("data-boot-desktop","true");
if((s.getItem(c.sessionKey)||"").trim())d.setAttribute("data-boot-session","true");
if(((read(c.latticeKey)||{}).state||{}).immersive)d.setAttribute("data-boot-playlist-view","true");
}catch(e){}})(${config});`;
}

function layoutBootHtmlPlugin() {
  return {
    name: "scopify-layout-boot-html",
    transformIndexHtml(html: string) {
      return html.replace(
        "<!-- SCOPIFY_LAYOUT_BOOT -->",
        `<script>${createLayoutBootHtmlScript()}</script>`,
      );
    },
  };
}

export default defineConfig(({ command }) => {
  const runtimeOutDir = resolveElectronOutputDirectory(root, command);

  return {
    main: {
      publicDir: resolve(root, "public"),
      resolve: {
        alias: {
          "@": root,
          "@main": resolve(root, "electron/main"),
          "@shared": resolve(root, "shared"),
        },
      },
      build: {
        emptyOutDir: true,
        outDir: runtimeOutDir,
        externalizeDeps: false,
        rollupOptions: {
          input: {
            main: resolve(root, "electron/main/index.ts"),
          },
          onwarn(warning, defaultHandler) {
            // zod 4 的 `@__PURE__` 注释位置 Rollup 无法识别，只会被丢弃、不影响产物，静默这类第三方噪音。
            if (warning.code === "INVALID_ANNOTATION" && warning.id?.includes("node_modules"))
              return;
            defaultHandler(warning);
          },
          external: [
            "bufferutil",
            "utf-8-validate",
            "@mf-creations/neteasecloudmusicapi",
            /^@mf-creations\/neteasecloudmusicapi(\/.*)?$/,
          ],
          output: {
            entryFileNames: "[name].js",
            format: "es",
          },
        },
      },
    },
    preload: {
      resolve: {
        alias: {
          "@shared": resolve(root, "shared"),
        },
      },
      build: {
        externalizeDeps: false,
        outDir: runtimeOutDir,
        // 与 Main 共用目录，保留先生成的主进程产物。
        emptyOutDir: false,
        rollupOptions: {
          input: {
            preload: resolve(root, "electron/preload/index.ts"),
          },
          output: {
            entryFileNames: "[name].js",
            format: "cjs",
          },
        },
      },
    },
    renderer: {
      root: resolve(root),
      base: "/",
      publicDir: resolve(root, "src/public"),
      define: {
        __SCOPIFY_UPDATES__: JSON.stringify(
          buildReleaseNotes({
            strict: process.env.SCOPIFY_RELEASE_NOTES_STRICT === "1",
            preview: command === "serve",
          }),
        ),
      },
      resolve: {
        alias: {
          "@": resolve(root, "src"),
          "@shared": resolve(root, "shared"),
          "@components": resolve(root, "src/components"),
          "@store": resolve(root, "src/store"),
          "@app-types": resolve(root, "src/types"),
        },
      },
      plugins: [
        tanstackRouter({
          target: "react",
          autoCodeSplitting: true,
          routesDirectory: resolve(root, "src/routes"),
          generatedRouteTree: resolve(root, "src/routeTree.gen.ts"),
          routeFileIgnorePrefix: "-",
        }),
        react(),
        tailwindcss(),
        layoutBootHtmlPlugin(),
      ],
      server: {
        host: "127.0.0.1",
        port: 5173,
      },
      build: {
        outDir: resolvePackagedRendererDirectory(root),
        emptyOutDir: true,
        rollupOptions: {
          input: resolve(root, "index.html"),
          onwarn(warning, defaultHandler) {
            if (warning.code === "INVALID_ANNOTATION" && warning.id?.includes("node_modules"))
              return;
            defaultHandler(warning);
          },
        },
      },
    },
  };
});
