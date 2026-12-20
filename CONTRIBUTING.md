# Contributing to Tactile

Contributions are welcome — especially new device definitions, HID++ 2.0 feature mappings, Linux backend improvements, and UI polish.

## Adding a New Logitech Device

1. Plug in the device and check its USB Product ID (`lsusb` on Linux, Device Manager on Windows, or Tactile's **Devices** card header).
2. Add the PID entry to `known_logitech_device()` in `src-tauri/src/hid_backend.rs`.
3. Optionally add a device image path in `resolveDeviceImage()` inside `src/components/HardwareStage.tsx`.
4. Verify both builds pass cleanly:
   ```bash
   pnpm build
   cd src-tauri && cargo check
   ```

## Design Guidelines
- Keep the monochrome industrial palette (`#0B0B0C` / `#111113` / `#222226` / `#F2F2F5` / `#E61919`).
- Use custom geometric SVGs in `src/components/Icons.tsx` instead of stock icon packs.
- Use `CustomSelect` for all dropdowns; never ship unstyled native `<select>` elements.
- Keep `cargo check` and `tsc` completely warning-free.
