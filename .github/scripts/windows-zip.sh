#!/usr/bin/env bash
# Run in Desktop's release directory after NSIS finishes. Keep ZIPs out of latest.yml.
set -euo pipefail
prefix="Scopify.Setup.${RELEASE_TAG:?}.win32"
test -s win-unpacked/Scopify.exe
test -s win-arm64-unpacked/Scopify.exe

# Reuse the packaged apps. No extra Electron, backend or Rust builds.
(cd win-unpacked && 7z a -tzip -mx=1 "../$prefix-x64.zip" .)
(cd win-arm64-unpacked && 7z a -tzip -mx=1 "../$prefix-arm64.zip" .)

# Windows has no universal PE executable. A native or emulated cmd.exe can launch either app.
printf '%s\r\n' \
  '@echo off' \
  'setlocal' \
  'set "app=win-unpacked"' \
  'if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "app=win-arm64-unpacked"' \
  'if /i "%PROCESSOR_ARCHITEW6432%"=="ARM64" set "app=win-arm64-unpacked"' \
  'start "" "%~dp0%app%\Scopify.exe"' > Scopify.cmd
7z a -tzip -mx=1 "$prefix-universal.zip" Scopify.cmd win-unpacked win-arm64-unpacked
