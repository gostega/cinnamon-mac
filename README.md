# cinnamon-mac-switching

A Cinnamon extension that switches between windows the way macOS does.

| Keys | Stock Cinnamon | With this extension |
|---|---|---|
| **Alt+Tab** | every window, one entry each | every **application**, one entry each (its most recent window). Choosing one brings all of its windows forward, as Cmd+Tab does |
| **Alt+&#96;** | a switcher popup limited to the current app's windows | **no popup**: goes straight to the current app's next window. Keep tapping to reach each window in turn; Shift+Alt+&#96; goes back. Minimised windows are skipped, as Cmd+&#96; skips them |

You can turn each behaviour off in System Settings → Extensions → Mac-style
App Switching (the cog).

## Install

```sh
curl -fsSL https://raw.githubusercontent.com/gostega/cinnamon-mac-switching/main/install.sh | bash
```

Or from a clone. The extension is symlinked, so `git pull` updates it:

```sh
git clone https://github.com/gostega/cinnamon-mac-switching.git
bash cinnamon-mac-switching/install.sh
```

Either way it is installed for your user only, and works without logging out.
To remove it, run `bash install.sh --uninstall`.

With [jat](https://github.com/gostega/jat-util), use
`jat install mac-like-window-management`.

## How it works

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

## License

GPL-2.0-or-later, as for Cinnamon itself and the extensions on Cinnamon
Spices. See [LICENSE](LICENSE).
