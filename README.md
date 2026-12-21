<div align="center">

<img src="src-tauri/icons/icon.png" alt="Tactile logo" width="84" height="84" />

<h1>Tactile</h1>

<p>
  <strong>Open-source desktop control hub for mice, keyboards, headsets, webcams, and gamepads.</strong><br />
  Runs on Windows, Linux, and macOS. No account, no telemetry, one native Rust binary.
</p>

<p>
  <a href="https://github.com/aboveproof/Tactile/actions"><img src="https://img.shields.io/github/actions/workflow/status/aboveproof/Tactile/ci.yml?style=flat-square&color=161619&labelColor=0b0b0c&label=build" alt="Build status" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-E61919?style=flat-square&labelColor=0b0b0c" alt="GPL-3.0 license" /></a>
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20%7C%20macOS-ececef?style=flat-square&labelColor=0b0b0c" alt="Platforms" />
  <img src="https://img.shields.io/badge/stack-Rust%20%2B%20Tauri%20v2%20%2B%20React-161619?style=flat-square&labelColor=0b0b0c" alt="Stack" />
</p>

<p>
  <a href="https://github.com/aboveproof/Tactile/releases/latest">
    <img src="https://img.shields.io/badge/Download_Latest-Windows_.exe_%7C_Linux_.AppImage_%7C_macOS_.dmg-E61919?style=for-the-badge" alt="Download Tactile" />
  </a>
</p>

<p>
  <a href="#download">Download</a> &nbsp;&middot;&nbsp;
  <a href="#what-works-today">What works today</a> &nbsp;&middot;&nbsp;
  <a href="#device-studios">Device studios</a> &nbsp;&middot;&nbsp;
  <a href="#auto-updates">Auto-updates</a> &nbsp;&middot;&nbsp;
  <a href="#build-from-source">Build from source</a> &nbsp;&middot;&nbsp;
  <a href="docs/LINUX_SETUP.md">Linux setup</a>
</p>

</div>

---

<div align="center">
  <img src="docs/screenshots/devices.png" alt="Tactile hardware inventory" width="100%" />
  <br /><br />
  <table>
    <tr>
      <td width="50%"><img src="docs/screenshots/assignments.png" alt="Mouse button assignments and DPI editor" width="100%" /></td>
      <td width="50%"><img src="docs/screenshots/macros.png" alt="Macro keystroke recorder and sequencer" width="100%" /></td>
    </tr>
    <tr>
      <td width="50%"><img src="docs/screenshots/tools.png" alt="USB polling rate, switch bounce, and eDPI tools" width="100%" /></td>
      <td width="50%"><img src="docs/screenshots/settings.png" alt="Settings, auto-updater, and cloud sync" width="100%" /></td>
    </tr>
  </table>
</div>

---

## Download

GitHub Actions builds Windows, Linux, and macOS installers on each push to `main` and publishes them on the [Releases page](https://github.com/aboveproof/Tactile/releases/latest).

| Platform | Files | Setup note |
| :--- | :--- | :--- |
| Windows x64 | `Tactile_*_x64-setup.exe`, `.msi` | Run the branded NSIS setup. Close Logitech G HUB if you want Tactile to own HID++ writes. |
| Linux x64 | `Tactile_*_amd64.AppImage`, `.deb` | Copy [`linux/99-tactile.rules`](linux/99-tactile.rules) into `/etc/udev/rules.d/` once for non-root USB access. |
| macOS | `Tactile_*.dmg` | Open the DMG and drag `Tactile.app` into Applications. |

## What works today

Tactile speaks native USB HID, OpenRGB TCP, and Linux daemon protocols. This table lists what writes to hardware and what stays in local profiles.

| Area | Status |
| :--- | :--- |
| Logitech mice (DPI, polling rate, button disable/remap, onboard mode, RGB) | Live over HID++ 2.0 on Windows, Linux, and macOS. Tested on a G502 HERO. |
| Razer mice (DPI, polling rate, static Chroma RGB, wireless battery) | Live over native OpenRazer 90-byte USB HID on Windows, Linux, and macOS. |
| SteelSeries mice (DPI, polling rate, static RGB) | Live over native Rivalcfg USB HID on Windows, Linux, and macOS. |
| Corsair Void Elite Wireless headset (battery %, charging, mic boom mute, sidetone, earcup LEDs, voice prompts) | Live over Corsair USB HID (`1B1C:0A50`/`0A51`). Tested on a Void Elite Wireless. |
| Glorious, Corsair, ASUS ROG, Roccat, and other mice | Live DPI, polling rate, and LED writes on Linux through `libratbag` (`ratbagctl`). Profile-saved on Windows and macOS. |
| OpenRGB bridge | Live controller discovery, per-device color swatches, and full-rig color sync over TCP (`127.0.0.1:6742` or private LAN). |
| Game and app auto-profile switching | Watches the active window on Windows (Win32 API) and Linux (Hyprland and X11) to switch DPI and polling rate. |
| Macro recorder and sequencer | Captures `key_down` and `key_up` timings in milliseconds, supports `once`/`repeat`/`toggle` modes, and binds to mouse buttons. |
| Private cloud profile sync | Pushes and pulls `tactile-config.json` to your own GitHub Secret Gist. Your token stays in memory and never touches disk. |
| PipeWire and EasyEffects audio DSP | Live preset switching on Linux for broadcast mic chains, noise gates, and 5-band EQ. |

## Device studios

Tactile opens a dedicated studio for each device type, including USB gear that ships without vendor software:

- **Mice:** Interactive button assignments, up to 5 DPI stages, 125–1000 Hz polling rate, onboard flash slots, and RGB color control.
- **Headsets & Microphones:** Live Corsair USB battery, mic boom state, hardware sidetone, earcup LED power toggle, voice prompts, and 5-band EQ.
- **Webcams:** Live UVC video preview, 1080p/720p/480p resolution picker, brightness, contrast, saturation, UVC/digital zoom, mirror/flip, framing grid, and PNG snapshot export.
- **Keyboards:** Visual key-switch test matrix, live peak NKRO simultaneous key rollover counter, and OpenRGB lighting sync.
- **Controllers & Gamepads:** Dual-stick drift and circularity radar, adjustable inner deadzone ring, analog L2/R2 trigger meters, 16-button test grid, and dual-rumble test.
- **Hardware Tools:** Coalesced USB polling rate tester, switch double-click bounce detector (under 80 ms), and game-to-game eDPI / `cm/360` converter.

## Unrecognized devices

Tactile refuses to display wrong-brand photos on unknown hardware. If a plugged-in peripheral is missing from the verified VID:PID catalog, Tactile shows a clean neutral silhouette and an **Add / Edit** button on the card. You can rename it, set its category, hide internal controllers, or click **Submit to GitHub** to open a pre-filled issue with its exact USB IDs.

## Auto-updates

Tactile checks GitHub Releases on launch. With **Auto-Install & Relaunch Updates** enabled in Settings:

- **Windows:** Downloads the verified release asset into your private cache directory, runs NSIS setup with `/S`, and relaunches Tactile on the new version.
- **Linux:** Replaces the running `.AppImage` via atomic rename and relaunches it.
- **macOS:** Mounts and opens the `.dmg`.

## Keyboard shortcuts

| Keys | Action |
| :--- | :--- |
| `Ctrl+K` | Open command palette (jump to devices, profiles, tabs, or actions) |
| `Ctrl+1` to `Ctrl+7` | Devices, Profiles, Macros, Tools, Audio, OpenRGB, Settings |
| `Esc` | Close active modal or exit the open device studio |

## Build from source

Requirements: Node.js 20, pnpm 12, and the Rust toolchain. On Debian or Ubuntu, install the Tauri system libraries first:

```bash
sudo apt install libwebkit2gtk-4.1-dev libudev-dev libhidapi-dev libappindicator3-dev librsvg2-dev patchelf
```

```bash
git clone https://github.com/aboveproof/Tactile.git
cd Tactile
pnpm install
pnpm tauri dev
```

Build installers with `pnpm tauri build`. Output lands in `src-tauri/target/release/bundle/`.

## Documentation

- [Architecture and HID++ feature map](docs/ARCHITECTURE.md)
- [Supported devices](docs/SUPPORTED_DEVICES.md)
- [Linux setup](docs/LINUX_SETUP.md)
- [Contributing](CONTRIBUTING.md)

## License

Tactile uses the [GNU General Public License v3.0](LICENSE). Forks and modified builds must remain open source under GPL-3.0 with credit intact. Product names and vendor IDs belong to their owners and appear only to identify compatible hardware.
