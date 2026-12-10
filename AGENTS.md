# AGENTS.md

`CLAUDE.md` is a symlink to this file.

## What this is

A Cinnamon extension (`mac-switching@gostega/`) that makes window switching
work like macOS: Alt+Tab goes between applications, Alt+&#96; goes straight to the
current app's next window with no popup. `README.md` is the user view.

## Layout

| Path | Holds |
|---|---|
| `mac-switching@gostega/extension.js` | the extension: `init`/`enable`/`disable`, runtime patches to `imports.ui.appSwitcher.appSwitcher`, and the `switch-group` keybinding handler |
| `mac-switching@gostega/settings-schema.json` | the four switches in its settings dialog |
| `install.sh` | per-user install (symlink from a clone, or download when piped from curl), enable, `--uninstall` |
| `test/extension.test.js` | runs `extension.js` in a Node `vm` against stubbed Cinnamon modules |

## Build, test, run

```sh
make test       # JSON + syntax checks, then node --test
make run        # install from this clone and enable it
make uninstall
```

To reload after editing, turn the extension off and on in System Settings,
or restart Cinnamon (Ctrl+Alt+Esc). Its log lines go to `~/.xsession-errors`
and Looking Glass (Alt+F2, `lg`).

## Rules that are easy to get wrong

- **Never edit Cinnamon's own files.** Everything is a runtime patch that
  `disable()` reverses exactly: every replaced function is saved in `orig`
  and put back, and the `switch-group` handlers are reset to
  `Main.wm._startAppSwitcher`. The test `disable restores every patch…`
  guards this.
- **Patch both `getWindowsForBinding` and `AppSwitcher.prototype._init`.**
  Inside `appSwitcher.js` the constructor calls `getWindowsForBinding` by
  bare name, so the module patch alone may not reach it. Grouping is
  idempotent, so doing it twice is safe.
- **Alt+&#96; cycles by `get_stable_sequence()` (creation order), not recency.**
  With recency, repeated presses only alternate between the two most recent
  windows.
- **A missing Cinnamon internal is logged, not fatal.** If a future Cinnamon
  renames what this patches, `enable()` leaves that part stock.
- Tests stub Cinnamon. They prove the logic, not the integration: after
  changing `extension.js`, also try it on a real Cinnamon session.

## Commits

Subject `<scope>: <description>`, completing "applying this commit will …".
Work on a branch and merge to `main` as reviewed PRs. User-visible changes
carry a `Changelog:` trailer (`added`/`changed`/`fixed`/`removed`) in the
final paragraph, with `Co-Authored-By`; every release entry in
`CHANGELOG.md` ends with an `Upgrade:` line.
