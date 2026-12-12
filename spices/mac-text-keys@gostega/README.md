# Mac-style Text Keys

**Alt+Backspace** deletes from the cursor to the **start of the line**, in
any app, like Cmd+Backspace on a Mac. Hold Alt and press Backspace again to
delete the line before it.

- In a terminal it sends **Ctrl+U** (delete to line start in bash and zsh).
  A setting switches terminals to Ctrl+W (delete the previous word, like
  stock Alt+Backspace) instead.
- **Alt+Left / Alt+Right** go to the start / end of the line, and with
  Shift select to it, like Cmd+Left/Right. Off until you switch it on in
  the settings, because it takes Alt+Left/Right (Back / Forward) away from
  browsers and file managers. In a terminal they send Home and End.
- Which windows count as terminals is a setting; find a window's class with
  `xprop WM_CLASS`. The Alt+Backspace shortcut itself is a setting too.

**Limits:** in an editor where Home goes to the first non-blank character
(VS Code, for one) it deletes back to the indent, not column 0. With text
already selected it deletes from the selection's anchor to the line start.

Requires Cinnamon 6.0 or later on X11, and `python3` (a Cinnamon
dependency) for its small helper that reads which modifier keys are held.

Source, issues and the companion **Mac-style App Switching** extension:
https://github.com/gostega/cinnamon-macos
