<div align="center">

<img src="src-tauri/icons/icon.png" alt="Tactile logo" width="88" height="88" />

<h1>Tactile</h1>

<p>
  <strong>Open-source control hub for gaming mice, keyboards, and headsets on Windows, Linux, and macOS.</strong><br />
  No account, no telemetry, one small native app.
</p>

<p>
  <a href="https://github.com/aboveproof/Tactile/actions"><img src="https://img.shields.io/github/actions/workflow/status/aboveproof/Tactile/ci.yml?style=flat-square&color=161619&labelColor=0b0b0c&label=build" alt="Build status" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-E61919?style=flat-square&labelColor=0b0b0c" alt="GPL-3.0 license" /></a>
  <img src="https://img.shields.io/badge/platform-Linux%20%7C%20Windows%20%7C%20macOS-ececef?style=flat-square&labelColor=0b0b0c" alt="Platforms" />
  <img src="https://img.shields.io/badge/stack-Rust%20%2B%20Tauri%20v2%20%2B%20React-161619?style=flat-square&labelColor=0b0b0c" alt="Stack" />
</p>

<p>
  <a href="https://github.com/aboveproof/Tactile/releases/latest">
    <img src="https://img.shields.io/badge/Download-Windows%20.exe%20%7C%20Linux%20.AppImage%20%7C%20macOS%20.dmg-E61919?style=for-the-badge" alt="Download Tactile" />
  </a>
</p>

<p>
  <a href="#download">Download</a> &nbsp;&middot;&nbsp;
  <a href="#what-works-today">What works today</a> &nbsp;&middot;&nbsp;
  <a href="#build-from-source">Build from source</a> &nbsp;&middot;&nbsp;
  <a href="docs/LINUX_SETUP.md">Linux setup</a> &nbsp;&middot;&nbsp;
  <a href="docs/ARCHITECTURE.md">Architecture</a> &nbsp;&middot;&nbsp;
  <a href="docs/SUPPORTED_DEVICES.md">Supported devices</a>
</p>

</div>

---

<div align="center">
  <img src="docs/screenshots/devices.png" alt="Tactile device list" width="100%" />
  <br /><br />
  <table>
    <tr>
      <td width="50%"><img src="docs/screenshots/assignments.png" alt="G502 HERO button assignments" width="100%" /></td>
      <td width="50%"><img src="docs/screenshots/tools.png" alt="Polling rate, switch, and eDPI tools" width="100%" /></td>
    </tr>
  </table>
</div>

---

## Download

GitHub Actions builds installers on every push and publishes them on the [Releases page](https://github.com/aboveproof/Tactile/releases/latest).

| Platform | File | Note |
| :--- | :--- | :--- |
| Windows x64 | `Tactile_*_x64-setup.exe`, `.msi` | Close Logitech G HUB first if you want Tactile to own HID++ writes. |
| Linux x64 | `Tactile_*_amd64.AppImage`, `.deb` | Install [`linux/99-tactile.rules`](linux/99-tactile.rules) once for USB access without root. |
| macOS | `Tactile_*.dmg` | Drag `Tactile.app` into Applications. |

## What works today

Tactile talks to hardware over USB HID, TCP, and Linux daemons. This table lists what writes to hardware and what stays local.

| Area | Status |
| :--- | :--- |
| Logitech mice: DPI, polling rate, button disable and remap, onboard mode, RGB | Live over HID++ 2.0. Tested on a G502 HERO. |
| Razer mice: DPI, polling rate, static Chroma RGB, wireless battery | Live over native OpenRazer 90-byte USB HID on Windows, Linux, and macOS. |
| SteelSeries mice: DPI, polling rate, static RGB | Live over native Rivalcfg USB HID on Windows, Linux, and macOS. |
| Corsair Void Elite Wireless headset: battery %, charging state, mic boom state, sidetone, earcup LEDs, voice prompts | Live over Corsair USB HID (`1B1C:0A50`/`0A51`). Tested on a Void Elite Wireless. |
| Glorious, Corsair, ASUS ROG, Roccat, and other mice | Live DPI, polling rate, and LED writes on Linux through `libratbag` (`ratbagctl`). Detected and profile-saved on Windows and macOS. |
| Webcams and capture devices (no vendor software needed) | Live UVC video preview, resolution switcher, brightness, contrast, saturation, zoom, mirror/flip, framing grid, and PNG snapshot. |
| Keyboards (gaming, custom QMK/VIA, and office USB) | Live visual key-switch and NKRO rollover tester plus OpenRGB lighting sync. |
| Controllers and gamepads (Xbox, DualSense, Switch Pro, 8BitDo, generic) | Live dual-stick drift and circularity radar, adjustable deadzone ring, trigger pressure meters, 16-button matrix, and dual-rumble motor test. |
| OpenRGB bridge | Live controller discovery, per-device color control, and full-rig color sync over the OpenRGB TCP SDK. |
| Game and app auto-profile switching | Live on Windows (Win32 foreground process) and Linux (Hyprland and X11). Matches `Process Match` in Profiles. |
| Macro recorder and sequencer | Live keystroke capture with millisecond delays, playback modes (`once`, `repeat`, `toggle`), and mouse button bindings. |
| Cloud profile sync | Live zero-account sync through your own private GitHub Gist. Your token stays in memory and never touches disk. |
| Polling rate tester, switch bounce tester, eDPI converter | Live, no hardware access needed. |
| System tray flyout, launch at login, one-click in-app auto-updater | Live on Windows, Linux, and macOS. Downloads and launches verified GitHub Releases installers with progress tracking. |
| Headset 5-band EQ, noise gate, and virtual surround | Live on Linux through PipeWire and EasyEffects. Saved to profile on Windows and macOS. |

Corsair hardware EQ curves and Windows-only Razer/SteelSeries USB writes need vendor-specific USB packet captures. Pull requests that add vendor HID protocols are welcome.

## Build from source

Requirements: Node.js 20, pnpm, and the Rust toolchain. On Debian or Ubuntu, install the Tauri libraries first:

```bash
sudo apt install libwebkit2gtk-4.1-dev libudev-dev libhidapi-dev libappindicator3-dev librsvg2-dev patchelf
```

```bash
git clone https://github.com/aboveproof/Tactile.git
cd Tactile
pnpm install
pnpm tauri dev
```

Build an installer with `pnpm tauri build`. Output lands in `src-tauri/target/release/bundle/`.

## Keyboard shortcuts

| Keys | Action |
| :--- | :--- |
| `Ctrl+K` | Open command palette |
| `Ctrl+1` to `Ctrl+7` | Devices, Profiles, Macros, Tools, Audio, OpenRGB, Settings |
| `Ctrl+R` | Rescan USB devices |
| `Esc` | Close the open device |

## Documentation

- [Architecture and HID++ feature map](docs/ARCHITECTURE.md)
- [Supported devices](docs/SUPPORTED_DEVICES.md)
- [Linux setup](docs/LINUX_SETUP.md)
- [Contributing](CONTRIBUTING.md)

## License

Tactile uses the [GNU General Public License v3.0](LICENSE). Forks and modified builds must remain open source under GPL-3.0 with credit intact. Product names and vendor IDs belong to their owners and appear only to identify compatible hardware.
