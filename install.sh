#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Install and enable the cinnamon-macos extensions for the current user, or
# remove them with --uninstall. Each is a separate Cinnamon extension, so
# name the ones you want; with no names, both.
#
#   switching   Alt+Tab by application, instant Alt+`       (mac-switching@gostega)
#   text-keys   Alt+Backspace deletes to the line start     (mac-text-keys@gostega)
#
#   From a clone:   bash install.sh [switching] [text-keys]
#                   (symlinks the clone, so git pull updates it)
#   Without one:    curl -fsSL https://raw.githubusercontent.com/gostega/cinnamon-macos/main/install.sh | bash -s -- [names]
#                   (downloads main and copies the extensions in)
#   Remove:         bash install.sh --uninstall [names]
#
# Runs as your user, not root: Cinnamon extensions and the list of enabled
# ones are per-user. Cinnamon picks up the change immediately, so there is no
# need to log out. Each can also be turned off on its own in System Settings >
# Extensions.
set -euo pipefail

REPO=gostega/cinnamon-macos
DEST_DIR="$HOME/.local/share/cinnamon/extensions"
ALL=(switching text-keys)
declare -A UUIDS=([switching]=mac-switching@gostega [text-keys]=mac-text-keys@gostega)
declare -A DONE_MSG=(
  [switching]="Alt+Tab now lists applications; Alt+\` steps through the current app's windows."
  [text-keys]="Alt+Backspace now deletes to the start of the line."
)
declare -A UNDONE_MSG=(
  [switching]="Alt+Tab and Alt+\` are back to stock Cinnamon."
  [text-keys]="Alt+Backspace is back to stock behaviour."
)

die() { echo "FAIL: $*" >&2; exit 1; }

uninstall=0
names=()
for arg in "$@"; do
  case "$arg" in
    --uninstall) uninstall=1 ;;
    *) [[ -n "${UUIDS[$arg]:-}" ]] || die "unknown extension '$arg' (choose from: ${ALL[*]})"
       names+=("$arg") ;;
  esac
done
((${#names[@]})) || names=("${ALL[@]}")

[[ $EUID -ne 0 ]] || die "do not run as root -- Cinnamon extensions are per-user"
command -v gsettings >/dev/null || die "gsettings not found -- this needs a Cinnamon desktop"
command -v python3 >/dev/null || die "python3 not found"
gsettings get org.cinnamon enabled-extensions >/dev/null 2>&1 \
  || die "no org.cinnamon settings schema -- this needs a Cinnamon desktop"

# enabled-extensions is a GVariant string array: ['a@x', 'b@y'] or @as [].
set_enabled() {
  python3 -I - "$1" "$2" <<'PY'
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

if ((uninstall)); then
  for name in "${names[@]}"; do
    uuid=${UUIDS[$name]}
    dest="$DEST_DIR/$uuid"
    set_enabled remove "$uuid"
    if [[ -L "$dest" ]]; then
      rm "$dest"
    elif [[ -d "$dest" ]]; then
      rm -r "$dest"
    fi
    echo "==> Disabled and removed $uuid. ${UNDONE_MSG[$name]}"
  done
  exit 0
fi

mkdir -p "$DEST_DIR"

# A clone has the extension directories next to this script; a piped script
# has no file of its own (BASH_SOURCE is empty), so it downloads main once.
src=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
  here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  [[ -f "$here/${UUIDS[switching]}/extension.js" ]] && src="$here"
fi
link=1
if [[ -z "$src" ]]; then
  link=0
  command -v curl >/dev/null || die "curl not found"
  command -v tar >/dev/null || die "tar not found"
  src="$(mktemp -d)"
  trap 'rm -rf "$src"' EXIT
  curl -fsSL "https://codeload.github.com/$REPO/tar.gz/refs/heads/main" \
    | tar -xz -C "$src" --strip-components=1
fi

for name in "${names[@]}"; do
  uuid=${UUIDS[$name]}
  dest="$DEST_DIR/$uuid"
  [[ -f "$src/$uuid/extension.js" ]] || die "$uuid not found in the download"
  if ((link)); then
    if [[ -e "$dest" && ! -L "$dest" ]]; then
      die "$dest exists and is not a symlink -- run '$0 --uninstall $name' first"
    fi
    ln -sfn "$src/$uuid" "$dest"
    echo "==> Linked $dest -> $src/$uuid"
  else
    [[ -L "$dest" ]] && rm "$dest"
    rm -rf "$dest"
    cp -r "$src/$uuid" "$dest"
    echo "==> Installed $dest from github.com/$REPO (main)"
  fi
  set_enabled add "$uuid"
  echo "==> Enabled $uuid. ${DONE_MSG[$name]}"
done
echo
echo "Settings: System Settings > Extensions (each has its own switch and cog)."
echo "Remove:   bash install.sh --uninstall [${ALL[*]}]"
