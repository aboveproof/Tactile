<div align="center">

<br />

<img src="src-tauri/icons/icon.png" alt="Tactile Logo" width="88" height="88" />

<h1>Tactile</h1>

<p>
  <strong>Open-source, cross-platform peripheral &amp; audio control hub for Linux, Windows, and macOS.</strong><br />
  Zero telemetry. Zero accounts. ~10 MB native Rust + Tauri binary.
</p>

<p>
  <a href="https://github.com/aboveproof/Tactile/actions">
    <img src="https://img.shields.io/github/actions/workflow/status/aboveproof/Tactile/ci.yml?style=flat-square&color=161619&labelColor=0b0b0c&label=build" alt="Build Status" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/license-MIT-E61919?style=flat-square&labelColor=0b0b0c" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/platform-Linux%20%7C%20Windows%20%7C%20macOS-ececef?style=flat-square&labelColor=0b0b0c" alt="Platforms" />
  <img src="https://img.shields.io/badge/stack-Rust%20%2B%20Tauri%20v2%20%2B%20React-161619?style=flat-square&labelColor=0b0b0c" alt="Stack" />
</p>

<p>
  <a href="https://github.com/aboveproof/Tactile/releases/latest">
    <img src="https://img.shields.io/badge/Download-Windows%20.exe%20%7C%20Linux%20.AppImage%20%7C%20macOS%20.dmg-E61919?style=for-the-badge" alt="Download Tactile" />
  </a>
</p>

<p>
  <a href="https://github.com/aboveproof/Tactile/releases/latest">Latest Releases</a> &nbsp;&middot;&nbsp;
  <a href="#features">Features</a> &nbsp;&middot;&nbsp;
  <a href="#why-tactile">Comparison</a> &nbsp;&middot;&nbsp;
  <a href="#installation">Build from Source</a> &nbsp;&middot;&nbsp;
  <a href="docs/LINUX_SETUP.md">Linux Setup</a> &nbsp;&middot;&nbsp;
  <a href="docs/ARCHITECTURE.md">Architecture</a> &nbsp;&middot;&nbsp;
  <a href="docs/SUPPORTED_DEVICES.md">Supported Gear</a>
</p>

</div>

---

## Download

Prebuilt installers are compiled automatically by GitHub Actions on every release and hosted on the **[Releases page](https://github.com/aboveproof/Tactile/releases/latest)**:

| Platform | Installer / Binary | Notes |
| :--- | :--- | :--- |
| **Windows (x64)** | `Tactile_*_x64-setup.exe` / `.msi` | Close Logitech G HUB if you want exclusive HID++ write control |
| **Linux (x64)** | `Tactile_*_amd64.AppImage` / `.deb` | Install [`linux/99-tactile.rules`](linux/99-tactile.rules) once for non-root USB access |
| **macOS (Apple Silicon / Intel)** | `Tactile_*.dmg` | Drag `Tactile.app` to Applications |

---

<div align="center">
  <img src="docs/screenshots/devices.png" alt="Tactile Devices View" width="100%" />
  <br /><br />
  <table>
    <tr>
      <td width="50%">
        <img src="docs/screenshots/assignments.png" alt="G502 HERO Assignments Editor" width="100%" />
      </td>
      <td width="50%">
        <img src="docs/screenshots/tools.png" alt="Hardware Diagnostics: Polling Rate, Switch Tester, eDPI" width="100%" />
      </td>
    </tr>
  </table>
</div>

---

## Overview

**Tactile** replaces bloated vendor suites (Logitech G HUB, Razer Synapse, SteelSeries GG) with one fast, offline-first desktop application built on **Rust (`hidapi`)** and **Tauri v2**.

Instead of forcing Linux users to juggle four separate tools or trapping Windows users inside 400 MB Electron updaters, Tactile talks straight to hardware over **HID++ 2.0** while bridging directly into **libratbag**, **PipeWire / EasyEffects**, and **OpenRGB**.

---

<h2 id="features">Features</h2>

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Direct HID++ 2.0 Control</h3>
      <ul>
        <li>Read and write live <b>DPI stages</b> (<code>0x2201</code>) and one-click <b>Lock 800 DPI</b>.</li>
        <li>Remap or disable any hardware button (<code>0x1B04</code>), including one-click <b>Disable DPI Buttons</b>.</li>
        <li>Switch <b>USB polling rate</b> (125 / 250 / 500 / 1000 Hz, <code>0x8060</code>).</li>
        <li>Toggle <b>Onboard Memory Mode</b> and slots 1&ndash;5 (<code>0x8100</code>) so settings travel between OSes.</li>
        <li>Control <b>Lightsync RGB</b> zones (<code>0x8071</code>) and wireless battery telemetry (<code>0x1004</code>).</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Built-in Hardware Diagnostics</h3>
      <ul>
        <li><b>USB Polling Rate Tester</b>: samples raw coalesced pointer events with a live waveform graph, peak Hz, and interval ms.</li>
        <li><b>Switch &amp; Double-Click Tester</b>: flags microswitch bounce under <code>80 ms</code> on LMB, RMB, MMB, and side buttons.</li>
        <li><b>eDPI &amp; cm/360&deg; Converter</b>: synced to your active DPI across CS2, Valorant, Apex, Overwatch 2, Siege, and Fortnite.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Linux Ecosystem Integration</h3>
      <ul>
        <li><b>libratbag / ratbagd</b>: detects 100+ mice across Logitech, Razer, SteelSeries, Glorious, Corsair, ASUS, and Roccat.</li>
        <li><b>PipeWire + EasyEffects</b>: open-source replacement for Blue VO!CE and headset EQ presets.</li>
        <li><b>OpenRGB SDK</b>: connects to any local or LAN OpenRGB TCP server (<code>127.0.0.1:6742</code>).</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Native Desktop Ergonomics</h3>
      <ul>
        <li>Frameless dark industrial UI with offline-bundled <b>IBM Plex Sans &amp; Mono</b>.</li>
        <li>Always-on-top <b>System Tray Flyout</b> with instant 800 DPI lock and DPI key disable.</li>
        <li>Native <b>Launch at Login</b> (Windows Registry, Linux XDG autostart, macOS LaunchAgents).</li>
        <li>One-click <b>JSON Export &amp; Import</b> to carry your setup across machines.</li>
      </ul>
    </td>
  </tr>
</table>

---

<h2 id="why-tactile">Comparison</h2>

| Capability | Tactile | Logitech G HUB | Piper | Solaar |
| :--- | :---: | :---: | :---: | :---: |
| **Linux / Windows / macOS** | **All 3** | Win / macOS | Linux only | Linux only |
| **Binary Footprint** | **~10 MB** | 400+ MB | ~25 MB | ~20 MB |
| **Account / Telemetry** | **None** | Required for cloud | None | None |
| **Direct HID++ 2.0 + Onboard Memory** | **Yes** | Yes | Via `ratbagd` | Partial |
| **PipeWire / EasyEffects Audio DSP** | **Yes** | Windows APO only | No | No |
| **OpenRGB Bridge** | **Yes** | No | No | No |
| **Built-in Hz, Switch &amp; eDPI Tools** | **Yes** | No | No | No |
| **License** | **MIT** | Proprietary | GPL-2.0 | GPL-2.0 |

---

<h2 id="installation">Quick Start</h2>

### Prerequisites
- **Node.js 20+** and **pnpm** (`npm i -g pnpm`)
- **Rust toolchain** (`rustup.rs`)
- **Linux system libraries** (Ubuntu/Debian):
  ```bash
  sudo apt install libwebkit2gtk-4.1-dev libudev-dev libhidapi-dev libappindicator3-dev librsvg2-dev patchelf
  ```

### Run from Source
```bash
git clone https://github.com/aboveproof/Tactile.git
cd Tactile
pnpm install
pnpm tauri dev
```

### Build Production Installer
```bash
pnpm tauri build
```
Outputs native bundles in `src-tauri/target/release/bundle/` (`.msi`/`.exe` on Windows, `.AppImage`/`.deb`/`.rpm` on Linux, `.dmg`/`.app` on macOS).

### Linux Non-Root USB Access
Install the included `udev` rule once so Tactile can talk to USB HID devices without `sudo`:
```bash
sudo cp linux/99-tactile.rules /etc/udev/rules.d/
sudo udevadm control --reload-rules && sudo udevadm trigger
```
See [docs/LINUX_SETUP.md](docs/LINUX_SETUP.md) for Arch, Fedora, Ubuntu, PipeWire, EasyEffects, and `libratbag` setup.

---

## Documentation

- [Architecture &amp; HID++ 2.0 Protocol](docs/ARCHITECTURE.md)
- [Supported Devices &amp; Multi-Brand USB IDs](docs/SUPPORTED_DEVICES.md)
- [Linux Setup Guide (udev, libratbag, PipeWire, OpenRGB)](docs/LINUX_SETUP.md)
- [Contributing Guide](CONTRIBUTING.md)

---

## Disclaimer &amp; License

Tactile is an independent open-source project licensed under the [MIT License](LICENSE). Product names, vendor IDs, and hardware trademarks belong to their respective owners and are used solely to identify compatible hardware.
