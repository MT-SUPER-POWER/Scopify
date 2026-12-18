# 使用指南

本页介绍 Scopify 桌面客户端的核心功能与日常使用方式。

## 多平台音源

- **双平台支持**：支持网易云音乐与 QQ 音乐，可在界面内切换当前音乐平台与账号登录状态，独立维护歌单、收藏、搜索与每日推荐等体验。
- **独立后端服务**：播放器通过独立部署或本地启动的后端 API 通信，开发环境可一键拉起，详见 [后端服务与 OpenAPI](./api.md)。

## 播放与音频体验

- **队列与播放控制**：支持播放队列管理、拖拽调整、播放模式切换与进度实时同步。
- **均衡器与音效**：内置多频段均衡器与音效调节，满足不同耳机和曲风的听感偏好。
- **Windows 原生音频引擎**：在 Windows 上内置基于 Rust `rodio` 的原生音频模块（支持本地与 HTTPS 音源），为原生输出路径提供基础。
- **人声分离（Stem Mixer）**：基于 WebGPU 的实时音轨分离，支持分别调节人声、鼓点、贝斯与伴奏音量。

## 歌词与陪伴窗口

除主窗口播放器外，Scopify 提供多种独立陪伴视图与桌面级渲染能力：

- **Folia 歌词舞台**：全屏 / 沉浸式歌词视觉舞台，提供丰富的动态背景与歌词视觉效果。
- **桌面歌词**：悬浮在桌面顶层的可交互歌词窗口，可调整样式、锁定与位置。
- **灵动岛**：紧凑型顶部悬浮播放状态与歌词条。
- **Windows 任务栏歌词**：通过原生插件将实时歌词直接嵌入 Windows 任务栏。
- **桌面动态壁纸**：通过原生窗口桥接将动态视觉背景渲染至桌面壁纸层，并可配合 **独立播放控制器** 使用。

## 系统集成

- **系统媒体控制**：通过原生模块接入 Windows SMTC 与 macOS Now Playing（`MPNowPlayingInfoCenter` / 媒体键事件），与系统通知栏及键盘媒体键联动。
- **Discord Rich Presence**：在 **设置 → Discord** 开启后，填写 Discord Application ID 即可在 Discord 桌面端展示当前播放曲目、歌手与进度，支持一键测试连接。
- **全局快捷键与命令面板**：支持全局与窗口内快捷键；按下命令面板快捷键可通过关键词快速检索并执行播放控制、页面跳转和开关切换。

## 外部控制（MCP）

Scopify 内置默认关闭的本机 [Model Context Protocol](https://modelcontextprotocol.io/) 服务。在 **设置 → MCP 连接** 启用后，可由支持 MCP 的 AI 客户端通过 HTTP 查询当前播放或发送控制指令，详见 [MCP 接口](./mcp.md)。

## macOS 安装与首次打开

从 [Scopify 官方发布页](https://github.com/MT-SUPER-POWER/Scopify/releases) 下载 `.dmg`。在苹果菜单 →「关于本机」查看芯片，Apple 芯片选 `arm64`，Intel 处理器选 `x64`。如果发布页提供 `universal`，两种 Mac 都可以使用。

#### 1. 将 Scopify 拖到「应用程序」

双击打开 `.dmg`，将左侧的 Scopify.app 拖到右侧的 Applications 文件夹。复制完成后推出磁盘映像。如果下载的是 `.zip`，先解压，再将应用拖到「应用程序」。

![安装镜像中的 Scopify.app、向右箭头和 Applications 文件夹](../repo/frontend/apps/docs/public/macos-install/install.png)

#### 2. 从「应用程序」首次打开

在访达的「应用程序」中双击 Scopify。**如果能正常启动，安装就完成了。** 如果弹窗提示 Apple 无法验证 Scopify 是否包含恶意软件，点下方的 **完成（Done）**，保留应用。

![首次启动时，Apple 无法验证 Scopify，底部的 Done 用于关闭提示](../repo/frontend/apps/docs/public/macos-install/blocked.png)

**如果提示「已损坏」「将损坏你的电脑」或检测到恶意软件，请停止安装，不要放行或执行终端命令。** 请从官方发布页重新下载。如果仍有警告，请[反馈问题](https://github.com/MT-SUPER-POWER/Scopify/issues)。

#### 3. 在系统设置中找到 Scopify

仅在确认来源可信且文件未经篡改时继续。打开 **系统设置 → 隐私与安全性（Privacy & Security）**，向下滚动到 **安全性（Security）**。找到写有 **Scopify.app** 的一行，点右侧的 **仍要打开（Open Anyway）**。上方的「允许从以下来源下载的应用程序」保持原样即可。

![Scopify.app 的拦截提示在来源下拉框下方，右侧是 Open Anyway](../repo/frontend/apps/docs/public/macos-install/security.png)

**只看到来源下拉框？** [Apple 说明](https://support.apple.com/zh-sg/guide/mac-help/mh40617/mac)指出，该按钮在尝试打开应用后的一小时内可用。请从「应用程序」重新双击 Scopify，关闭提示后再回到此页。

#### 4. 再次确认打开

确认弹窗中的名称是 Scopify.app，点中间的 **仍要打开（Open Anyway）**。部分系统版本显示「打开」。按提示验证身份，之后即可从「应用程序」正常启动。

![再次确认打开 Scopify.app 时，选择中间的 Open Anyway](../repo/frontend/apps/docs/public/macos-install/confirm.png)

<details>
<summary>备选方法：用终端移除 Scopify 的下载隔离标记</summary>

仅在系统提示「无法验证」且你已核实安装包来源和完整性时使用。此命令会跳过该副本的下载隔离检查，不能修复损坏的应用。已通过系统设置打开的用户无需执行。

确认应用位于 `/Applications/Scopify.app`，在「终端」中运行以下命令。

```bash
sudo xattr -rd com.apple.quarantine /Applications/Scopify.app
```

按提示输入 Mac 登录密码（输入时不显示字符），按回车，然后从「应用程序」重新打开 Scopify。

</details>

有关不同安全提醒的含义，请参阅 [Apple 的 Mac 应用安全指南](https://support.apple.com/zh-cn/102445)。
