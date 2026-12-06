# 共享包质量检查

`repo/frontend/packages/*` 是独立工作区包，质量检查由各包的脚本声明，根脚本和 CI 统一编排。

| 包                  | Biome          | TypeScript       | 已有单元测试 |
| ------------------- | -------------- | ---------------- | ------------ |
| `desktop-contract`  | 是             | 是               | 暂无         |
| `notification-core` | 是             | 是               | 暂无         |
| `playback-core`     | 是             | 是               | 已接入 CI    |
| `ui`                | 自有源码和测试 | 含 shadcn 生成层 | 已接入 CI    |

- `pnpm run check:packages`（兼容 `pnpm run lint:packages`）校验每个包都有 `lint`、`typecheck` 和 `tsconfig.json`；存在测试文件时必须声明 `test`。新增包不能因漏写脚本而被 Turbo 静默跳过。
- `pnpm run lint` 通过 Turbo 统一编排架构检查、入口校验和各包的 Biome；检查依赖关系集中在 `turbo.json`。共享包与应用通过根目录 `biome.json` 统一配置 TypeScript、React Hooks 和 Tailwind 类名排序规则。
- `pnpm run check:types` / `pnpm run typecheck` 供开发者按需执行，并在 CI 检查各包类型；pre-push 不跑全仓，只由 `scripts/pre-push-typecheck.ts` 检查本次推送改动到的工作区及其下游。
- `pnpm run test` 执行根目录 `scripts/` 的治理测试；`pnpm run test:packages` 执行共享包已有的单元测试。
- CI 的 `pnpm run check:format` 使用 Biome 检查源码、配置文件和 Markdown。

UI 的 `shadcn/` 是 CLI 生成层，不通过 Biome 推动手工改写；它仍参与类型检查。自有 `scopify/`、`folia/` 和测试代码不享受此例外。

CI 的应用单元测试接入和 Desktop Lint 不在本次共享包补齐范围内。本地只验证检查入口和配置；全量检查交给 CI，接入前的历史问题也应由门禁如实暴露。
