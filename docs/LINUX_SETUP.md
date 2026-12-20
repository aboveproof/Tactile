# Linux Setup Guide

Tactile runs natively on X11 and Wayland across Ubuntu, Debian, Fedora, Arch, and derivatives.

## 1. USB HID Permissions (Required for Non-Root Access)

Copy the bundled `udev` rule so Tactile can read and write HID++ 2.0 reports without `sudo`:

```bash
sudo cp linux/99-tactile.rules /etc/udev/rules.d/
sudo udevadm control --reload-rules
sudo udevadm trigger
```

Unplug and replug your mouse (or reboot) once after applying the rule.

## 2. Optional Ecosystem Backends

### Ubuntu / Debian
```bash
sudo apt update
sudo apt install libratbag-tools pipewire wireplumber easyeffects openrgb
```

### Arch Linux / CachyOS / EndeavourOS
```bash
sudo pacman -S libratbag pipewire wireplumber easyeffects openrgb
```

### Fedora
```bash
sudo dnf install libratbag-ratbagd pipewire wireplumber easyeffects openrgb
```

## 3. PipeWire & EasyEffects Presets

Tactile invokes `easyeffects -l <preset_name>` when you select an audio preset in the **Audio** tab. Create matching presets in EasyEffects (`Tactile_Broadcast`, `Tactile_RNNoise`, `Tactile_FPS`, `Tactile_Warm`, `Tactile_Flat`) or customize them to match your headset and microphone.

## 4. OpenRGB SDK Sync

In OpenRGB, open the **SDK Server** tab and click **Start Server** (default `127.0.0.1:6742`). Tactile will detect your RGB controllers automatically under the **OpenRGB** tab.
