#!/bin/bash
# Law Interview Trainer launcher for macOS (also works on Linux).
cd "$(dirname "$0")" || exit 1
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
NODE=""
if command -v node >/dev/null 2>&1; then
  NODE="node"
elif [ -x "runtime/bin/node" ]; then
  NODE="runtime/bin/node"
else
  echo ""
  echo "  First run: downloading the small runtime this app needs (about 45 MB)."
  echo "  This happens once only."
  echo ""
  ARCH="x64"; [ "$(uname -m)" = "arm64" ] && ARCH="arm64"
  [ "$(uname -m)" = "aarch64" ] && ARCH="arm64"
  OS="darwin"; [ "$(uname -s)" = "Linux" ] && OS="linux"
  TMP="$(mktemp -d)"
  if curl -fL --progress-bar "https://nodejs.org/dist/v22.11.0/node-v22.11.0-$OS-$ARCH.tar.gz" -o "$TMP/node.tar.gz" \
     && mkdir -p runtime && tar -xzf "$TMP/node.tar.gz" -C runtime --strip-components=1; then
    NODE="runtime/bin/node"
  else
    echo ""
    echo "  The download failed. Check your internet connection and try again,"
    echo "  or install Node.js from https://nodejs.org and re-open this file."
    read -r -p "  Press Enter to close." _
    exit 1
  fi
  rm -rf "$TMP"
fi
"$NODE" server.js
echo ""
read -r -p "  The trainer has stopped. Press Enter to close." _
