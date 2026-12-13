# MCP 接口

Scopify 内置 [Model Context Protocol](https://modelcontextprotocol.io/)（MCP）服务，允许支持 MCP 的 AI 客户端在本机读取当前播放状态与曲目信息，或发送基础播放控制指令。

> **默认关闭**：MCP 服务默认处于关闭状态，仅绑定回环地址 `127.0.0.1`（拒绝非本机 Host 与未授权浏览器 Origin），不暴露至局域网或公网。

## 启用与连接

在 **设置 → MCP 连接** 中开启 **启用本地 MCP** 并保存设置，随后可通过 **查看配置** 或 **重新生成凭据** 获取客户端连接 JSON：

- **传输协议**：Streamable HTTP
- **监听地址**：`http://127.0.0.1:<port>/mcp`
- **默认端口**：`31927`（可在设置中调整）
- **身份认证**：`Authorization: Bearer <token>`（密钥由 Electron `safeStorage` 加密持久化，轮换后旧密钥立即失效）
- **会话限制**：最多同时保留 `8` 个协议会话，空闲超过 `30` 分钟自动释放

客户端配置示例：

```json
{
  "mcpServers": {
    "scopify": {
      "type": "http",
      "url": "http://127.0.0.1:31927/mcp",
      "headers": {
        "Authorization": "Bearer <设置页查看或生成的密钥>"
      }
    }
  }
}
```

## 已注册工具与权限

MCP 服务采用能力级授权（**设置 → MCP 连接 → 受控能力与工具权限**），可在设置弹窗中单独开关每项操作，所有调用均写入审计日志。

| 工具 | 参数 | 对应权限 | 说明 |
| --- | --- | --- | --- |
| `get_playback_status` | — | `playback.read.status` | 获取播放状态、当前进度（ms）、总时长与音量 |
| `get_now_playing` | — | `playback.read.track` | 获取当前曲目轻量快照（标题、歌手、专辑、封面 URL；不含歌词、音频 URL 与凭据） |
| `play` | — | `playback.control.play` | 恢复播放 |
| `pause` | — | `playback.control.pause` | 暂停播放 |
| `toggle_playback` | — | `playback.control.toggle` | 切换播放 / 暂停 |
| `next_track` | — | `playback.control.next` | 播放下一曲 |
| `previous_track` | — | `playback.control.previous` | 播放上一曲 |
| `seek` | `positionMs`（≥ 0） | `playback.control.seek` | 跳转到指定毫秒位置 |
| `set_volume` | `volume`（0 – 100） | `playback.control.volume` | 设置播放器音量百分比 |

控制类工具通过主进程的 `PlaybackGateway` → `PlaybackBroker` 发送给主窗口 Renderer Playback Authority，并等待真实执行回执后再返回结果。

## 调试

1. 设置页内点击 **测试连接**，主进程会对本机 MCP 端口执行真实的 `initialize` 与 `tools/list` 往返校验。
2. 也可以使用官方 Inspector 连接调试：

```bash
npx @modelcontextprotocol/inspector
```

在 Inspector 中选择 **Streamable HTTP**，填写 `http://127.0.0.1:31927/mcp`（或当前配置端口）以及 `Authorization: Bearer <token>` 请求头。连接前请确认应用处于运行状态、端口未被占用且密钥未过期。
