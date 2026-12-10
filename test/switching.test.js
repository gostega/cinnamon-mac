// Runs extension.js in a Node vm against a stubbed Cinnamon, so the logic
// (grouping, cycling, raising, restoring) is checked without a desktop.
// SPDX-License-Identifier: GPL-2.0-or-later
// Run with: node --test test/*.test.js
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(
    path.join(__dirname, '..', 'mac-switching@gostega', 'extension.js'), 'utf8');

const DEFAULTS = {
    'group-alt-tab': true,
    'raise-app-windows': true,
    'instant-same-app': true,
    'same-app-skip-minimized': true,
};

let seq = 0;
function win(cls, { time = 0, minimized = false, ws = 'ws0', skip = false } = {}) {
    const w = {
        cls, time, minimized, ws, skip, seq: ++seq, raised: 0,
        get_wm_class: () => w.cls,
        get_user_time: () => w.time,
        get_stable_sequence: () => w.seq,
        is_on_all_workspaces: () => false,
        is_skip_taskbar: () => w.skip,
        raise: () => { w.raised = ++raiseCounter; },
    };
    // Same workspace means same object, as Muffin returns.
    w.get_workspace = () => workspaces[w.ws];
    return w;
}
let raiseCounter = 0;
const workspaces = { ws0: { index: () => 0 }, ws1: { index: () => 1 } };
const binding = name => ({ get_name: () => name });

// Build a fresh extension instance with its own stubs.
function load({ windows = [], focus = null, settings = {} } = {}) {
    const values = { ...DEFAULTS, ...settings };
    const calls = { activated: [], stockSwitcher: [], handlers: {}, logs: [] };

    function origGetWindowsForBinding(b) {
        const name = b.get_name();
        if (name.startsWith('switch-group')) {
            const f = ctx.global.display.focus_window;
            return windows.filter(w => w.get_wm_class() === f.get_wm_class());
        }
        return windows.slice();
    }
    function AppSwitcher() {}
    const origInit = function (b) {
        this._binding = b;
        this._windows = AppSwitcherModule.getWindowsForBinding(b);
        this._currentIndex = Math.max(0, this._windows.indexOf(ctx.global.display.focus_window));
    };
    const origActivate = function () { calls.activated.push(this._windows[this._currentIndex]); };
    AppSwitcher.prototype._init = origInit;
    AppSwitcher.prototype._activateSelected = origActivate;
    const AppSwitcherModule = { getWindowsForBinding: origGetWindowsForBinding, AppSwitcher };

    const ctx = vm.createContext({
        imports: {
            ui: {
                main: {
                    isInteresting: () => true,
                    activateWindow: (w, t, n) => calls.activated.push(w),
                    wm: { _startAppSwitcher: (d, w, b) => calls.stockSwitcher.push(b.get_name()) },
                },
                settings: {
                    ExtensionSettings: function (cfg) {
                        this.bind = (key, prop) => { cfg[prop] = values[key]; };
                        this.finalize = () => {};
                    },
                },
                appSwitcher: { appSwitcher: AppSwitcherModule },
            },
            gi: { Meta: { keybindings_set_custom_handler: (n, fn) => { calls.handlers[n] = fn; } } },
        },
        global: {
            display: { focus_window: focus },
            get_window_actors: () => windows.map(w => ({ get_meta_window: () => w })),
            get_current_time: () => 1,
            log: m => calls.logs.push(m),
        },
    });
    vm.runInContext(SRC, ctx);
    ctx.init({ uuid: 'mac-switching@gostega' });
    return { ctx, calls, AppSwitcherModule, origGetWindowsForBinding, origInit, origActivate };
}

function newSwitcher(env, name) {
    const s = Object.create(env.AppSwitcherModule.AppSwitcher.prototype);
    s._init(binding(name));
    return s;
}

test('groupByApp keeps the first window per class and every class-less window', () => {
    const { ctx } = load();
    const a1 = win('A'), b1 = win('B'), a2 = win('A'), n1 = win(null), n2 = win(null);
    assert.deepEqual(ctx.groupByApp([a1, b1, a2, n1, n2]), [a1, b1, n1, n2]);
});

test('Alt+Tab lists one entry per app; other bindings are untouched', () => {
    const a1 = win('A'), b1 = win('B'), a2 = win('A');
    const env = load({ windows: [a1, b1, a2], focus: a1 });
    env.ctx.enable();
    const m = env.AppSwitcherModule;
    assert.deepEqual(m.getWindowsForBinding(binding('switch-windows')), [a1, b1]);
    assert.deepEqual(m.getWindowsForBinding(binding('switch-windows-backward')), [a1, b1]);
    assert.deepEqual(m.getWindowsForBinding(binding('switch-panels')), [a1, b1, a2]);
});

test('the switcher constructor groups even when it bypasses the module patch', () => {
    const a1 = win('A'), b1 = win('B'), a2 = win('A');
    const env = load({ windows: [a1, b1, a2], focus: b1 });
    env.ctx.enable();
    // Simulate the bare-name call inside appSwitcher.js seeing the original.
    env.AppSwitcherModule.getWindowsForBinding = env.origGetWindowsForBinding;
    const s = newSwitcher(env, 'switch-windows');
    assert.deepEqual(s._windows, [a1, b1]);
    assert.equal(s._currentIndex, 1);
});

test('grouping off leaves Alt+Tab as stock', () => {
    const a1 = win('A'), a2 = win('A');
    const env = load({ windows: [a1, a2], focus: a1, settings: { 'group-alt-tab': false } });
    env.ctx.enable();
    assert.deepEqual(newSwitcher(env, 'switch-windows')._windows, [a1, a2]);
});

test('Alt+` cycles the app in creation order, forwards and back, skipping minimised', () => {
    const a1 = win('A'), a2 = win('A'), am = win('A', { minimized: true }), a3 = win('A'), b1 = win('B');
    const env = load({ windows: [a3, b1, a1, am, a2], focus: a2 });
    env.ctx.enable();
    const fwd = env.calls.handlers['switch-group'];
    const back = env.calls.handlers['switch-group-backward'];
    assert.ok(fwd && back, 'both same-app keybindings get a handler');

    fwd(null, null, binding('switch-group'));
    assert.equal(env.calls.activated.at(-1), a3, 'a2 -> a3 (next by creation, minimised skipped)');
    env.ctx.global.display.focus_window = a3;
    fwd(null, null, binding('switch-group'));
    assert.equal(env.calls.activated.at(-1), a1, 'a3 wraps to a1');
    back(null, null, binding('switch-group-backward'));
    assert.equal(env.calls.activated.at(-1), a2, 'backward from a3 is a2');
    assert.equal(env.calls.stockSwitcher.length, 0, 'no popup');
});

test('Alt+` does nothing for a single window or no focus', () => {
    const a1 = win('A'), b1 = win('B');
    const env = load({ windows: [a1, b1], focus: a1 });
    env.ctx.enable();
    env.calls.handlers['switch-group'](null, null, binding('switch-group'));
    env.ctx.global.display.focus_window = null;
    env.calls.handlers['switch-group'](null, null, binding('switch-group'));
    assert.equal(env.calls.activated.length, 0);
});

test('instant-same-app off hands Alt+` to Cinnamon\'s own popup', () => {
    const env = load({ windows: [win('A'), win('A')], settings: { 'instant-same-app': false } });
    env.ctx.enable();
    env.calls.handlers['switch-group'](null, null, binding('switch-group'));
    assert.deepEqual(env.calls.stockSwitcher, ['switch-group']);
});

test('choosing an app raises its other windows on that workspace, oldest first', () => {
    const target = win('A', { time: 50 });
    const older = win('A', { time: 10 }), newer = win('A', { time: 30 });
    const mini = win('A', { time: 40, minimized: true }), away = win('A', { time: 20, ws: 'ws1' });
    const other = win('B', { time: 60 });
    const env = load({ windows: [other, target, newer, away, older, mini], focus: other });
    env.ctx.enable();
    const s = newSwitcher(env, 'switch-windows');
    s._currentIndex = s._windows.indexOf(target);
    raiseCounter = 0;
    s._activateSelected();
    assert.equal(env.calls.activated.at(-1), target);
    assert.equal(older.raised, 1);
    assert.equal(newer.raised, 2);
    assert.equal(mini.raised + away.raised + other.raised + target.raised, 0);
});

test('disable restores every patch and the stock keybinding handlers', () => {
    const env = load({ windows: [win('A'), win('A')], focus: null });
    env.ctx.enable();
    env.ctx.disable();
    const m = env.AppSwitcherModule;
    assert.equal(m.getWindowsForBinding, env.origGetWindowsForBinding);
    assert.equal(m.AppSwitcher.prototype._init, env.origInit);
    assert.equal(m.AppSwitcher.prototype._activateSelected, env.origActivate);
    env.calls.handlers['switch-group'](null, null, binding('switch-group'));
    assert.deepEqual(env.calls.stockSwitcher, ['switch-group']);
});
