//! Universal Peripheral Protocol Catalog (modeled after OpenMouse's transport-independent registry).
//! Powers both automatic USB VID:PID recognition and the in-app Supported Devices explorer.

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct SupportedDeviceEntry {
    pub vid: String,
    pub pid: String,
    pub brand: String,
    pub name: String,
    pub kind: String,
    pub protocol: String,
    pub max_hz: u16,
    pub wireless: bool,
    pub capabilities: Vec<String>,
}

fn entry(
    vid: u16,
    pid: u16,
    brand: &str,
    name: &str,
    kind: &str,
    protocol: &str,
    max_hz: u16,
    wireless: bool,
    caps: &[&str],
) -> SupportedDeviceEntry {
    SupportedDeviceEntry {
        vid: format!("{:04X}", vid),
        pid: format!("{:04X}", pid),
        brand: brand.into(),
        name: name.into(),
        kind: kind.into(),
        protocol: protocol.into(),
        max_hz,
        wireless,
        capabilities: caps.iter().map(|s| s.to_string()).collect(),
    }
}

pub fn get_supported_catalog() -> Vec<SupportedDeviceEntry> {
    vec![
        // Logitech (HID++ 2.0)
        entry(0x046D, 0xC08B, "Logitech", "G502 HERO", "mouse", "HID++ 2.0", 1000, false, &["DPI", "Polling", "Buttons", "Onboard", "RGB"]),
        entry(0x046D, 0xC094, "Logitech", "G PRO X SUPERLIGHT", "mouse", "HID++ 2.0", 1000, true, &["DPI", "Polling", "Buttons", "Onboard", "Battery"]),
        entry(0x046D, 0xC547, "Logitech", "G PRO X SUPERLIGHT 2", "mouse", "HID++ 2.0", 4000, true, &["DPI", "Polling", "Buttons", "Onboard", "Battery"]),
        entry(0x046D, 0xC092, "Logitech", "G203 LIGHTSYNC", "mouse", "HID++ 2.0", 1000, false, &["DPI", "Polling", "Buttons", "Onboard", "RGB"]),
        entry(0x046D, 0xC53F, "Logitech", "G305 LIGHTSPEED", "mouse", "HID++ 2.0", 1000, true, &["DPI", "Polling", "Buttons", "Onboard", "Battery"]),
        entry(0x046D, 0xC083, "Logitech", "G403 HERO", "mouse", "HID++ 2.0", 1000, false, &["DPI", "Polling", "Buttons", "Onboard", "RGB"]),
        entry(0x046D, 0xC08D, "Logitech", "G502 LIGHTSPEED", "mouse", "HID++ 2.0", 1000, true, &["DPI", "Polling", "Buttons", "Onboard", "RGB", "Battery"]),
        entry(0x046D, 0xC099, "Logitech", "G502 X PLUS", "mouse", "HID++ 2.0", 1000, true, &["DPI", "Polling", "Buttons", "Onboard", "RGB", "Battery"]),
        entry(0x046D, 0xC088, "Logitech", "G PRO Wireless", "mouse", "HID++ 2.0", 1000, true, &["DPI", "Polling", "Buttons", "Onboard", "RGB", "Battery"]),
        entry(0x046D, 0xC093, "Logitech", "G703 LIGHTSPEED", "mouse", "HID++ 2.0", 1000, true, &["DPI", "Polling", "Buttons", "Onboard", "RGB", "Battery"]),
        entry(0x046D, 0xB034, "Logitech", "MX Master 3S", "mouse", "HID++ 2.0", 125, true, &["DPI", "Buttons", "Battery"]),
        entry(0x046D, 0xC33F, "Logitech", "G815 LIGHTSYNC", "keyboard", "HID++ 2.0", 1000, false, &["RGB", "Macros"]),
        entry(0x046D, 0xC541, "Logitech", "G915 TKL LIGHTSPEED", "keyboard", "HID++ 2.0", 1000, true, &["RGB", "Battery", "Macros"]),
        entry(0x046D, 0x0ABA, "Logitech", "PRO X 2 LIGHTSPEED", "headset", "HID++ 2.0", 1000, true, &["Battery", "Audio"]),
        // Razer (OpenRazer 90-byte HID)
        entry(0x1532, 0x0084, "Razer", "DeathAdder V2", "mouse", "OpenRazer HID", 1000, false, &["DPI", "Polling", "RGB"]),
        entry(0x1532, 0x00B6, "Razer", "DeathAdder V3 Pro", "mouse", "OpenRazer HID", 8000, true, &["DPI", "Polling", "Battery"]),
        entry(0x1532, 0x00A5, "Razer", "Viper V2 Pro", "mouse", "OpenRazer HID", 8000, true, &["DPI", "Polling", "Battery"]),
        entry(0x1532, 0x00C0, "Razer", "Viper V3 Pro", "mouse", "OpenRazer HID", 8000, true, &["DPI", "Polling", "Battery"]),
        entry(0x1532, 0x007A, "Razer", "Viper Ultimate", "mouse", "OpenRazer HID", 1000, true, &["DPI", "Polling", "RGB", "Battery"]),
        entry(0x1532, 0x008A, "Razer", "Viper Mini", "mouse", "OpenRazer HID", 1000, false, &["DPI", "Polling", "RGB"]),
        entry(0x1532, 0x0099, "Razer", "Basilisk V3", "mouse", "OpenRazer HID", 1000, false, &["DPI", "Polling", "RGB"]),
        entry(0x1532, 0x00AA, "Razer", "Basilisk V3 Pro", "mouse", "OpenRazer HID", 4000, true, &["DPI", "Polling", "RGB", "Battery"]),
        entry(0x1532, 0x0094, "Razer", "Orochi V2", "mouse", "OpenRazer HID", 1000, true, &["DPI", "Polling", "Battery"]),
        entry(0x1532, 0x009E, "Razer", "Cobra Pro", "mouse", "OpenRazer HID", 4000, true, &["DPI", "Polling", "RGB", "Battery"]),
        entry(0x1532, 0x028F, "Razer", "Huntsman V3 Pro", "keyboard", "OpenRazer HID", 1000, false, &["RGB", "Macros"]),
        // SteelSeries (Rivalcfg HID)
        entry(0x1038, 0x1824, "SteelSeries", "Rival 3", "mouse", "Rivalcfg HID", 1000, false, &["DPI", "Polling", "RGB"]),
        entry(0x1038, 0x1830, "SteelSeries", "Rival 3 Wireless", "mouse", "Rivalcfg HID", 1000, true, &["DPI", "Polling"]),
        entry(0x1038, 0x1836, "SteelSeries", "Aerox 3 Wireless", "mouse", "Rivalcfg HID", 1000, true, &["DPI", "Polling", "RGB"]),
        entry(0x1038, 0x1852, "SteelSeries", "Aerox 5 Wireless", "mouse", "Rivalcfg HID", 1000, true, &["DPI", "Polling", "RGB"]),
        entry(0x1038, 0x1854, "SteelSeries", "Aerox 9 Wireless", "mouse", "Rivalcfg HID", 1000, true, &["DPI", "Polling", "RGB"]),
        entry(0x1038, 0x184C, "SteelSeries", "Prime Wireless", "mouse", "Rivalcfg HID", 1000, true, &["DPI", "Polling", "RGB"]),
        entry(0x1038, 0x1612, "SteelSeries", "Apex Pro", "keyboard", "USB HID", 1000, false, &["Macros"]),
        // Corsair (Corsair HID)
        entry(0x1B1C, 0x0A50, "Corsair", "Void Elite Wireless", "headset", "Corsair HID", 1000, true, &["Battery", "Sidetone", "Mic Boom", "LEDs", "Voice Prompts"]),
        entry(0x1B1C, 0x1B80, "Corsair", "Dark Core RGB Pro", "mouse", "Corsair Mouse HID", 2000, true, &["DPI", "Polling", "RGB"]),
        entry(0x1B1C, 0x1B94, "Corsair", "M65 RGB Ultra", "mouse", "Corsair Mouse HID", 8000, false, &["DPI", "Polling", "RGB"]),
        entry(0x1B1C, 0x1B98, "Corsair", "Sabre RGB Pro", "mouse", "Corsair Mouse HID", 8000, false, &["DPI", "Polling", "RGB"]),
        entry(0x1B1C, 0x1B5E, "Corsair", "Harpoon RGB Wireless", "mouse", "Corsair Mouse HID", 1000, true, &["DPI", "Polling", "RGB"]),
        entry(0x1B1C, 0x1B93, "Corsair", "Katar Pro XT", "mouse", "Corsair Mouse HID", 1000, false, &["DPI", "Polling"]),
        entry(0x1B1C, 0x1B8B, "Corsair", "Scimitar RGB Elite", "mouse", "Corsair Mouse HID", 1000, false, &["DPI", "Polling", "RGB"]),
        entry(0x1B1C, 0x1BB4, "Corsair", "M75 Air Wireless", "mouse", "Corsair Mouse HID", 2000, true, &["DPI", "Polling"]),
        // Pulsar (Compx PAW3395 / PAW3950)
        entry(0x3554, 0xF58E, "Pulsar", "X2V2 Wireless", "mouse", "Compx PAW3395", 4000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        entry(0x3554, 0xF58F, "Pulsar", "X2H Wireless", "mouse", "Compx PAW3395", 4000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        entry(0x3554, 0xF590, "Pulsar", "Xlite V3", "mouse", "Compx PAW3395", 4000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        entry(0x25A7, 0xFA70, "Pulsar", "X2 Wireless", "mouse", "Compx PAW3395", 1000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        // Lamzu (Compx PAW3395 / PAW3950)
        entry(0x3554, 0xF50D, "Lamzu", "Atlantis OG V2 / 4K", "mouse", "Compx PAW3395", 4000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        entry(0x3554, 0xF511, "Lamzu", "Thorn 4K", "mouse", "Compx PAW3395", 4000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        entry(0x3554, 0xF515, "Lamzu", "Maya X 8K", "mouse", "Compx PAW3950", 8000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        // ATK / VXE / VGN (Compx PAW3395 / PAW3950)
        entry(0x373B, 0x104B, "VXE", "R1 Pro / Pro Max", "mouse", "Compx PAW3395", 4000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        entry(0x373B, 0x1055, "ATK", "Blazing Sky F1 / X1", "mouse", "Compx PAW3950", 8000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        entry(0x3554, 0xF50F, "VGN", "Dragonfly F1 MOBA", "mouse", "Compx PAW3395", 4000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        // WLmouse / Scyrox / Darmoshark / Zaopin / Ninjutso / MCHOSE / Delux / AJAZZ
        entry(0x3554, 0xF542, "WLmouse", "Beast X / Beast X 8K", "mouse", "Compx PAW3950", 8000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        entry(0x3554, 0xF5A8, "Scyrox", "V8 8K", "mouse", "Compx PAW3950", 8000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        entry(0x3554, 0xF507, "Darmoshark", "M3 / M3s Pro", "mouse", "Compx PAW3395", 4000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        entry(0x3554, 0xF521, "Zaopin", "Z1 Pro / Z2", "mouse", "Compx PAW3395", 4000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        entry(0x25A7, 0xFA68, "Ninjutso", "Sora 4K / V2", "mouse", "Compx PAW3395", 8000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        entry(0x3554, 0xF574, "MCHOSE", "A5 Pro / L7 Ultra", "mouse", "Compx PAW3950", 8000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        entry(0x248A, 0x8266, "Delux", "M800 Pro / Ultra", "mouse", "Compx PAW3395", 4000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        entry(0x248A, 0x8367, "AJAZZ", "AJ139 Pro / AJ159 Apex", "mouse", "Compx PAW3950", 8000, true, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync", "Battery"]),
        // Glorious / Endgame Gear / Finalmouse / HyperX / ASUS ROG / Zowie
        entry(0x258A, 0x0036, "Glorious", "Model O / O-", "mouse", "libratbag / HID", 1000, false, &["DPI", "Polling", "LOD", "Debounce", "RGB"]),
        entry(0x258A, 0x2011, "Glorious", "Model O Wireless", "mouse", "libratbag / HID", 1000, true, &["DPI", "Polling", "LOD", "Debounce", "RGB"]),
        entry(0x3367, 0x1902, "Endgame Gear", "XM2we / OP1 8k", "mouse", "libratbag / HID", 8000, false, &["DPI", "Polling", "LOD", "Debounce", "Motion Sync"]),
        entry(0x361D, 0x0100, "Finalmouse", "UltralightX", "mouse", "USB HID", 8000, true, &["DPI", "Polling", "LOD", "Motion Sync"]),
        entry(0x03F0, 0x098F, "HyperX", "Pulsefire Haste 2", "mouse", "libratbag / HID", 8000, false, &["DPI", "Polling", "RGB"]),
        entry(0x0B05, 0x1A68, "ASUS ROG", "Harpe Ace Aim Lab", "mouse", "libratbag / HID", 4000, true, &["DPI", "Polling", "RGB"]),
        entry(0x3434, 0xD030, "Keychron", "M3 / M4 4K", "mouse", "USB HID", 4000, true, &["DPI", "Polling", "LOD", "Debounce"]),
        // Keyboards, Headsets, Gamepads, Webcams
        entry(0x0C45, 0x8006, "Tecware", "Phantom Low Profile", "keyboard", "USB HID", 1000, false, &["Key Tester", "NKRO", "Macros"]),
        entry(0x31E3, 0x1310, "Wooting", "60HE / 80HE", "keyboard", "USB HID", 8000, false, &["Key Tester", "NKRO", "Macros"]),
        entry(0x3434, 0x0161, "Keychron", "Q1 / V1 Max", "keyboard", "USB HID", 1000, true, &["Key Tester", "NKRO", "Macros"]),
        entry(0x054C, 0x0CE6, "Sony", "DualSense Wireless Controller", "gamepad", "Gamepad API", 1000, true, &["Stick Radar", "Triggers", "Rumble"]),
        entry(0x045E, 0x0B12, "Microsoft", "Xbox Series X|S Controller", "gamepad", "Gamepad API", 1000, true, &["Stick Radar", "Triggers", "Rumble"]),
        entry(0x0FD9, 0x0078, "Elgato", "Facecam / Facecam Mk.2", "camera", "UVC Live", 60, false, &["Live Video", "Zoom", "Snapshot"]),
    ]
}
