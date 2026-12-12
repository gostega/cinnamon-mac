# Changelog

All notable changes, newest first. Each entry says what an upgrade needs.

## Unreleased

### Added
- **Text keys**: Alt+Left / Alt+Right go to the start / end of the line in
  any app, and with Shift select to it, like Cmd+Left/Right on a Mac. Off
  until switched on in its settings, since it takes Alt+Left/Right (Back /
  Forward) from browsers and file managers. In a terminal they send Home and
  End.
- **Text keys** (`mac-text-keys@gostega`), a second, separate extension:
  Alt+Backspace deletes from the cursor to the start of the line in any app.
  In a terminal it sends Ctrl+U (or Ctrl+W, by setting). Its settings hold
  the shortcut, the terminal action and which windows count as terminals.
- **App switching** (`mac-switching@gostega`): Alt+Tab lists applications,
  not windows, and choosing one brings all its windows forward.
- Alt+&#96; switches straight to the current app's next window, with no popup,
  in a fixed order; Shift+Alt+&#96; goes back; minimised windows are skipped.
- Settings to turn each behaviour off.
- Each extension has an icon, shown in System Settings → Extensions.
- `make spices` packages each extension for the Cinnamon Spices directory
  (`spices/README.md`); `make build` checks the metadata rules Spices enforces.
- `install.sh` installs both extensions, or the ones named (`switching`,
  `text-keys`), from a clone (symlinked) or via `curl | bash`;
  `--uninstall` takes the same names.

### Changed
- The repo is now `gostega/cinnamon-macos` (was `cinnamon-mac`, and before
  that `cinnamon-mac-switching`); GitHub redirects the old names.
- The README explains each extension on its own, with a compatibility
  section, in the words people search for.

Upgrade: nothing to do
