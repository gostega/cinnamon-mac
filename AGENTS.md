# AGENTS.md

`CLAUDE.md` is a symlink to this file.

## What this is

Cinnamon extensions that make the desktop behave like a Mac. Each lives in
its own `<uuid>/` directory and is a **separate extension** that can be
installed, enabled and disabled without the other; keep it that way (no
shared code between the directories, no extension that assumes the other is
on). `README.md` is the user view.

| Extension | Does |
|---|---|
| `mac-switching@gostega/` | Alt+Tab by application; Alt+&#96; goes straight to the app's next window, no popup |
| `mac-text-keys@gostega/` | Alt+Backspace deletes to the start of the line in any app (Ctrl+U in a terminal); opt-in Alt+Left/Right to line start/end |

A new Mac-style behaviour goes in as a new `<name>@gostega/` directory, a
name in `install.sh`'s `UUIDS`, and its uuid in the Makefile.

## Layout

| Path | Holds |
|---|---|
| `mac-switching@gostega/extension.js` | runtime patches to `imports.ui.appSwitcher.appSwitcher`, and the `switch-group` keybinding handler |
| `mac-text-keys@gostega/extension.js` | the `ACTIONS` table (each shortcut, the switch that enables it, what it types in an app and in a terminal), and the virtual keyboard that types it |
| `mac-text-keys@gostega/heldkeys.py` | prints which named keys are physically held, per real keyboard (ctypes against libX11/libXi, no packages) |
| `*/settings-schema.json` | each extension's settings dialog |
| `*/icon.png` | each extension's icon (square; Cinnamon's Extensions list and Spices show it) |
| `spices/<uuid>/` | what Cinnamon Spices needs beside the extension: `info.json`, its own `README.md`, `screenshot.png`. `make spices` assembles the Spices layout; `spices/README.md` is the submission procedure |
| `install.sh` | per-user install of named extensions (symlink from a clone, or download when piped from curl), enable, `--uninstall` |
| `test/switching.test.js`, `test/text-keys.test.js` | run each `extension.js` in a Node `vm` against stubbed Cinnamon modules |

## Build, test, run

```sh
make test       # JSON + syntax checks, then node --test
make run        # install both from this clone and enable them
bash install.sh text-keys    # just one
make uninstall
```

To reload after editing, turn the extension off and on in System Settings,
or restart Cinnamon (Ctrl+Alt+Esc). Log lines go to `~/.xsession-errors` and
Looking Glass (Alt+F2, `lg`).

## Rules that are easy to get wrong

Both:

- **Never edit Cinnamon's own files.** Everything is a runtime change that
  `disable()` reverses exactly.
- Tests stub Cinnamon. They prove the logic, not the integration: after
  changing an `extension.js`, also try it on a real Cinnamon session.

Switching:

- **Patch both `getWindowsForBinding` and `AppSwitcher.prototype._init`.**
  Inside `appSwitcher.js` the constructor calls `getWindowsForBinding` by
  bare name, so the module patch alone may not reach it. Grouping is
  idempotent, so doing it twice is safe.
- **Alt+&#96; cycles by `get_stable_sequence()` (creation order), not recency.**
  With recency, repeated presses only alternate between the two most recent
  windows.
- **`disable()` resets the `switch-group` handlers to
  `Main.wm._startAppSwitcher`**, and puts back every function saved in
  `orig`. The test `disable restores every patch…` guards this.
- **A missing Cinnamon internal is logged, not fatal.** If a future Cinnamon
  renames what this patches, `enable()` leaves that part stock.

- **Keep both extensions acceptable to Cinnamon Spices** (`spices/README.md`):
  ASCII-only `metadata.json` with no `icon`/`dangerous`/`last-edited`, a
  square `icon.png`, external programs only via `Gio.Subprocess` argv arrays
  and async, settings only through `settings-schema.json`. `make build`
  checks the mechanical part. **Never change a UUID**: Spices keys on it.

Text keys:

- **A new shortcut is a row in `ACTIONS`.** Give it the triggering `key`
  (released first, see below) and, if it takes a key an app already uses,
  a `switch` in `settings-schema.json` that defaults to off. Alt+Left/Right
  default off because browsers and file managers use them for Back/Forward.

- **Release the triggering key before typing anything.** The shortcut's passive grab
  stays active until Backspace is released, and while it is, synthetic keys
  go to Cinnamon instead of the app. Sending the release first ends it.
- **Let go of the modifiers, then press back only the physically held ones.**
  Releasing Alt through XTEST clears it on the X server's combined keyboard
  even though the finger is still on it. Re-pressing from a remembered list
  sticks Alt down when the person let go in the meantime (or held the other
  Alt). So `heldkeys.py` asks each real keyboard, skipping the XTEST one.
- **`notify_key` takes the X keycode** on Cinnamon's X11 backend (64 for
  Alt_L), not the evdev code. `heldkeys.py` prints X keycodes for that reason.
- After a live test, check that no key is left down on the X server
  (`XQueryKeymap`); `global.get_pointer()` in Cinnamon can report stale
  modifiers and is not evidence either way.

## Commits

Subject `<scope>: <description>`, completing "applying this commit will …";
the scope is usually `switching`, `text-keys`, `install` or `docs`. Work on a
branch and merge to `main` as reviewed PRs. User-visible changes carry a
`Changelog:` trailer (`added`/`changed`/`fixed`/`removed`) in the final
paragraph, with `Co-Authored-By`; every release entry in `CHANGELOG.md` ends
with an `Upgrade:` line.
