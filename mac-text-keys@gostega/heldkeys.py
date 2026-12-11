#!/usr/bin/env python3
# Mac-style Text Keys for Cinnamon -- github.com/gostega/cinnamon-macos
# SPDX-License-Identifier: GPL-2.0-or-later
#
# Print the X keycodes of the named keys that are physically held right now,
# one line, space separated: e.g. `heldkeys.py Alt_L Alt_R` prints "64" while
# the left Alt is down.
#
# "Physically" is the point. The extension releases Alt with a synthetic
# (XTEST) event before typing, which clears Alt on the X server's combined
# keyboard while the finger is still on it. Each real keyboard keeps its own
# key state, so this asks those, skips the XTEST one, and the extension
# presses back only the keys still really held. Asking the combined keyboard
# instead would re-press Alt after a quick tap and leave it stuck.
#
# Uses ctypes against libX11/libXi, which every X11 desktop has, so it needs
# no Python packages. Exits 1 when it cannot tell (no display, no libraries).
# --xtest also counts the synthetic keyboard; tests use it, since they can
# only hold keys down synthetically.
import ctypes
import sys

KEY_CLASS = 0
IS_X_EXTENSION_KEYBOARD = 3


class DeviceInfo(ctypes.Structure):
    _fields_ = [("id", ctypes.c_ulong), ("type", ctypes.c_ulong),
                ("name", ctypes.c_char_p), ("num_classes", ctypes.c_int),
                ("use", ctypes.c_int), ("inputclassinfo", ctypes.c_void_p)]


class DeviceState(ctypes.Structure):
    _fields_ = [("device_id", ctypes.c_ulong), ("num_classes", ctypes.c_int),
                ("data", ctypes.c_void_p)]


class KeyState(ctypes.Structure):
    _fields_ = [("cls", ctypes.c_ubyte), ("length", ctypes.c_ubyte),
                ("num_keys", ctypes.c_short), ("keys", ctypes.c_ubyte * 32)]


def held_keycodes(names, xtest=False):
    try:
        x = ctypes.cdll.LoadLibrary("libX11.so.6")
        xi = ctypes.cdll.LoadLibrary("libXi.so.6")
    except OSError:
        return None
    x.XOpenDisplay.restype = ctypes.c_void_p
    x.XOpenDisplay.argtypes = [ctypes.c_char_p]
    x.XCloseDisplay.argtypes = [ctypes.c_void_p]
    x.XStringToKeysym.restype = ctypes.c_ulong
    x.XStringToKeysym.argtypes = [ctypes.c_char_p]
    x.XkbKeycodeToKeysym.restype = ctypes.c_ulong
    x.XkbKeycodeToKeysym.argtypes = [ctypes.c_void_p, ctypes.c_ubyte, ctypes.c_int, ctypes.c_int]
    x.XFree.argtypes = [ctypes.c_void_p]
    xi.XListInputDevices.restype = ctypes.POINTER(DeviceInfo)
    xi.XListInputDevices.argtypes = [ctypes.c_void_p, ctypes.POINTER(ctypes.c_int)]
    xi.XFreeDeviceList.argtypes = [ctypes.POINTER(DeviceInfo)]
    xi.XOpenDevice.restype = ctypes.c_void_p
    xi.XOpenDevice.argtypes = [ctypes.c_void_p, ctypes.c_ulong]
    xi.XCloseDevice.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
    xi.XQueryDeviceState.restype = ctypes.POINTER(DeviceState)
    xi.XQueryDeviceState.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
    xi.XFreeDeviceState.argtypes = [ctypes.POINTER(DeviceState)]

    dpy = x.XOpenDisplay(None)
    if not dpy:
        return None
    wanted = {x.XStringToKeysym(n.encode()) for n in names} - {0}
    down = set()
    count = ctypes.c_int()
    devices = xi.XListInputDevices(dpy, ctypes.byref(count))
    for i in range(count.value if devices else 0):
        info = devices[i]
        if info.use != IS_X_EXTENSION_KEYBOARD or (not xtest and b"XTEST" in (info.name or b"")):
            continue
        dev = xi.XOpenDevice(dpy, info.id)
        if not dev:
            continue
        state = xi.XQueryDeviceState(dpy, dev)
        if state:
            ptr = state.contents.data
            for _ in range(state.contents.num_classes):
                ks = KeyState.from_address(ptr)
                if ks.cls == KEY_CLASS:
                    for code in range(min(ks.num_keys, 256)):
                        if ks.keys[code // 8] >> (code % 8) & 1:
                            down.add(code)
                if ks.length == 0:
                    break
                ptr += ks.length
            xi.XFreeDeviceState(state)
        xi.XCloseDevice(dpy, dev)
    if devices:
        xi.XFreeDeviceList(devices)
    held = sorted(c for c in down if 8 <= c <= 255 and x.XkbKeycodeToKeysym(dpy, c, 0, 0) in wanted)
    x.XCloseDisplay(dpy)
    return held


if __name__ == "__main__":
    args = sys.argv[1:]
    codes = held_keycodes([a for a in args if a != "--xtest"], xtest="--xtest" in args)
    if codes is None:
        sys.exit(1)
    print(" ".join(map(str, codes)))
