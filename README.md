<div align="center">

<img src="src-tauri/icons/icon.png" alt="Tactile logo" width="88" height="88" />

<h1>Tactile</h1>

<p>
  <strong>Open-source control hub for gaming mice, keyboards, and headsets on Windows, Linux, and macOS.</strong><br />
  No account, no telemetry, one small native app.
</p>

<p>
  <a href="https://github.com/aboveproof/Tactile/actions"><img src="https://img.shields.io/github/actions/workflow/status/aboveproof/Tactile/ci.yml?style=flat-square&color=161619&labelColor=0b0b0c&label=build" alt="Build status" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-E61919?style=flat-square&labelColor=0b0b0c" alt="MIT license" /></a>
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

Tactile talks to hardware directly. This table lists what is live and what is saved only.

| Area | Status |
| :--- | :--- |
| Logitech mice: DPI, polling rate, button disable and remap, onboard mode, RGB | Live over HID++ 2.0. Tested on a G502 HERO. |
| Profiles, per-device settings, JSON export and import | Live. |
| Polling rate tester, switch bounce tester, eDPI converter | Live, no hardware access needed. |
| System tray flyout, launch at login, update check | Live. |
| Linux audio presets through EasyEffects and PipeWire | Live on Linux when EasyEffects is installed. |
| OpenRGB bridge | Detects a running OpenRGB SDK server. Color control is not wired yet. |
| Corsair, Razer, SteelSeries, and other brands | Detected and shown with product photos. Settings are saved to a profile. Writing them to firmware needs each vendor's protocol, which is not implemented. |
| Headset page (EQ, sidetone, mic, lighting) | Saves to your profile. It does not change headset firmware yet. |

Tactile does not clone every G HUB or iCUE feature. Game-specific lighting effects, macro recording, and cloud profiles are out of scope for now. Pull requests that add vendor protocols are welcome.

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
| `Ctrl+1` to `Ctrl+6` | Devices, Profiles, Tools, Audio, OpenRGB, Settings |
| `Ctrl+R` | Rescan USB devices |
| `Esc` | Close the open device |

## Documentation

- [Architecture and HID++ feature map](docs/ARCHITECTURE.md)
- [Supported devices](docs/SUPPORTED_DEVICES.md)
- [Linux setup](docs/LINUX_SETUP.md)
- [Contributing](CONTRIBUTING.md)

## License

Tactile uses the [MIT License](LICENSE). Product names and vendor IDs belong to their owners and appear only to identify compatible hardware.
