# cinnamon-mac

Cinnamon extensions that make the desktop behave like a Mac, for people whose
hands expect one. There are two, and each is a separate Cinnamon extension:
install either or both, and each has its own on/off switch in System
Settings → Extensions.

| Extension | Keys | Stock Cinnamon | With it |
|---|---|---|---|
| **Mac-style App Switching** (`switching`) | **Alt+Tab** | every window, one entry each | every **application**, one entry each (its most recent window). Choosing one brings all of its windows forward, as Cmd+Tab does |
| | **Alt+&#96;** | a switcher popup limited to the current app's windows | **no popup**: goes straight to the current app's next window. Keep tapping to reach each window in turn; Shift+Alt+&#96; goes back. Minimised windows are skipped, as Cmd+&#96; skips them |
| **Mac-style Text Keys** (`text-keys`) | **Alt+Backspace** | depends on the app; deletes a word in a terminal | deletes from the cursor to the **start of the line**, in any app, as Cmd+Backspace does. In a terminal it sends Ctrl+U, which does the same in bash and zsh |

Within each extension, every behaviour can also be turned off separately
(the cog next to its switch): Alt+Tab grouping and instant Alt+&#96; are
independent of each other.

## Install

Both:

```sh
curl -fsSL https://raw.githubusercontent.com/gostega/cinnamon-mac/main/install.sh | bash
```

Just one, by name (`switching` or `text-keys`):

```sh
curl -fsSL https://raw.githubusercontent.com/gostega/cinnamon-mac/main/install.sh | bash -s -- switching
```

Or from a clone. The extensions are symlinked, so `git pull` updates them:

```sh
git clone https://github.com/gostega/cinnamon-mac.git
bash cinnamon-mac/install.sh            # or: install.sh text-keys
```

Either way they are installed for your user only, and work without logging
out. To remove: `bash install.sh --uninstall` (both) or
`bash install.sh --uninstall text-keys` (one).

With [jat](https://github.com/gostega/jat-util):
`jat install mac-like-window-management` (switching) and
`jat install mac-like-text-keys` (text keys).

Needs Cinnamon 6.0 or later on X11; text keys also needs `python3`, which
Cinnamon itself depends on.

## How app switching works

The extension patches Cinnamon's app switcher (`js/ui/appSwitcher/`) while it
is running, and doesn't edit any of Cinnamon's files. Disabling it puts every
patch back, and a Cinnamon upgrade can't overwrite it. It was written against
Cinnamon 6.4. If a later Cinnamon renames the functions it patches, it logs
that to `~/.xsession-errors` and leaves that part of the switcher stock rather
than breaking Alt+Tab.

- **Alt+Tab**: Cinnamon's window list is cut down to the first window of each
  `WM_CLASS`, in most-recently-used order. When you choose an app, its other
  windows on the same workspace are raised first, in their existing order.
- **Alt+&#96;**: the `switch-group` keybinding gets its own handler. That handler
  focuses the next window of the same `WM_CLASS` in creation order, so
  repeated presses visit every window instead of bouncing between the two
  most recent.

It works with every Alt+Tab style Cinnamon offers (icons, thumbnails,
coverflow, timeline). Windows on other workspaces are included only if
Cinnamon's "Alt-Tab switcher shows windows from all workspaces" setting is on.

## How text keys work

Cinnamon can't reach into another app's text, so the extension types for you.
It takes the shortcut, lets go of Alt (the app would otherwise see
Alt+Shift+Home), and sends Shift+Home then Backspace to the focused window,
or Ctrl+U to a terminal. `heldkeys.py` then asks each real keyboard which
modifiers are still down, and the extension presses those back, so holding
Alt and pressing Backspace again deletes the next line, as on a Mac.

Its settings: the shortcut itself; whether a terminal gets Ctrl+U (delete to
line start) or Ctrl+W (delete the previous word, like stock Alt+Backspace);
and which window classes count as terminals (find one with `xprop WM_CLASS`).

**What you give up:** in a terminal, stock Alt+Backspace deletes the previous
word; with this, use Ctrl+W for that, or set terminals to Ctrl+W.
**Limits:** in an editor where Home goes to the first non-blank character
(VS Code, for one), it deletes back to the indent, not column 0. With text
already selected it deletes from the selection's anchor to the line start,
not just the selection.

## Credits

The instant Alt+&#96; idea, cycling an app's windows in a fixed creation order
with no popup, comes from Kevin Navarro's
[cinnamon-group-windows-by-app](https://github.com/kevinnavarroc/cinnamon-group-windows-by-app)
(MIT). This repo shares no code with it: that project replaces Cinnamon's own
system files, where these extensions patch Cinnamon at runtime.

## License

GPL-2.0-or-later, as for Cinnamon itself and the extensions on Cinnamon
Spices. See [LICENSE](LICENSE).
