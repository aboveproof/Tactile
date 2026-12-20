# Tactile Architecture

Tactile separates hardware transport from UI presentation using **Tauri v2** IPC commands.

```
┌──────────────────────────────────────────────────────────┐
│               React + TypeScript Frontend                │
│  Devices · Profiles · Tools (Hz/Switch/eDPI) · Settings  │
│  Main Window (frameless)  +  Tray Flyout (always-on-top) │
└───────────────────────────┬──────────────────────────────┘
                            │ Tauri IPC (invoke / emit)
┌───────────────────────────▼──────────────────────────────┐
│                   Rust Backend (lib.rs)                  │
├──────────────┬───────────────┬──────────────┬────────────┤
│ hid_backend  │ linux_backends│   openrgb    │  profiles  │
│ HID++ 2.0    │ ratbagd +     │ TCP SDK      │ store.json │
│ via hidapi   │ PipeWire/EE   │ :6742        │ + autostart│
└──────────────┴───────────────┴──────────────┴────────────┘
```

## HID++ 2.0 Feature Map (`src-tauri/src/hid_backend.rs`)

Tactile queries the HID++ 2.0 root feature (`0x0000`, function `0x00`) at runtime to resolve device-specific feature indices before sending commands:

| Feature ID | Constant | Function Used | Purpose |
| :--- | :--- | :--- | :--- |
| `0x1000` / `0x1004` | `BATTERY_STATUS` / `UNIFIED_BATTERY` | `0x00` / `0x01` | Wireless charge percentage |
| `0x1B04` | `REPROG_CONTROLS_V4` | `0x03` (`setCidReporting`) | Button remapping and hardware disable |
| `0x2201` | `ADJUSTABLE_DPI` | `0x03` (`setSensorDpi`) | Live sensor DPI updates |
| `0x8060` | `REPORT_RATE` | `0x02` (`setReportRate`) | USB polling interval (1/2/4/8 ms) |
| `0x8071` | `RGB_EFFECTS` | `0x01` (`setClusterEffect`) | Per-zone fixed color & LED off |
| `0x8100` | `ONBOARD_PROFILES` | `0x01` / `0x03` | Onboard vs host mode and active slot (1–5) |

## Configuration Persistence (`src-tauri/src/profiles.rs`)

All profiles, per-device configs, audio presets, tray preferences, and universal settings are stored in a single portable JSON file:
- **Linux:** `~/.config/tactile/store.json`
- **Windows:** `%APPDATA%\tactile\store.json`
- **macOS:** `~/Library/Application Support/tactile/store.json`

You can export and import this file directly from **Settings → Export JSON / Import JSON**.

## Cross-Platform Autostart

Toggling **Launch at System Login** writes the native OS startup entry:
- **Windows:** `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\Tactile`
- **Linux:** `~/.config/autostart/tactile.desktop`
- **macOS:** `~/Library/LaunchAgents/dev.tactile.app.plist`
