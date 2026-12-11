# Mac-style App Switching

macOS-style window switching for Cinnamon.

- **Alt+Tab** switches between **applications**, not windows: one entry per
  app, like Cmd+Tab on a Mac. Choosing an app brings all of its windows
  forward.
- **Alt+`** (the backtick key, above Tab) goes straight to the current app's
  next window, with **no popup**, like Cmd+` on a Mac. Keep tapping to visit
  each of its windows in turn; **Shift+Alt+`** goes back. Minimised windows
  are skipped.

Each behaviour can be turned off in the extension's settings. Works with
every Alt+Tab style (icons, thumbnails, coverflow, timeline).

The extension patches Cinnamon's app switcher at runtime and changes no
installed files; disabling it restores stock behaviour. If a future
Cinnamon renames what it patches, it logs that to `~/.xsession-errors` and
leaves that part of the switcher stock.

Requires Cinnamon 6.0 or later on X11.

Source, issues and the companion **Mac-style Text Keys** extension:
https://github.com/gostega/cinnamon-macos

The instant Alt+` idea comes from Kevin Navarro's
cinnamon-group-windows-by-app; this is a separate implementation that
shares no code with it.
