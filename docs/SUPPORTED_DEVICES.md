# Supported Devices

Tactile combines direct **Logitech HID++ 2.0** support across all three operating systems with multi-brand USB detection and **libratbag** on Linux.

## Direct Logitech HID++ 2.0 (Linux, Windows, macOS)

| Product ID | Device | Type | Connection |
| :--- | :--- | :--- | :--- |
| `0xC08B` | Logitech G502 HERO | Mouse | Wired |
| `0xC07D` | Logitech G502 Proteus Core | Mouse | Wired |
| `0xC332` | Logitech G502 Proteus Spectrum | Mouse | Wired |
| `0xC099` | Logitech G502 X | Mouse | Wired |
| `0xC545` | Logitech G502 X Plus | Mouse | Lightspeed |
| `0xC094` | Logitech G Pro X Superlight (Wired) | Mouse | Wired |
| `0xC547` | Logitech G Pro X Superlight | Mouse | Lightspeed |
| `0xC54D` | Logitech G Pro X Superlight 2 | Mouse | Lightspeed |
| `0xC539` | Logitech G Pro / G903 Lightspeed | Mouse | Lightspeed |
| `0xC53F` | Logitech G305 Lightspeed | Mouse | Lightspeed |
| `0xC092` | Logitech G203 LIGHTSYNC | Mouse | Wired |
| `0xC084` | Logitech G203 Prodigy | Mouse | Wired |
| `0xC083` / `0xC08F` | Logitech G403 Prodigy / HERO | Mouse | Wired |
| `0xC33F` | Logitech G815 Mechanical Keyboard | Keyboard | Wired |
| `0xC339` | Logitech G Pro Keyboard | Keyboard | Wired |
| `0x0AAA` / `0x0ABA` | Logitech G Pro X Headset (Wired / Wireless) | Headset | USB / Lightspeed |

Any other Logitech device exposing a HID++ 2.0 vendor usage page (`0xFF00..=0xFFFF`) is automatically enumerated and controllable via dynamic feature discovery.

## Multi-Brand USB Detection

Tactile also detects connected USB HID peripherals from:
- **Razer** (`0x1532`)
- **SteelSeries** (`0x1038`)
- **Corsair** (`0x1B1C`)
- **Glorious** (`0x258A`)
- **Pulsar** (`0x3710`)
- **Wooting** (`0x31E3`)
- **Keychron** (`0x3434`)
- **HyperX** (`0x0951`)

On Linux, installing `libratbag` (`ratbagd`) extends full DPI/button/LED control to 100+ mice across these vendors.
