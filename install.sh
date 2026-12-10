#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Install and enable the mac-switching@gostega Cinnamon extension for the
# current user, or remove it with --uninstall.
#
#   From a clone:   bash install.sh          (symlinks the clone, so git pull updates it)
#   Without one:    curl -fsSL https://raw.githubusercontent.com/gostega/cinnamon-mac-switching/main/install.sh | bash
#                   (downloads main and copies the extension in)
#   Remove:         bash install.sh --uninstall
#
# Runs as your user, not root: Cinnamon extensions and the list of enabled
# ones are per-user. Cinnamon picks up the change immediately, so there is no
# need to log out.
set -euo pipefail

UUID=mac-switching@gostega
REPO=gostega/cinnamon-mac-switching
DEST_DIR="$HOME/.local/share/cinnamon/extensions"
DEST="$DEST_DIR/$UUID"

die() { echo "FAIL: $*" >&2; exit 1; }

[[ $EUID -ne 0 ]] || die "do not run as root -- Cinnamon extensions are per-user"
command -v gsettings >/dev/null || die "gsettings not found -- this needs a Cinnamon desktop"
command -v python3 >/dev/null || die "python3 not found"
gsettings get org.cinnamon enabled-extensions >/dev/null 2>&1 \
  || die "no org.cinnamon settings schema -- this needs a Cinnamon desktop"

# enabled-extensions is a GVariant string array: ['a@x', 'b@y'] or @as [].
set_enabled() {
  python3 -I - "$1" "$UUID" <<'PY'
import ast, subprocess, sys
action, uuid = sys.argv[1], sys.argv[2]
raw = subprocess.check_output(["gsettings", "get", "org.cinnamon", "enabled-extensions"], text=True).strip()
if raw.startswith("@as "):
    raw = raw[4:]
items = [i for i in ast.literal_eval(raw) if i.lstrip("!") != uuid]
if action == "add":
    items.append(uuid)
subprocess.check_call(["gsettings", "set", "org.cinnamon", "enabled-extensions", repr(items)])
PY
}

if [[ "${1:-}" == "--uninstall" ]]; then
  set_enabled remove
  if [[ -L "$DEST" ]]; then
    rm "$DEST"
  elif [[ -d "$DEST" ]]; then
    rm -r "$DEST"
  fi
  echo "==> Disabled and removed $UUID. Alt+Tab and Alt+\` are back to stock Cinnamon."
  exit 0
fi

mkdir -p "$DEST_DIR"

# A clone has the extension directory next to this script; a piped script
# has no file of its own (BASH_SOURCE is empty).
here=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
  here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi

if [[ -n "$here" && -f "$here/$UUID/extension.js" ]]; then
  if [[ -e "$DEST" && ! -L "$DEST" ]]; then
    die "$DEST exists and is not a symlink -- run '$0 --uninstall' first"
  fi
  ln -sfn "$here/$UUID" "$DEST"
  echo "==> Linked $DEST -> $here/$UUID"
else
  command -v curl >/dev/null || die "curl not found"
  command -v tar >/dev/null || die "tar not found"
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  curl -fsSL "https://codeload.github.com/$REPO/tar.gz/refs/heads/main" \
    | tar -xz -C "$tmp" --strip-components=1
  [[ -f "$tmp/$UUID/extension.js" ]] || die "download did not contain $UUID"
  [[ -L "$DEST" ]] && rm "$DEST"
  rm -rf "$DEST"
  cp -r "$tmp/$UUID" "$DEST"
  echo "==> Installed $DEST from github.com/$REPO (main)"
fi

set_enabled add
echo "==> Enabled $UUID"
echo
echo "Alt+Tab now lists applications; Alt+\` steps through the current app's windows."
echo "Settings: System Settings > Extensions > Mac-style App Switching."
echo "Remove:   bash install.sh --uninstall"
