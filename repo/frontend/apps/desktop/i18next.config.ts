import { defineConfig } from "i18next-cli";

export default defineConfig({
  locales: ["zh-CN", "zh-TW", "en-US"],
  extract: {
    input: ["src/routes/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}"],
    output: "src/locales/{{language}}/{{namespace}}.json",
    defaultNS: "common",
  },
  types: {
    input: ["src/locales/zh-CN/*.json"],
    output: "src/types/i18n/i18next.d.ts",
    resourcesFile: "src/types/i18n/resources.generated.d.ts",
    enableSelector: "optimize",
  },
});
