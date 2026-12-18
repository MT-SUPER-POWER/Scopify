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

只验证打包时，在 **Publish Desktop** 中选择 `beta` 分支，勾选 **Build and upload Actions artifacts only**，填写未使用的 `vX.Y.Z-beta.N` 或 `vX.Y.Z`。工作流仅在生成更新日志的临时环境创建本地 Tag，安装包保存在 Actions 的 Artifacts 中，不会推送 Tag、创建 Release 或回写分支。正式发布仍须使用 `master`。

1. **手动触发**：在 GitHub Actions 打开 **Publish Desktop** → **Run workflow**，按通道选择分支并填入完整 Tag；workflow 会校验分支、格式与已有 Release 后打 Tag 并运行构建。
2. **推送 Tag**：

   ```bash
   git tag v4.10.0
   git push origin v4.10.0
   ```

- 若某个平台偶发失败且 Tag 已锁定，在原 Actions run 中选择 **Re-run failed jobs**，保留已成功平台的产物。macOS 首次使用 Apple Silicon，重跑改用 Intel，两者都生成 arm64 和 x64 安装包。修改代码后需发布新版本，不覆写已有 Tag。

## 打包耗时与缓存

每次发布提供 12 个下载文件，另附差分更新文件、更新清单和校验值。

| 平台 | x64 | arm64 | Universal |
| --- | --- | --- | --- |
| Windows | EXE、ZIP | EXE、ZIP | EXE、ZIP |
| macOS | DMG、ZIP | DMG、ZIP | DMG、ZIP |

Windows 通用安装包沿用 `.win32.exe` 文件名，通用 ZIP 中包含两套应用，完整解压后运行 `Scopify.cmd` 自动选择架构。macOS 通用版是一个双架构应用，签名前放入两套原生模块，运行时按进程架构加载。

- 默认分支 `master` 的原生源码、构建脚本或锁文件等输入发生变化时，**Prepare Desktop native modules** 在 Windows 和 macOS 上预先构建双架构模块。也可在 `master` 手动运行该工作流补充缓存。不同 Tag 之间无法直接共享缓存，发布无需等待预构建完成。
- Linux 在写入版本号和更新日志后，只运行一次 `build:host`，将主进程、Preload 和渲染层的 `out/` 打包为共享产物。Windows 和 macOS 同时准备 Electron、后端和原生模块，然后下载本次运行中匹配版本与提交的前端归档，校验 SHA-256 并分别组装、验证运行时。共享归档不会上传到 Release。
- 发布时按平台、宿主架构、源码和工具链精确匹配原生模块缓存。命中后检查双架构文件并在宿主架构验证模块接口，未命中或验证失败时与前端构建并行编译原生模块。
- macOS 在同一台机器上并行组装 arm64 和 x64 应用，分别保留签名前的副本。两份单架构应用都组装并签名成功后，Universal 使用副本合并，再添加后端、两套原生模块并签名。搜索打包日志中的 `[mac] Assemble and sign` 和 `[mac] Merge staged applications` 可查看各阶段耗时。三个架构共用一份 `latest-mac.yml`。
- Windows 在一次 electron-builder 调用中并行组装 x64 和 arm64，分别输出到 `win-unpacked` 和 `win-arm64-unpacked`。NSIS 等两个目录就绪后，以 7-Zip 级别 3 归档，生成三种安装包、差分更新文件和同一份 `latest.yml`。校验主程序与原生模块的架构后，并行压缩两个单架构 ZIP，再生成通用 ZIP。
- 同一台 runner 上的各架构共用一次准备好的后端生产依赖，跳过 electron-builder 对桌面工作区的重复依赖收集。Windows CI 对只读依赖文件使用硬链接，macOS 优先使用写时复制，不支持时回退到普通复制。安装包仍自带完整后端，流程逐个从产物目录加载两个后端，阻止依赖解析到工作区。搜索 `[backend] Stage` 查看每个架构的耗时。
- 在 **Generate installers and update metadata** 查看打包耗时。正式发布流程在两个平台的产物校验通过后生成 `SHA256SUMS.txt` 与构建证明。

## 应用内更新通道

- 客户端默认读取桌面端 `package.json` 中配置的 GitHub 仓库检查更新；测试 Fork 更新可在启动前设置环境变量 `SCOPIFY_UPDATE_REPOSITORY=owner/repo`。
- 在 **设置 → 客户端更新 → 接收 Beta 更新** 可切换是否接收 Prerelease 版本，按 SemVer 比较最高版本（同一版本号下正式版高于 Beta；关闭 Beta 通道不会自动降级已安装的 Beta）。
