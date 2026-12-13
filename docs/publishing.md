# 版本与发布管理

桌面安装包构建与 GitHub Release 由 `.github/workflows/publish.yml` 和 `.github/workflows/release.yml` 自动完成。版本号以 Git Tag 为准，无需手工修改各 `package.json` 或 `CHANGELOG.md`。

## 发布通道

| 通道 | 分支 | Tag 示例 | GitHub Release 类型 | 版本与日志回写 |
| --- | --- | --- | --- | --- |
| 正式版 | `master` | `v4.10.0` | Latest 正式发布 | 自动回写至 `master` |
| Beta | `beta` | `v4.10.0-beta.1` | Prerelease（不设为 Latest） | 不回写版本文件 |

普通分支推送仅触发质量检查 CI，不会打包发布。

## 统一升级版本号（`pnpm bump`）

`scripts/bump-version.ts` 会无损排版地同步仓库中 **3 个**核心 `package.json` 的 `"version"` 字段：

- 根目录 [package.json](../package.json)
- 桌面端 [repo/frontend/apps/desktop/package.json](../repo/frontend/apps/desktop/package.json)
- 文档站 [repo/frontend/apps/docs/package.json](../repo/frontend/apps/docs/package.json)

```bash
pnpm bump patch             # 递增修订号（默认）
pnpm bump minor             # 递增次版本号
pnpm bump major             # 递增主版本号
pnpm bump beta              # 递增 Beta 计数
pnpm bump patch --dry-run   # 仅预览下一个版本号，不修改文件
pnpm bump v4.11.0           # 设置指定版本号
```

| 当前版本 | `pnpm bump patch --dry-run` | `pnpm bump beta --dry-run` |
| --- | --- | --- |
| `v4.10.0` | `v4.10.1` | `v4.10.0-beta.1` |
| `v4.10.1-beta.2` | `v4.10.2-beta.1` | `v4.10.1-beta.3` |

## 自动生成更新日志（`git-cliff`）

[docs/CHANGELOG.md](./CHANGELOG.md)、Release Notes 与客户端内置的 What's New 均由 [cliff.toml](../cliff.toml) 驱动 `git-cliff` 从提交历史自动生成（v2.0.3 及更早的手写记录冻结在 [archive/](./archive/)）。

| Commit 前缀 | 展示分组 | 说明 |
| --- | --- | --- |
| `feat` | **新增** | 用户可感知的新功能，subject 原样展示 |
| `fix` | **修复** | 缺陷修复，subject 原样展示 |
| `perf` | **优化** | 性能优化，subject 原样展示 |
| 其他类型，或 scope 为 `ci` / `deps` / `release` | *不展示* | 仅保留在提交历史 |

发布前可在本地随时预览下个版本的更新说明：

```bash
pnpm run changelog:preview
```

## 触发发布与失败恢复

1. **手动触发**：在 GitHub Actions 打开 **Publish Desktop** → **Run workflow**，按通道选择分支并填入完整 Tag；workflow 会校验分支、格式与已有 Release 后打 Tag 并运行构建。
2. **推送 Tag**：

   ```bash
   git tag v4.10.0
   git push origin v4.10.0
   ```

- 发布流水线为当前提交构建并校验一次 Renderer 与全架构原生模块（Windows x64/arm64、macOS arm64/x64），生成 `SHA256SUMS.txt` 与构建证明（Attestation）。
- 若某个平台的构建任务偶发失败但 Tag 已锁定，直接在原 Actions run 中选择 **Re-run all jobs**；如需改代码，请推进新的版本号，不覆写已有 Tag。

## 应用内更新通道

- 客户端默认读取桌面端 `package.json` 中配置的 GitHub 仓库检查更新；测试 Fork 更新可在启动前设置环境变量 `SCOPIFY_UPDATE_REPOSITORY=owner/repo`。
- 在 **设置 → 客户端更新 → 接收 Beta 更新** 可切换是否接收 Prerelease 版本，按 SemVer 比较最高版本（同一版本号下正式版高于 Beta；关闭 Beta 通道不会自动降级已安装的 Beta）。
