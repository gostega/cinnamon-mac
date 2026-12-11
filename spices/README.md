# Cinnamon Spices submission

Each extension is submitted to the official directory
(https://cinnamon-spices.linuxmint.com/extensions) on its own, as a pull
request to `linuxmint/cinnamon-spices-extensions`. Development stays here;
Spices gets a copy.

| Here | In the Spices repo |
|---|---|
| `spices/<uuid>/info.json`, `README.md`, `screenshot.png` | `<uuid>/` |
| `<uuid>/` (the extension itself, with `icon.png`) | `<uuid>/files/<uuid>/` |

`make spices` assembles that layout under `build/spices/`.
`make spices SPICES_REPO=~/path/to/cinnamon-spices-extensions` also copies it
into a clone of the Spices repo and runs its `./validate-spice` on each.

## Before the first submission

1. **Screenshots.** Spices needs `screenshot.png`, "a screenshot of the spice
   in action", taken on a real desktop:
   - switching: the Alt+Tab switcher with several apps, at least one of them
     with more than one window.
   - text-keys: a text field or terminal, before/after, or the settings
     dialog.
   Save as `spices/<uuid>/screenshot.png`.
2. Fork `linuxmint/cinnamon-spices-extensions`, run
   `make spices SPICES_REPO=<fork clone>`, and `./test-spice <uuid>` there
   to install the Spices copy for a final look.
3. **One pull request per extension.** Title format, or the PR is closed:
   `mac-switching@gostega: add Mac-style App Switching` (and likewise for
   `mac-text-keys@gostega`).

## Updates

A change released here goes to Spices as a new PR touching only that
extension, titled `<uuid>: <what it does>`. The UUIDs never change: Spices
identifies an extension by its UUID.

## Checked against the Spices rules (2026-12-11)

- **Patching Cinnamon.** Spices' review guide forbids applets and desklets
  from overriding core Cinnamon behaviour but relaxes this for extensions,
  "as extensions whole purpose is to override core Cinnamon behavior."
  Switching patches at runtime and restores everything on disable, which
  fits.
- **External programs.** Text keys runs its bundled `heldkeys.py` with
  `Gio.Subprocess` from an argument array, asynchronously. Spices asks for
  both. It ships as source; nothing is compiled or downloaded.
- **Settings** use Cinnamon's xlet settings (`settings-schema.json`), as
  required. Nothing writes to the install directory.
- `metadata.json` has no `icon`, `dangerous` or `last-edited` field and is
  plain ASCII; `make build` checks both, and that `icon.png` is square.
