// Mac-style App Switching for Cinnamon -- github.com/gostega/cinnamon-mac-switching
// SPDX-License-Identifier: GPL-2.0-or-later
//
//   Alt+Tab  -> one entry per application (its most recent window), and
//               choosing an app brings all of its windows forward.
//   Alt+`    -> instantly focuses the next window of the current app, with
//               no popup. Each press goes one further, in a fixed order, so
//               holding Alt and tapping ` walks every window. Shift goes back.
//
// Everything is patched at runtime and put back by disable(): no Cinnamon
// system file is touched, so a Cinnamon upgrade can't overwrite it, and
// turning the extension off restores stock behaviour.
//
// Written against Cinnamon 6.4.10's js/ui/appSwitcher/appSwitcher.js. If a
// Cinnamon release renames getWindowsForBinding or AppSwitcher's _init or
// _activateSelected, enable() logs that and leaves that part of the switcher
// alone rather than breaking Alt+Tab.

const Main = imports.ui.main;
const Meta = imports.gi.Meta;
const Settings = imports.ui.settings;
const AppSwitcherModule = imports.ui.appSwitcher.appSwitcher;

const ALT_TAB = ['switch-windows', 'switch-windows-backward'];
const SAME_APP = ['switch-group', 'switch-group-backward'];

let uuid = null;
let settings = null;
let cfg = {};
let orig = null;

function log_(msg) {
    global.log(`[${uuid}] ${msg}`);
}

function isAltTab(binding) {
    return !!binding && ALT_TAB.includes(binding.get_name());
}

// Keep the first window of each app. The list arrives most-recent-first,
// so that is the window the user last had in front.
function groupByApp(windows) {
    let seen = new Set();
    return windows.filter(w => {
        let key = w.get_wm_class();
        if (!key)
            return true;
        if (seen.has(key))
            return false;
        seen.add(key);
        return true;
    });
}

// Raise the target's sibling windows, oldest first, so they stack in their
// existing order. The switcher then activates the target on top of them.
// Raising changes stacking only, not focus or recency.
function raiseSiblings(target) {
    let cls = target.get_wm_class();
    if (!cls)
        return;
    let ws = target.get_workspace();
    let siblings = global.get_window_actors()
        .map(a => a.get_meta_window())
        .filter(w => w !== target &&
                     w.get_wm_class() === cls &&
                     !w.minimized &&
                     !w.is_skip_taskbar() &&
                     Main.isInteresting(w) &&
                     (w.is_on_all_workspaces() || w.get_workspace() === ws));
    siblings.sort((a, b) => a.get_user_time() - b.get_user_time());
    for (let w of siblings)
        w.raise();
}

function onSameApp(display, window, binding) {
    if (!cfg.instantSameApp) {
        Main.wm._startAppSwitcher(display, window, binding);
        return;
    }

    let focused = global.display.focus_window;
    if (!focused)
        return;

    // Cinnamon's own list for this binding: windows sharing the focused
    // window's wm_class, on this workspace unless "show all workspaces" is on.
    let windows = orig.getWindowsForBinding.call(AppSwitcherModule, binding);
    if (cfg.skipMinimized)
        windows = windows.filter(w => !w.minimized || w === focused);
    if (windows.length < 2)
        return;

    // Creation order, not recency: recency would just bounce between the
    // two most recent windows.
    windows.sort((a, b) => a.get_stable_sequence() - b.get_stable_sequence());
    let step = binding.get_name().endsWith('-backward') ? -1 : 1;
    let i = windows.indexOf(focused);
    let next = windows[(i + step + windows.length) % windows.length];

    let ws = next.get_workspace();
    Main.activateWindow(next, global.get_current_time(),
                        next.is_on_all_workspaces() || !ws ? undefined : ws.index());
}

function restoreSameAppHandlers() {
    for (let name of SAME_APP)
        Meta.keybindings_set_custom_handler(name, (d, w, b) => Main.wm._startAppSwitcher(d, w, b));
}

function init(metadata) {
    uuid = metadata.uuid;
}

function enable() {
    cfg = {};
    settings = new Settings.ExtensionSettings(cfg, uuid);
    settings.bind('group-alt-tab', 'groupAltTab');
    settings.bind('raise-app-windows', 'raiseAppWindows');
    settings.bind('instant-same-app', 'instantSameApp');
    settings.bind('same-app-skip-minimized', 'skipMinimized');

    let proto = AppSwitcherModule.AppSwitcher && AppSwitcherModule.AppSwitcher.prototype;
    orig = {
        getWindowsForBinding: AppSwitcherModule.getWindowsForBinding,
        init: proto && proto._init,
        activateSelected: proto && proto._activateSelected,
    };

    if (typeof orig.getWindowsForBinding !== 'function') {
        log_('getWindowsForBinding not found; Alt+Tab and Alt+` left as stock');
        return;
    }

    // Window list. The window manager checks it before opening the switcher,
    // and the switchers call it again when the workspace changes under them.
    AppSwitcherModule.getWindowsForBinding = function (binding) {
        let windows = orig.getWindowsForBinding.call(this, binding);
        if (cfg.groupAltTab && isAltTab(binding))
            windows = groupByApp(windows);
        return windows;
    };

    if (typeof orig.init === 'function') {
        // The switcher's constructor calls getWindowsForBinding by bare name
        // inside its own module. Group again here so this works whether or not
        // that call sees the patch above (grouping twice changes nothing).
        proto._init = function (binding) {
            orig.init.apply(this, arguments);
            if (cfg.groupAltTab && isAltTab(binding) && this._windows) {
                let grouped = groupByApp(this._windows);
                if (grouped.length !== this._windows.length) {
                    this._windows = grouped;
                    this._currentIndex = Math.max(0, grouped.indexOf(global.display.focus_window));
                }
            }
        };
    } else {
        log_('AppSwitcher._init not found; Alt+Tab grouping relies on getWindowsForBinding alone');
    }

    if (typeof orig.activateSelected === 'function') {
        proto._activateSelected = function () {
            if (cfg.groupAltTab && cfg.raiseAppWindows && isAltTab(this._binding) && this._windows) {
                let target = this._windows[this._currentIndex];
                if (target)
                    raiseSiblings(target);
            }
            return orig.activateSelected.apply(this, arguments);
        };
    } else {
        log_('AppSwitcher._activateSelected not found; app windows are not raised together');
    }

    for (let name of SAME_APP)
        Meta.keybindings_set_custom_handler(name, onSameApp);
}

function disable() {
    if (orig) {
        if (orig.getWindowsForBinding)
            AppSwitcherModule.getWindowsForBinding = orig.getWindowsForBinding;
        let proto = AppSwitcherModule.AppSwitcher && AppSwitcherModule.AppSwitcher.prototype;
        if (proto && orig.init)
            proto._init = orig.init;
        if (proto && orig.activateSelected)
            proto._activateSelected = orig.activateSelected;
        restoreSameAppHandlers();
        orig = null;
    }
    if (settings) {
        settings.finalize();
        settings = null;
    }
}
