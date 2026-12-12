// Runs extension.js in a Node vm against a stubbed Cinnamon, so the logic
// (what gets typed where, which modifiers come back, setup and teardown) is
// checked without a desktop.
// SPDX-License-Identifier: GPL-2.0-or-later
// Run with: node --test test/*.test.js
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const DIR = path.join(__dirname, '..', 'mac-text-keys@gostega');
const SRC = fs.readFileSync(path.join(DIR, 'extension.js'), 'utf8');
const SCHEMA = JSON.parse(fs.readFileSync(path.join(DIR, 'settings-schema.json'), 'utf8'));
const DEFAULTS = Object.fromEntries(Object.entries(SCHEMA).map(([k, v]) => [k, v.default]));

const KEYS = ['BackSpace', 'Home', 'End', 'Left', 'Right', 'u', 'w', 'Alt_L', 'Alt_R', 'Meta_L', 'Meta_R',
    'Super_L', 'Super_R', 'Control_L', 'Control_R', 'Shift_L', 'Shift_R'];

// helper: what heldkeys.py "prints"; null makes it fail.
function load({ focusClass = 'Brave-browser', settings = {}, helper = '' } = {}) {
    const values = { ...DEFAULTS, ...settings };
    const calls = { typed: [], codes: [], hotkeys: new Map(), errors: [], spawned: [], finalized: 0 };
    const Clutter = {
        KeyState: { PRESSED: 1, RELEASED: 0 },
        InputDeviceType: { KEYBOARD_DEVICE: 'kbd' },
        get_default_backend: () => ({
            get_default_seat: () => ({
                create_virtual_device: () => ({
                    notify_keyval: (t, kv, s) => calls.typed.push(`${KEYS[kv]}${s ? '↓' : '↑'}`),
                    notify_key: (t, code, s) => calls.codes.push(`${code}${s ? '↓' : '↑'}`),
                }),
            }),
        }),
    };
    KEYS.forEach((k, i) => { Clutter['KEY_' + k] = i; });

    let settingCallbacks = {};
    const ctx = vm.createContext({
        imports: {
            gi: {
                Clutter,
                GLib: { get_monotonic_time: () => 0, build_filenamev: p => p.join('/') },
                Gio: {
                    SubprocessFlags: { STDOUT_PIPE: 1, STDERR_SILENCE: 2 },
                    Subprocess: {
                        new: argv => {
                            calls.spawned.push([...argv]); // copied out of the vm realm, for deepEqual
                            const proc = {
                                communicate_utf8_async: (i, c, cb) => cb(proc, 'res'),
                                communicate_utf8_finish: () => [true, helper ?? ''],
                                get_successful: () => helper !== null,
                            };
                            return proc;
                        },
                    },
                },
            },
            ui: {
                main: {
                    keybindingManager: {
                        addHotKey: (name, b, cb) => { calls.hotkeys.set(name, { b, cb }); return true; },
                        removeHotKey: name => calls.hotkeys.delete(name),
                    },
                },
                settings: {
                    ExtensionSettings: function (cfg) {
                        this.bind = (key, prop, cb) => { cfg[prop] = values[key]; if (cb) settingCallbacks[key] = { cfg, prop, cb }; };
                        this.finalize = () => { calls.finalized++; };
                    },
                },
            },
        },
        global: {
            display: { focus_window: focusClass === null ? null : { get_wm_class: () => focusClass } },
            logError: m => calls.errors.push(m),
        },
    });
    vm.runInContext(SRC + '\n;this.__ext = { init, enable, disable, isTerminal, stepsFor };', ctx);
    const ext = ctx.__ext;
    ext.init({ path: '/ext' });
    ext.enable();
    const press = (name = 'delete-line') => calls.hotkeys.get(`mac-text-keys-${name}`).cb(null, null, null, null);
    const changeSetting = (key, value) => {
        const s = settingCallbacks[key];
        s.cfg[s.prop] = value;
        s.cb();
    };
    return { ext, calls, press, changeSetting };
}

const RELEASE_ALL = ['BackSpace↑', 'Alt_L↑', 'Alt_R↑', 'Meta_L↑', 'Meta_R↑', 'Super_L↑',
    'Super_R↑', 'Control_L↑', 'Control_R↑', 'Shift_L↑', 'Shift_R↑'];

test('binds Alt+Backspace by default', () => {
    const { calls } = load();
    assert.deepEqual([...calls.hotkeys.entries()].map(([n, v]) => [n, v.b]),
        [['mac-text-keys-delete-line', '<Alt>BackSpace']]);
});

test('in an app: lets go of everything, then Shift+Home and Backspace', () => {
    const { calls, press } = load({ helper: '' });
    press();
    assert.deepEqual(calls.typed, [...RELEASE_ALL,
        'Shift_L↓', 'Home↓', 'Home↑', 'Shift_L↑', 'BackSpace↓', 'BackSpace↑']);
});

test('presses back only what heldkeys.py says is still held', () => {
    const { calls, press } = load({ helper: '64\n' });
    press();
    assert.deepEqual(calls.codes, ['64↓']);
    assert.equal(calls.spawned[0][2], '/ext/heldkeys.py');
    assert.deepEqual(calls.spawned[0].slice(3), ['Alt_L', 'Alt_R', 'Meta_L', 'Meta_R',
        'Super_L', 'Super_R', 'Control_L', 'Control_R', 'Shift_L', 'Shift_R']);
});

test('presses nothing back when nothing is held, or heldkeys.py fails', () => {
    for (const helper of ['', '\n', null]) {
        const { calls, press } = load({ helper });
        press();
        assert.deepEqual(calls.codes, [], `helper output ${JSON.stringify(helper)}`);
    }
});

test('in a terminal: Ctrl+U, or Ctrl+W when set to delete a word', () => {
    let { calls, press } = load({ focusClass: 'Gnome-terminal' });
    press();
    assert.deepEqual(calls.typed.slice(RELEASE_ALL.length), ['Control_L↓', 'u↓', 'u↑', 'Control_L↑']);
    ({ calls, press } = load({ focusClass: 'kitty', settings: { 'terminal-action': 'word' } }));
    press();
    assert.deepEqual(calls.typed.slice(RELEASE_ALL.length), ['Control_L↓', 'w↓', 'w↑', 'Control_L↑']);
});

test('the default terminal pattern knows the common terminals and not other apps', () => {
    const { ext } = load();
    const p = DEFAULTS['terminal-pattern'];
    for (const cls of ['Gnome-terminal', 'XTerm', 'kitty', 'Alacritty', 'konsole', 'Tilix',
        'com.mitchellh.ghostty', 'org.wezfurlong.wezterm', 'foot', 'Guake', 'kgx',
        'org.gnome.Ptyxis', 'st-256color', 'Xfce4-terminal', 'Mate-terminal', 'Terminator'])
        assert.ok(ext.isTerminal({ get_wm_class: () => cls }, p), cls);
    for (const cls of ['Brave-browser', 'firefox', 'Code', 'Xed', 'Gedit', 'Steam', 'Slack',
        'obsidian', 'libreoffice-writer', 'Nemo'])
        assert.ok(!ext.isTerminal({ get_wm_class: () => cls }, p), cls);
});

test('a broken terminal pattern is logged and treated as no terminal', () => {
    const { calls, press } = load({ focusClass: 'kitty', settings: { 'terminal-pattern': '(' } });
    press();
    assert.ok(calls.typed.includes('Home↓'));
    assert.match(calls.errors[0], /not a valid regular expression/);
});

test('no focused window still types (into whatever has focus)', () => {
    const { calls, press } = load({ focusClass: null });
    press();
    assert.ok(calls.typed.includes('Home↓'));
});

test('changing the shortcut rebinds it; clearing it unbinds', () => {
    const { calls, changeSetting } = load();
    changeSetting('binding', '<Super>BackSpace');
    assert.equal(calls.hotkeys.get('mac-text-keys-delete-line').b, '<Super>BackSpace');
    changeSetting('binding', '');
    assert.equal(calls.hotkeys.size, 0);
});

test('disable removes the shortcut and stops typing', () => {
    const { ext, calls } = load();
    const cb = [...calls.hotkeys.values()][0].cb;
    ext.disable();
    assert.equal(calls.hotkeys.size, 0);
    assert.equal(calls.finalized, 1);
    cb();
    assert.deepEqual(calls.typed, []);
});

// Alt+Left/Right: everything released except the triggering key differs.
const releaseAll = key => [`${key}↑`, ...RELEASE_ALL.slice(1)];
const LINE_HOTKEYS = [
    ['mac-text-keys-delete-line', '<Alt>BackSpace'],
    ['mac-text-keys-line-start', '<Alt>Left'],
    ['mac-text-keys-line-end', '<Alt>Right'],
    ['mac-text-keys-select-to-line-start', '<Alt><Shift>Left'],
    ['mac-text-keys-select-to-line-end', '<Alt><Shift>Right'],
];

test('Alt+Left/Right are off by default, and all four bind when switched on', () => {
    let { calls } = load();
    assert.deepEqual([...calls.hotkeys.keys()], ['mac-text-keys-delete-line']);
    ({ calls } = load({ settings: { 'line-keys': true } }));
    assert.deepEqual([...calls.hotkeys.entries()].map(([n, v]) => [n, v.b]), LINE_HOTKEYS);
});

test('switching line keys off again unbinds them and keeps Alt+Backspace', () => {
    const { calls, changeSetting } = load({ settings: { 'line-keys': true } });
    changeSetting('line-keys', false);
    assert.deepEqual([...calls.hotkeys.keys()], ['mac-text-keys-delete-line']);
});

test('in an app: Alt+Left is Home, Alt+Right is End, with Shift they select', () => {
    const cases = {
        'line-start': ['Home↓', 'Home↑'],
        'line-end': ['End↓', 'End↑'],
        'select-to-line-start': ['Shift_L↓', 'Home↓', 'Home↑', 'Shift_L↑'],
        'select-to-line-end': ['Shift_L↓', 'End↓', 'End↑', 'Shift_L↑'],
    };
    for (const [name, keys] of Object.entries(cases)) {
        const { calls, press } = load({ settings: { 'line-keys': true }, helper: '64' });
        press(name);
        const key = name.endsWith('start') ? 'Left' : 'Right';
        assert.deepEqual(calls.typed, [...releaseAll(key), ...keys], name);
        assert.deepEqual(calls.codes, ['64↓'], `${name} presses Alt back`);
    }
});

test('in a terminal: Home and End, without selecting', () => {
    for (const [name, key] of [['line-start', 'Home'], ['select-to-line-start', 'Home'],
        ['line-end', 'End'], ['select-to-line-end', 'End']]) {
        const { calls, press } = load({ focusClass: 'Gnome-terminal', settings: { 'line-keys': true } });
        press(name);
        assert.deepEqual(calls.typed.slice(RELEASE_ALL.length), [`${key}↓`, `${key}↑`], name);
    }
});

test('disable removes every shortcut, line keys included', () => {
    const { ext, calls } = load({ settings: { 'line-keys': true } });
    ext.disable();
    assert.equal(calls.hotkeys.size, 0);
});
