<div align="center">

<img src="src-tauri/icons/icon.png" alt="Tactile" width="76" height="76" />

<h1>Tactile</h1>

<p>
  <strong>Open-source desktop control hub for mice, headsets, keyboards, webcams, gamepads, audio, and RGB.</strong><br />
  One ~10 MB native Rust + Tauri v2 app for Windows, Linux, and macOS. No account, no telemetry, GPL-3.0.
</p>

<p>
  <a href="https://github.com/aboveproof/Tactile/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/aboveproof/Tactile/release.yml?style=flat-square&color=161619&labelColor=060607&label=release%20build" alt="Release build" /></a>
  <a href="https://github.com/aboveproof/Tactile/releases/latest"><img src="https://img.shields.io/github/v/release/aboveproof/Tactile?style=flat-square&color=E61919&labelColor=060607&label=latest" alt="Latest release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-161619?style=flat-square&labelColor=060607" alt="GPL-3.0" /></a>
  <img src="https://img.shields.io/badge/platforms-Windows%20%7C%20Linux%20%7C%20macOS-161619?style=flat-square&labelColor=060607" alt="Platforms" />
</p>

<p>
  <a href="https://github.com/aboveproof/Tactile/releases/latest">
    <img src="https://img.shields.io/badge/Download_v0.4.3_(Beta)-Windows_.exe_%7C_Linux_.AppImage_%7C_macOS_.dmg-E61919?style=for-the-badge" alt="Download Tactile" />
  </a>
</p>

<p>
  <a href="#download">Download</a> &nbsp;&middot;&nbsp;
  <a href="#hardware-protocols">Protocols</a> &nbsp;&middot;&nbsp;
  <a href="#studios">Studios</a> &nbsp;&middot;&nbsp;
  <a href="#themes-and-shortcuts">Themes</a> &nbsp;&middot;&nbsp;
  <a href="#build-from-source">Build</a> &nbsp;&middot;&nbsp;
  <a href="docs/LINUX_SETUP.md">Linux Setup</a>
</p>

</div>

---

<div align="center">
  <img src="docs/screenshots/devices.png" alt="Tactile hardware inventory" width="100%" />
  <br /><br />
  <table>
    <tr>
      <td width="50%"><img src="docs/screenshots/assignments.png" alt="Mouse Studio DPI ruler and button assignments" width="100%" /></td>
      <td width="50%"><img src="docs/screenshots/macros.png" alt="Macro keystroke recorder and sequencer" width="100%" /></td>
    </tr>
    <tr>
      <td width="50%"><img src="docs/screenshots/tools.png" alt="USB polling rate, switch bounce, and eDPI tools" width="100%" /></td>
      <td width="50%"><img src="docs/screenshots/settings.png" alt="Settings, themes, global hotkeys, and auto-updater" width="100%" /></td>
    </tr>
  </table>
</div>

---

## Download

GitHub Actions builds Windows, Linux, and macOS installers in parallel on every push to `main` and publishes SHA-256 verified artifacts on [Releases](https://github.com/aboveproof/Tactile/releases/latest).

<table>
  <thead>
    <tr>
      <th align="left">Platform</th>
      <th align="left">Installer</th>
      <th align="left">Setup note</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Windows x64</strong></td>
      <td><code>Tactile_0.4.3_x64-setup.exe</code></td>
      <td>Run the NSIS setup. Close Logitech G HUB or Corsair iCUE if you want Tactile to hold exclusive HID write handles.</td>
    </tr>
    <tr>
      <td><strong>Linux x64</strong></td>
      <td><code>Tactile_0.4.3_amd64.AppImage</code>, <code>.deb</code></td>
      <td>Copy <a href="linux/99-tactile.rules"><code>linux/99-tactile.rules</code></a> to <code>/etc/udev/rules.d/</code> once for non-root USB access.</td>
    </tr>
    <tr>
      <td><strong>macOS</strong></td>
      <td><code>Tactile_0.4.3_*.dmg</code></td>
      <td>Mount the DMG and drag <code>Tactile.app</code> into Applications.</td>
    </tr>
  </tbody>
</table>

---

## Hardware Protocols

Tactile ships native Rust USB HID codecs and local OS bridges so one binary covers mice, headsets, keyboards, webcams, gamepads, audio, and RGB across platforms.

<table>
  <thead>
    <tr>
      <th align="left">Hardware Family</th>
      <th align="left">Protocol / Bridge</th>
      <th align="left">Live Capabilities</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Logitech Mice</strong></td>
      <td>Native HID++ 2.0 (<code>0x046D</code>)</td>
      <td>DPI stages, 125–4000 Hz report rate, 0x1B04 button remap/disable, Onboard Memory slots 1–5, RGB, battery. Live-verified on G502 HERO.</td>
    </tr>
    <tr>
      <td><strong>Corsair Headsets &amp; Mice</strong></td>
      <td>Native Corsair HID (<code>0x1B1C</code>)</td>
      <td>Void Elite Wireless live battery %, charging, mic boom flip-mute, hardware sidetone, earcup LEDs, voice prompts. Corsair mouse DPI &amp; polling writes.</td>
    </tr>
    <tr>
      <td><strong>Pulsar, Lamzu, ATK, VXE, WLmouse, Scyrox, Zaopin, Darmoshark, Ninjutso, Delux, AJAZZ</strong></td>
      <td>Compx PAW3395 / PAW3950 HID (<code>0x08</code>)</td>
      <td>DPI, 125–8000 Hz polling rate, 1mm/2mm Lift-Off Distance, 0–16ms click debounce, Motion Sync, Angle Snapping, Ripple Control, wireless battery.</td>
    </tr>
    <tr>
      <td><strong>Razer Mice</strong></td>
      <td>OpenRazer 90-byte HID (<code>0x1532</code>)</td>
      <td>DPI, polling rate, Chroma static RGB, wireless battery.</td>
    </tr>
    <tr>
      <td><strong>SteelSeries Mice &amp; Headsets</strong></td>
      <td>Rivalcfg &amp; Arctis HID (<code>0x1038</code>)</td>
      <td>Mouse DPI, polling rate, RGB. Arctis / Nova wireless headset battery and hardware sidetone.</td>
    </tr>
    <tr>
      <td><strong>Glorious Mice</strong></td>
      <td>Sinowealth Feature Report HID (<code>0x258A</code>)</td>
      <td>DPI, polling rate, LOD, click debounce via report <code>0x04</code>.</td>
    </tr>
    <tr>
      <td><strong>HyperX Headsets</strong></td>
      <td>Headset HID (<code>0x0951</code> / <code>0x03F0</code>)</td>
      <td>Cloud Flight / Cloud II Wireless live battery telemetry.</td>
    </tr>
    <tr>
      <td><strong>Linux Ecosystems</strong></td>
      <td><code>libratbag</code>, OpenLinkHub, OpenRGB, PipeWire</td>
      <td>Auto-detects running OpenLinkHub (<code>127.0.0.1:27003</code>) for Corsair AIO coolers/fans, OpenRGB (<code>127.0.0.1:6742</code>), PipeWire/EasyEffects DSP, and <code>ratbagctl</code>.</td>
    </tr>
  </tbody>
</table>

<details>
<summary><strong>Compare Tactile vs Vendor Suites</strong></summary>
<br />

| Metric | Tactile | Logitech G HUB | Corsair iCUE |
| :--- | :--- | :--- | :--- |
| Installer size | ~10 MB | ~500 MB | ~1 GB |
| Linux support | Native (`.AppImage`, `.deb`) | None | None |
| Account / Telemetry | None | Optional cloud + telemetry | Telemetry |
| Multi-brand HID + Audio + RGB | One binary | Logitech only | Corsair only |
| License | GPL-3.0 | Proprietary | Proprietary |

</details>

---

## Studios

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Mouse Studio</h3>
      <ul>
        <li>Horizontal multi-stage DPI ruler (100–25,600 DPI) with inline editing and Sniper DPI Shift.</li>
        <li>Leader-line button assignments with searchable Commands, System, and Macro bindings.</li>
        <li>125–8000 Hz report rate, LOD, click debounce, Motion Sync, Onboard Memory slots 1–5.</li>
        <li>One-click OS Pointer Acceleration killer (Win32 <code>SystemParametersInfoW</code> / GNOME <code>gsettings</code>).</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Headset &amp; Audio Studio</h3>
      <ul>
        <li>10-band vertical graphic EQ (32 Hz – 16 kHz) with shaded curve, link toggle, and presets.</li>
        <li>Dual vertical Mic Vol &amp; live USB Sidetone faders, 7.1 surround toggle, and Device Settings modal.</li>
        <li>System master volume &amp; per-app audio mixer (Windows WASAPI COM + Linux PipeWire/<code>pactl</code>).</li>
        <li>PipeWire &amp; EasyEffects broadcast mic DSP presets on Linux.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>System Monitor &amp; OpenRGB</h3>
      <ul>
        <li>Live CPU per-core load, RAM sparklines, top processes, and OS thermal sensors.</li>
        <li>Live NVIDIA (<code>nvidia-smi</code>) and Linux AMD/Intel (<code>sysfs</code>) GPU temp, VRAM, fan %, power, and 5-point fan curve.</li>
        <li>Optional OpenLinkHub bridge for live Corsair AIO coolant temps and fan RPMs on Linux.</li>
        <li>OpenRGB live modes: Static, Screen-Sync Ambient (Win32 GDI), CPU Reactive, and Rainbow.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Tools, Macros, Webcams &amp; Gamepads</h3>
      <ul>
        <li>Coalesced USB polling rate tester, switch double-click bounce detector (&lt;80 ms), eDPI &amp; CPI analyzers, click reaction test.</li>
        <li>Millisecond macro recorder with live Win32 <code>SendInput</code> / Linux <code>xdotool</code> playback and <code>TACTILE1:</code> share codes.</li>
        <li>Live UVC webcam preview with zoom, mirror/flip, framing grid, and PNG snapshot.</li>
        <li>Gamepad dual-stick drift radar, trigger meters, rumble, and 65% NKRO keyboard matrix.</li>
      </ul>
    </td>
  </tr>
</table>

---

## Themes and Shortcuts

Switch between **Obsidian Red** (Primary) and **Studio Cobalt** (Secondary) from **Settings -> Appearance & Theme** or the footer toggle.

| Shortcut | Scope | Action |
| :--- | :--- | :--- |
| `Ctrl+Alt+M` | System-wide (in-game) | Toggle master audio mute |
| `Ctrl+Alt+P` | System-wide (in-game) | Cycle active Tactile profile |
| `Ctrl+Alt+8` | System-wide (in-game) | Lock Logitech mouse to 800 DPI |
| `Ctrl+K` | In-app | Open command palette |
| `Ctrl+1` .. `Ctrl+9` | In-app | Switch primary tabs |
| `Ctrl+Z` | Mouse Studio | Undo last hardware change |
| `Shift+?` | In-app | Open shortcuts sheet |

---

## Build from Source

Requirements: Node.js 20, pnpm 12, and Rust stable. On Debian/Ubuntu, install the Tauri system libraries first:

```bash
sudo apt install --no-install-recommends libwebkit2gtk-4.1-dev libudev-dev libhidapi-dev libappindicator3-dev librsvg2-dev patchelf
```

```bash
pnpm install --frozen-lockfile
pnpm tauri dev
```

Build release installers for your current OS:

```bash
pnpm tauri build
```

Run Rust unit tests:

```bash
cd src-tauri && cargo test --lib
```

## License

Released under the [GNU General Public License v3.0](LICENSE).
