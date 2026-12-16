import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import type { BuildOptions } from "vite";
import { rendererDevServer } from "./lib/desktopConfig";
import { buildReleaseNotes } from "./scripts/renderer/release-notes";

const root = __dirname;

type RollupOnwarn = NonNullable<NonNullable<BuildOptions["rollupOptions"]>["onwarn"]>;

// zod 4 的 `@__PURE__` 注释位置 Rollup 无法识别，只会被丢弃、不影响产物，静默这类第三方噪音。
const onwarn: RollupOnwarn = (warning, defaultHandler) => {
  if (warning.code === "INVALID_ANNOTATION" && warning.id?.includes("node_modules")) return;
  defaultHandler(warning);
};

export default defineConfig(({ command }) => ({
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
      externalizeDeps: false,
      rollupOptions: {
        input: {
          index: resolve(root, "electron/main/index.ts"),
        },
        onwarn,
        external: ["bufferutil", "utf-8-validate", /^@mf-creations\/neteasecloudmusicapi(\/.*)?$/],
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
      rollupOptions: {
        input: {
          index: resolve(root, "electron/preload/index.ts"),
        },
        output: {
          format: "cjs",
          entryFileNames: "[name].cjs",
        },
      },
    },
  },
  renderer: {
    root,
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
      react({
        babel: {
          plugins: ["babel-plugin-react-compiler"],
        },
      }),
      tailwindcss(),
    ],
    server: command === "serve" ? rendererDevServer(resolve(root, "config")) : undefined,
    build: {
      rollupOptions: {
        input: resolve(root, "index.html"),
        onwarn,
      },
    },
  },
}));
