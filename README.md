# cinnamon-macos

Mac-style keyboard shortcuts for Linux Mint and other Cinnamon desktops, for
people whose hands expect a Mac. Two separate Cinnamon extensions, inspired
by macOS:

- **Mac-style App Switching** gives Cinnamon macOS-style window switching:
  Alt+Tab application switching (one entry per app, like Cmd+Tab) and
  Alt+Backtick window switching that moves between windows of the same
  application without a popup (like Cmd+&#96;).
- **Mac-style Text Keys** makes Alt+Backspace delete to the start of the
  line in any app, like Cmd+Backspace, and optionally Alt+Left/Right jump
  to the start/end of the line, like Cmd+Left/Right.

Install either or both. Each has its own on/off switch in System Settings →
Extensions, and each behaviour inside an extension can be turned off on its
own (the cog next to its switch).

## Mac-style App Switching (`switching`)

A Mac-style application switcher for Cinnamon, plus instant cycling through
the current app's windows.

| Keys | Stock Cinnamon | With the extension |
|---|---|---|
| **Alt+Tab** | every window, one entry each | every **application**, one entry each (its most recent window). Choosing an app brings all of its windows forward, as Cmd+Tab does |
| **Alt+&#96;** | a switcher popup limited to the current app's windows | **no popup**: goes straight to the app's next window. Keep tapping to visit each window in turn |
| **Shift+Alt+&#96;** | the same popup, backwards | the previous window of the same app, again with no popup |

- **Group windows by application.** Alt+Tab shows one entry per app instead
  of one per window, so five terminals and three browser windows are two
  entries, not eight.
- **Switch between windows of the same application.** Alt+&#96; (the
  backtick key, above Tab) moves through the current app's windows in a
  fixed order, so repeated presses reach every window rather than bouncing
  between the two most recent.
- **Switch windows without a popup.** Alt+&#96; changes window at once; there
  is no window-selection list to look at. Minimised windows are skipped, as
  Cmd+&#96; skips them.
- Works with every Alt+Tab style Cinnamon offers (icons, thumbnails,
  coverflow, timeline). Windows on other workspaces are included only if
  Cinnamon's "Alt-Tab switcher shows windows from all workspaces" setting
  is on.
- Alt+Tab grouping and instant Alt+&#96; can be turned off separately.

## Mac-style Text Keys (`text-keys`)

| Keys | Stock Cinnamon | With the extension |
|---|---|---|
| **Alt+Backspace** | depends on the app; deletes a word in a terminal | deletes from the cursor to the **start of the line**, in any app, as Cmd+Backspace does |
| **Alt+Left / Alt+Right** (off until you switch it on) | Back / Forward in browsers and file managers | go to the **start / end of the line**, as Cmd+Left/Right do |
| **Alt+Shift+Left / Alt+Shift+Right** (same switch) | nothing in most apps | **select** to the start / end of the line, as Cmd+Shift+Left/Right do |

- **In a terminal** it sends Ctrl+U, which deletes to the start of the line
  in bash and zsh. A setting switches terminals to Ctrl+W (delete the
  previous word, like stock Alt+Backspace) instead. Which windows count as
  terminals is also a setting (find a window's class with `xprop WM_CLASS`).
- **Alt+Left/Right is off by default**, because turning it on takes Alt+Left
  and Alt+Right away from browsers and file managers, where they mean Back
  and Forward. (A Mac doesn't have that clash: it tells a text box from a
  page, and Cinnamon can't see which has focus.) Switch it on in the cog:
  "Alt+Left / Alt+Right go to the start / end of the line". In a terminal
  they send Home and End; with Shift they move without selecting, since a
  shell has no selection.
- **Holding Alt** and pressing the key again repeats it: Backspace deletes
  the next line up, as on a Mac.
- **Limits.** In an editor where Home goes to the first non-blank character
  (VS Code, for one), it deletes back to the indent, not column 0. With text
  already selected it deletes from the selection's anchor to the line
  start, not just the selection. In a terminal you give up stock
  Alt+Backspace's delete-a-word; use Ctrl+W for that, or set terminals to
  Ctrl+W.

## Compatibility

- Cinnamon 6.0 or later (written against 6.4), on **X11**. Cinnamon's
  Wayland session is untested; text keys relies on X11 key handling and
  will not work there.
- Text keys also needs `python3`, which Cinnamon itself depends on.
- App switching patches Cinnamon's switcher while it runs. If a later
  Cinnamon renames the functions it patches, the extension logs that to
  `~/.xsession-errors` and leaves that part of the switcher stock rather than
  breaking Alt+Tab.

## Install

Both:

```sh
curl -fsSL https://raw.githubusercontent.com/gostega/cinnamon-macos/main/install.sh | bash
```

Just one, by name (`switching` or `text-keys`):

```sh
curl -fsSL https://raw.githubusercontent.com/gostega/cinnamon-macos/main/install.sh | bash -s -- switching
```

Or from a clone. The extensions are symlinked, so `git pull` updates them:

```sh
git clone https://github.com/gostega/cinnamon-macos.git
bash cinnamon-macos/install.sh            # or: install.sh text-keys
```

Either way they are installed for your user only and work without logging
out. To remove: `bash install.sh --uninstall` (both) or
`bash install.sh --uninstall text-keys` (one).

With [jat](https://github.com/gostega/jat-util):
`jat install mac-like-window-management` (switching) and
`jat install mac-like-text-keys` (text keys).

## How app switching works

The extension patches Cinnamon's app switcher (`js/ui/appSwitcher/`) at
runtime. It does not modify any of Cinnamon's installed system files.
Disabling it puts every patch back, and a Cinnamon upgrade can't overwrite
it.

- **Alt+Tab**: Cinnamon's window list is cut down to the first window of each
  `WM_CLASS`, in most-recently-used order. When you choose an app, its other
  windows on the same workspace are raised first, in their existing order.
- **Alt+&#96;**: the `switch-group` keybinding gets its own handler. That
  handler focuses the next window of the same `WM_CLASS` in creation order,
  which is what makes repeated presses visit every window.

## How text keys work

Cinnamon can't reach into another app's text, so the extension types for you.
It takes the shortcut, lets go of Alt (the app would otherwise see
Alt+Shift+Home), and sends the stock keys for it to the focused window:
Shift+Home then Backspace to delete, Home or End to move, Shift+Home or
Shift+End to select (Ctrl+U, Home and End in a terminal). Nothing about the
app changes, so it works wherever those stock keys do. `heldkeys.py` then
asks each real keyboard which modifiers are still down, and the extension
presses those back, so holding Alt and pressing the key again repeats it.

## Credits

The instant Alt+&#96; idea, cycling an app's windows in a fixed creation order
with no popup, comes from Kevin Navarro's
[cinnamon-group-windows-by-app](https://github.com/kevinnavarroc/cinnamon-group-windows-by-app)
(MIT). This is a separate implementation and shares no code with it. That
project replaces Cinnamon's own system files; these extensions patch
Cinnamon at runtime instead, so they install per user, switch off cleanly
and survive Cinnamon upgrades.

## License

GPL-2.0-or-later, as for Cinnamon itself and the extensions on Cinnamon
Spices. See [LICENSE](LICENSE).
