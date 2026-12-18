import { existsSync, readFileSync, writeFileSync } from "node:fs";

export function generateDownloadHeader(tag: string, repo = "MT-SUPER-POWER/Scopify"): string {
  const downloadBase = `https://github.com/${repo}/releases/download/${tag}`;
  const appleIcon = "https://cdn-icons-png.flaticon.com/512/179/179309.png";
  const windowsIcon = "https://cdn-icons-png.flaticon.com/512/732/732225.png";

  return `### 客户端快速下载 / Quick Downloads

| 平台 | 架构 | 安装包下载 | 说明 |
| :--- | :--- | :--- | :--- |
| <img src="${appleIcon}" width="16" height="16" alt="macOS" /> **macOS** | Apple Silicon (\`arm64\`) | [**下载 .dmg**](${downloadBase}/Scopify.Setup.${tag}.darwin.arm64.dmg) · [.zip](${downloadBase}/Scopify.Setup.${tag}.darwin.arm64.zip) | Apple Silicon Mac（推荐） |
| <img src="${appleIcon}" width="16" height="16" alt="macOS" /> **macOS** | Intel (\`x64\`) | [**下载 .dmg**](${downloadBase}/Scopify.Setup.${tag}.darwin.x64.dmg) · [.zip](${downloadBase}/Scopify.Setup.${tag}.darwin.x64.zip) | Intel 处理器 Mac |
| <img src="${appleIcon}" width="16" height="16" alt="macOS" /> **macOS** | Universal | [**下载 .dmg**](${downloadBase}/Scopify.Setup.${tag}.darwin.universal.dmg) · [.zip](${downloadBase}/Scopify.Setup.${tag}.darwin.universal.zip) | 兼容 Apple Silicon 和 Intel |
| <img src="${windowsIcon}" width="16" height="16" alt="Windows" /> **Windows** | 64 位 (\`x64\`) | [**下载 .exe 安装包**](${downloadBase}/Scopify.Setup.${tag}.win32-x64.exe) · [.zip](${downloadBase}/Scopify.Setup.${tag}.win32-x64.zip) | Intel / AMD 处理器（绝大多数用户推荐） |
| <img src="${windowsIcon}" width="16" height="16" alt="Windows" /> **Windows** | ARM64 | [**下载 .exe 安装包**](${downloadBase}/Scopify.Setup.${tag}.win32-arm64.exe) · [.zip](${downloadBase}/Scopify.Setup.${tag}.win32-arm64.zip) | ARM 架构 Windows 设备 |
| <img src="${windowsIcon}" width="16" height="16" alt="Windows" /> **Windows** | Universal | [**下载 .exe 安装包**](${downloadBase}/Scopify.Setup.${tag}.win32.exe) · [.zip](${downloadBase}/Scopify.Setup.${tag}.win32-universal.zip) | 兼容 x64 和 ARM64 |

Windows ZIP 请完整解压后运行 \`Scopify.exe\`。通用 ZIP 请运行根目录的 \`Scopify.cmd\`，它会自动选择适合本机的版本。

### macOS 首次打开

1. 打开 DMG 或解压 ZIP，将 \`Scopify.app\` 拖到「应用程序」（Applications），从那里双击打开。如果能正常启动，就不需要后续步骤。
2. 如果 Apple 提示无法验证 Scopify，点「完成」（Done）。确认下载来源可信、安装包未被篡改后，前往 **系统设置 → 隐私与安全性 → 安全性**。
3. 在 **Scopify.app** 这一行点 **仍要打开（Open Anyway）**，在弹窗中再次确认，按提示验证身份。无需修改上方的「允许从以下来源下载的应用程序」。

![Scopify.app 右侧的「仍要打开」按钮](https://raw.githubusercontent.com/${repo}/${tag}/repo/frontend/apps/docs/public/macos-install/security.png)

按钮在尝试打开应用后的一小时内可用。[查看安装图解](https://github.com/${repo}/blob/${tag}/docs/guide.md#macos-安装与首次打开)

**如果提示「已损坏」「将损坏你的电脑」或检测到恶意软件，请停止安装，不要放行或执行下方命令。** 请从官方发布页重新下载。如果仍有警告，请[反馈问题](https://github.com/${repo}/issues)。

<details>
<summary>备选方法：用终端移除 Scopify 的下载隔离标记</summary>

仅在系统提示「无法验证」且你已核实安装包来源和完整性时使用。此命令会跳过该副本的下载隔离检查，不能修复损坏的应用。已通过系统设置打开的用户无需执行。

确认应用位于 \`/Applications/Scopify.app\`，在「终端」中运行以下命令。

\`\`\`bash
sudo xattr -rd com.apple.quarantine /Applications/Scopify.app
\`\`\`

按提示输入 Mac 登录密码（输入时不显示字符），按回车，然后从「应用程序」重新打开 Scopify。

</details>

---

`;
}

export function formatReleaseNotes(tag: string, notes: string): string {
  if (notes.includes("快速下载") || notes.includes("Quick Downloads")) {
    const stripped = notes.replace(/^### .*?---\s*\n\s*/s, "");
    return `${generateDownloadHeader(tag)}${stripped.trimStart()}`;
  }
  return `${generateDownloadHeader(tag)}${notes.trimStart()}`;
}

if (import.meta.main) {
  const tag = process.argv[2] || process.env.GITHUB_REF_NAME || "";
  const filePath = process.argv[3] || "release_notes.md";

  if (!tag) {
    console.error("Usage: bun format-release-notes.ts <tag> [filePath]");
    process.exit(1);
  }

  const existingNotes = existsSync(filePath) ? readFileSync(filePath, "utf8") : "";
  const formatted = formatReleaseNotes(tag, existingNotes);
  writeFileSync(filePath, formatted, "utf8");
  console.log(`Formatted release notes for ${tag} in ${filePath}`);
}
