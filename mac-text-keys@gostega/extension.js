// Mac-style Text Keys for Cinnamon -- github.com/gostega/cinnamon-macos
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Mac text shortcuts in any app, with Alt where the Mac has Cmd:
//   Alt+Backspace            delete to the start of the line (Cmd+Backspace)
//   Alt+Left / Alt+Right     go to the start / end of the line (Cmd+Left/Right),
//   with Shift               selecting as it goes; off until switched on, since
//                            it takes Alt+Left/Right (Back/Forward) from browsers
//
// Cinnamon cannot edit another app's text, so the extension types it: it
// grabs the shortcut, lets go of Alt, then sends the stock keys for it to the
// focused window (Shift+Home and Backspace; Home; Shift+End...), or in a
// terminal what a shell understands (Ctrl+U to delete; Home and End without
// selecting). Letting go of Alt is necessary, since the app would otherwise
// see Alt+Home. Afterwards heldkeys.py says which modifiers are still
// physically held, and those are pressed back, so holding Alt and pressing
// the key again repeats it, as on a Mac.

const Clutter = imports.gi.Clutter;
const Gio = imports.gi.Gio;
const GLib = imports.gi.GLib;
const Main = imports.ui.main;
const Settings = imports.ui.settings;

const UUID = 'mac-text-keys@gostega';

// Any of these may be part of the shortcut, so all are let go before typing
// and the physically held ones are pressed back afterwards.
const MODIFIERS = ['Alt_L', 'Alt_R', 'Meta_L', 'Meta_R', 'Super_L', 'Super_R',
    'Control_L', 'Control_R', 'Shift_L', 'Shift_R'];

// What each terminal setting sends: Ctrl+U deletes to the line start,
// Ctrl+W deletes the word before the cursor (stock Alt+Backspace in bash).
const TERMINAL_KEYS = { line: 'u', word: 'w' };

// [keyval name, pressed] steps for a tap, and for a tap with a modifier held.
const tap = key => [[key, true], [key, false]];
const withKey = (mod, key) => [[mod, true], ...tap(key), [mod, false]];

// Every shortcut: what triggers it (a fixed binding, or the setting holding
// one), the switch that turns it on, and what it types. `key` is the
// triggering key, released first to end the shortcut's keyboard grab.
// A shell has no selection, so the Shift forms move without selecting there.
const ACTIONS = [
    {
        name: 'delete-line', bindingSetting: 'binding', key: 'BackSpace',
        app: () => [...withKey('Shift_L', 'Home'), ...tap('BackSpace')],
        terminal: c => withKey('Control_L', TERMINAL_KEYS[c.terminalAction] || TERMINAL_KEYS.line),
    },
    {
        name: 'line-start', binding: '<Alt>Left', key: 'Left', switch: 'lineKeys',
        app: () => tap('Home'), terminal: () => tap('Home'),
    },
    {
        name: 'line-end', binding: '<Alt>Right', key: 'Right', switch: 'lineKeys',
        app: () => tap('End'), terminal: () => tap('End'),
    },
    {
        name: 'select-to-line-start', binding: '<Alt><Shift>Left', key: 'Left', switch: 'lineKeys',
        app: () => withKey('Shift_L', 'Home'), terminal: () => tap('Home'),
    },
    {
        name: 'select-to-line-end', binding: '<Alt><Shift>Right', key: 'Right', switch: 'lineKeys',
        app: () => withKey('Shift_L', 'End'), terminal: () => tap('End'),
    },
];
const hotkeyName = action => `mac-text-keys-${action.name}`;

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
function stepsFor(action, terminal, config) {
    return terminal ? action.terminal(config) : action.app(config);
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

function run(action) {
    if (!keyboard)
        return;
    let window = global.display.focus_window;
    let terminal = isTerminal(window, cfg.terminalPattern);

    // Releasing the triggering key first ends the keyboard grab the shortcut
    // started, so what follows reaches the app and not Cinnamon.
    send(action.key, false);
    for (let m of MODIFIERS)
        send(m, false);
    for (let [name, pressed] of stepsFor(action, terminal, cfg))
        send(name, pressed);
    restoreHeldModifiers();
}

// (Re)bind every shortcut from the current settings; called on enable and
// whenever the shortcut or a switch changes.
function bindHotkeys() {
    for (let action of ACTIONS) {
        let name = hotkeyName(action);
        Main.keybindingManager.removeHotKey(name);
        let binding = action.bindingSetting ? cfg[action.bindingSetting] : action.binding;
        if (!binding || (action.switch && !cfg[action.switch]))
            continue;
        if (!Main.keybindingManager.addHotKey(name, binding, () => run(action)))
            global.logError(`${UUID}: could not bind ${binding}; another shortcut may be using it`);
    }
}

function unbindHotkeys() {
    for (let action of ACTIONS)
        Main.keybindingManager.removeHotKey(hotkeyName(action));
}

function init(metadata) {
    extensionPath = metadata.path;
}

function enable() {
    cfg = {};
    settings = new Settings.ExtensionSettings(cfg, UUID);
    settings.bind('binding', 'binding', bindHotkeys);
    settings.bind('line-keys', 'lineKeys', bindHotkeys);
    settings.bind('terminal-action', 'terminalAction');
    settings.bind('terminal-pattern', 'terminalPattern');
    keyboard = Clutter.get_default_backend().get_default_seat()
        .create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    bindHotkeys();
}

function disable() {
    unbindHotkeys();
    keyboard = null;
    if (settings) {
        settings.finalize();
        settings = null;
    }
}
