// Mac-style Text Keys for Cinnamon -- github.com/gostega/cinnamon-macos
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Alt+Backspace deletes from the cursor to the start of the line in any
// app, as Cmd+Backspace does on a Mac.
//
// Cinnamon cannot edit another app's text, so the extension types it: it
// grabs the shortcut, lets go of Alt, then sends Shift+Home and Backspace to
// the focused window (in a terminal, Ctrl+U, which readline and most shells
// read as "delete to line start"). Letting go of Alt is necessary, since the
// app would otherwise see Alt+Shift+Home. Afterwards heldkeys.py says which
// modifiers are still physically held, and those are pressed back, so holding
// Alt and pressing Backspace again deletes the next line, as on a Mac.

const Clutter = imports.gi.Clutter;
const Gio = imports.gi.Gio;
const GLib = imports.gi.GLib;
const Main = imports.ui.main;
const Settings = imports.ui.settings;

const UUID = 'mac-text-keys@gostega';
const HOTKEY = 'mac-text-keys-delete-line';

// Any of these may be part of the shortcut, so all are let go before typing
// and the physically held ones are pressed back afterwards.
const MODIFIERS = ['Alt_L', 'Alt_R', 'Meta_L', 'Meta_R', 'Super_L', 'Super_R',
    'Control_L', 'Control_R', 'Shift_L', 'Shift_R'];

// What each terminal setting sends: Ctrl+U deletes to the line start,
// Ctrl+W deletes the word before the cursor (stock Alt+Backspace in bash).
const TERMINAL_KEYS = { line: 'u', word: 'w' };

let extensionPath = null;
let settings = null;
let cfg = {};
let keyboard = null;

function isTerminal(window, pattern) {
    if (!window || !pattern)
        return false;
    let cls = window.get_wm_class() || '';
    try {
        return new RegExp(pattern, 'i').test(cls);
    } catch (e) {
        global.logError(`${UUID}: terminal pattern ${JSON.stringify(pattern)} is not a valid regular expression`);
        return false;
    }
}

// The keys to type, as [keyval name, pressed] steps, for this window.
function deletionSteps(terminal, terminalAction) {
    if (terminal) {
        let key = TERMINAL_KEYS[terminalAction] || TERMINAL_KEYS.line;
        return [['Control_L', true], [key, true], [key, false], ['Control_L', false]];
    }
    return [['Shift_L', true], ['Home', true], ['Home', false], ['Shift_L', false],
        ['BackSpace', true], ['BackSpace', false]];
}

function keyval(name) {
    let v = Clutter['KEY_' + name];
    if (v === undefined)
        throw new Error(`no keyval ${name}`);
    return v;
}

function send(name, pressed) {
    keyboard.notify_keyval(GLib.get_monotonic_time(), keyval(name),
        pressed ? Clutter.KeyState.PRESSED : Clutter.KeyState.RELEASED);
}

// Press back the modifiers the person is still holding. heldkeys.py reads
// each real keyboard, so a modifier let go of in the meantime stays up.
function restoreHeldModifiers() {
    let argv = ['python3', '-I', GLib.build_filenamev([extensionPath, 'heldkeys.py']), ...MODIFIERS];
    let proc;
    try {
        proc = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
    } catch (e) {
        global.logError(`${UUID}: cannot run heldkeys.py: ${e.message}`);
        return;
    }
    proc.communicate_utf8_async(null, null, (p, res) => {
        try {
            let [, out] = p.communicate_utf8_finish(res);
            if (!p.get_successful() || !keyboard)
                return;
            for (let code of (out || '').trim().split(/\s+/).filter(Boolean))
                keyboard.notify_key(GLib.get_monotonic_time(), Number(code), Clutter.KeyState.PRESSED);
        } catch (e) {
            global.logError(`${UUID}: restoring modifiers failed: ${e.message}`);
        }
    });
}

function onDeleteLine() {
    if (!keyboard)
        return;
    let window = global.display.focus_window;
    let terminal = isTerminal(window, cfg.terminalPattern);

    // Releasing Backspace first ends the keyboard grab the shortcut started,
    // so what follows reaches the app and not Cinnamon.
    send('BackSpace', false);
    for (let m of MODIFIERS)
        send(m, false);
    for (let [name, pressed] of deletionSteps(terminal, cfg.terminalAction))
        send(name, pressed);
    restoreHeldModifiers();
}

function bindHotkey() {
    Main.keybindingManager.removeHotKey(HOTKEY);
    if (cfg.binding && !Main.keybindingManager.addHotKey(HOTKEY, cfg.binding, onDeleteLine))
        global.logError(`${UUID}: could not bind ${cfg.binding}; another shortcut may be using it`);
}

function init(metadata) {
    extensionPath = metadata.path;
}

function enable() {
    cfg = {};
    settings = new Settings.ExtensionSettings(cfg, UUID);
    settings.bind('binding', 'binding', bindHotkey);
    settings.bind('terminal-action', 'terminalAction');
    settings.bind('terminal-pattern', 'terminalPattern');
    keyboard = Clutter.get_default_backend().get_default_seat()
        .create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    bindHotkey();
}

function disable() {
    Main.keybindingManager.removeHotKey(HOTKEY);
    keyboard = null;
    if (settings) {
        settings.finalize();
        settings = null;
    }
}
