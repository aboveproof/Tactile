use hidapi::{HidApi, HidDevice};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

pub const LOGITECH_VID: u16 = 0x046D;

const KNOWN_VENDORS: &[(u16, &str)] = &[
    (0x046D, "Logitech"),
    (0x1532, "Razer"),
    (0x1038, "SteelSeries"),
    (0x1B1C, "Corsair"),
    (0x258A, "Glorious"),
    (0x3710, "Pulsar"),
    (0x31E3, "Wooting"),
    (0x3434, "Keychron"),
    (0x0951, "HyperX"),
    (0x03F0, "HyperX"),
    (0x0B05, "ASUS ROG"),
    (0x1E7D, "Roccat"),
    (0x361D, "Finalmouse"),
    (0x3367, "Endgame Gear"),
    (0x3554, "Lamzu"),
    (0x373B, "ATK / VXE"),
    (0x248A, "Delux / AJAZZ"),
    (0x25A7, "Pulsar / Ninjutso"),
    (0x1D57, "Compx Wireless"),
    (0x3057, "Zowie"),
    (0x2516, "Cooler Master"),
    (0x0FD9, "Elgato"),
    (0xB58E, "Blue Microphones"),
    (0x14ED, "Shure"),
    (0x1235, "Focusrite"),
    (0x0909, "Audio-Technica"),
    (0x19F7, "Rode"),
    (0x054C, "Sony"),
    (0x045E, "Microsoft"),
    (0x057E, "Nintendo"),
    (0x2DC8, "8BitDo"),
    (0x28DE, "Valve"),
    (0x05AC, "Apple"),
    (0x413C, "Dell"),
    (0x17EF, "Lenovo"),
    (0x291A, "Anker"),
    (0x2E1A, "Insta360"),
    (0x3564, "OBSBOT"),
    (0x1E71, "NZXT"),
    (0x04D9, "Ducky"),
    (0x19F5, "NuPhy"),
    (0x3151, "Epomaker"),
    (0x320F, "Akko"),
    (0x3142, "Fifine"),
    (0x1395, "Sennheiser"),
    (0x10F5, "Turtle Beach"),
    (0x9886, "Astro"),
];

// HID++ 2.0 report IDs
const HIDPP_SHORT_REPORT: u8 = 0x10;
const HIDPP_LONG_REPORT: u8 = 0x11;
const HIDPP_DEVICE_INDEX_WIRED: u8 = 0xFF;
const SW_ID: u8 = 0x0A;

// Well-known HID++ 2.0 feature IDs
const FEAT_BATTERY_STATUS: u16 = 0x1000;
const FEAT_UNIFIED_BATTERY: u16 = 0x1004;
const FEAT_REPROG_CONTROLS_V4: u16 = 0x1B04;
const FEAT_ADJUSTABLE_DPI: u16 = 0x2201;
const FEAT_REPORT_RATE: u16 = 0x8060;
const FEAT_RGB_EFFECTS: u16 = 0x8071;
const FEAT_ONBOARD_PROFILES: u16 = 0x8100;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceSummary {
    pub id: String,
    pub name: String,
    pub vendor: String,
    pub product_id: u16,
    pub vendor_id: u16,
    pub kind: String, // "mouse" | "keyboard" | "headset" | "microphone" | "camera" | "gamepad"
    pub backend: String, // "hid++" | "corsair-hid" | "openrazer-hid" | "rivalcfg-hid" | "usb-hid" | "demo"
    pub connected: bool,
    pub wireless: bool,
    pub recognized: bool,
    pub custom_image: Option<String>,
    pub battery_percent: Option<u8>,
    pub onboard_mode: bool,
    pub active_dpi: u16,
    pub polling_rate: u16,
    pub rgb_enabled: bool,
    pub rgb_color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ButtonMapping {
    pub id: u8,
    pub cid: u16,
    pub label: String,
    pub action: String, // "left_click" | "right_click" | "middle_click" | "back" | "forward" | "dpi_up" | "dpi_down" | "dpi_shift" | "profile_cycle" | "scroll_left" | "scroll_right" | "disabled" | "key:<name>"
}

fn default_lod() -> u8 {
    1
}
fn default_debounce() -> u8 {
    4
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceConfig {
    pub device_id: String,
    pub name: String,
    pub dpi_stages: Vec<u16>,
    pub active_stage: usize,
    pub polling_rate: u16,
    pub onboard_mode: bool,
    pub onboard_slot: u8,
    pub rgb_enabled: bool,
    pub rgb_mode: String, // "fixed" | "breathing" | "cycle" | "off"
    pub rgb_color: String,
    pub rgb_brightness: u8,
    #[serde(default = "default_lod")]
    pub lod_mm: u8,
    #[serde(default = "default_debounce")]
    pub debounce_ms: u8,
    #[serde(default)]
    pub motion_sync: bool,
    #[serde(default)]
    pub angle_snapping: bool,
    #[serde(default)]
    pub ripple_control: bool,
    pub buttons: Vec<ButtonMapping>,
}

pub fn known_logitech_device(pid: u16) -> Option<(&'static str, &'static str, bool)> {
    // (Display Name, kind, wireless)
    match pid {
        0xC08B => Some(("G502 HERO", "mouse", false)),
        0xC07D => Some(("G502 Proteus Core", "mouse", false)),
        0xC332 => Some(("G502 Proteus Spectrum", "mouse", false)),
        0xC092 => Some(("G203 LIGHTSYNC", "mouse", false)),
        0xC084 => Some(("G203 Prodigy", "mouse", false)),
        0xC083 => Some(("G403 Prodigy", "mouse", false)),
        0xC08F => Some(("G403 HERO", "mouse", false)),
        0xC094 => Some(("G Pro X Superlight (Wired)", "mouse", false)),
        0xC099 => Some(("G502 X", "mouse", false)),
        0xC539 => Some(("Lightspeed Receiver (G Pro / G903)", "mouse", true)),
        0xC53F => Some(("Lightspeed Receiver (G305)", "mouse", true)),
        0xC547 => Some(("Lightspeed Receiver (G Pro X Superlight)", "mouse", true)),
        0xC54D => Some(("Lightspeed Receiver (G Pro X Superlight 2)", "mouse", true)),
        0xC545 => Some(("Lightspeed Receiver (G502 X Plus)", "mouse", true)),
        0xC33F => Some(("G815 Mechanical Keyboard", "keyboard", false)),
        0xC339 => Some(("G Pro Keyboard", "keyboard", false)),
        0x0AAA => Some(("G Pro X Headset", "headset", false)),
        0x0ABA => Some(("G Pro X Wireless Headset", "headset", true)),
        _ => None,
    }
}

pub fn default_g502_buttons() -> Vec<ButtonMapping> {
    vec![
        ButtonMapping { id: 0, cid: 0x0050, label: "Left Click".into(), action: "left_click".into() },
        ButtonMapping { id: 1, cid: 0x0051, label: "Right Click".into(), action: "right_click".into() },
        ButtonMapping { id: 2, cid: 0x0052, label: "Middle Click".into(), action: "middle_click".into() },
        ButtonMapping { id: 3, cid: 0x0053, label: "Back (G4)".into(), action: "back".into() },
        ButtonMapping { id: 4, cid: 0x0056, label: "Forward (G5)".into(), action: "forward".into() },
        ButtonMapping { id: 5, cid: 0x00D0, label: "DPI Shift (Sniper)".into(), action: "dpi_shift".into() },
        ButtonMapping { id: 6, cid: 0x005B, label: "DPI Down (G7)".into(), action: "dpi_down".into() },
        ButtonMapping { id: 7, cid: 0x005D, label: "DPI Up (G8)".into(), action: "dpi_up".into() },
        ButtonMapping { id: 8, cid: 0x005E, label: "Profile Cycle (G9)".into(), action: "profile_cycle".into() },
        ButtonMapping { id: 9, cid: 0x005A, label: "Scroll Left".into(), action: "scroll_left".into() },
        ButtonMapping { id: 10, cid: 0x005C, label: "Scroll Right".into(), action: "scroll_right".into() },
    ]
}

pub fn default_device_config(device_id: &str, name: &str) -> DeviceConfig {
    DeviceConfig {
        device_id: device_id.to_string(),
        name: name.to_string(),
        dpi_stages: vec![400, 800, 1600, 3200],
        active_stage: 1,
        polling_rate: 1000,
        onboard_mode: true,
        onboard_slot: 1,
        rgb_enabled: true,
        rgb_mode: "fixed".into(),
        rgb_color: "#00b8fc".into(),
        rgb_brightness: 80,
        lod_mm: 1,
        debounce_ms: 4,
        motion_sync: false,
        angle_snapping: false,
        ripple_control: false,
        buttons: default_g502_buttons(),
    }
}

/// Known non-Logitech exact VID:PID models so generic OEM USB strings get clean model names.
pub fn known_usb_device(vid: u16, pid: u16) -> Option<(&'static str, &'static str, &'static str, bool)> {
    // (Display Name, Vendor, kind, wireless)
    match (vid, pid) {
        (0x1B1C, 0x0A50) | (0x1B1C, 0x0A51) => Some(("Corsair Void Elite Wireless", "Corsair", "headset", true)),
        (0x1B1C, 0x0A6B) | (0x1B1C, 0x0A6C) => Some(("Corsair HS80 RGB Wireless", "Corsair", "headset", true)),
        (0x0C45, 0x8006) => Some(("Tecware Phantom Low Profile", "Tecware", "keyboard", false)),
        (0x31E3, 0x1310) | (0x31E3, 0x1312) => Some(("Wooting 60HE", "Wooting", "keyboard", false)),
        (0x31E3, 0x1320) => Some(("Wooting 80HE", "Wooting", "keyboard", false)),
        (0x054C, 0x0CE6) => Some(("PlayStation DualSense", "Sony", "gamepad", true)),
        (0x054C, 0x0DF2) => Some(("PlayStation DualSense Edge", "Sony", "gamepad", true)),
        (0x045E, 0x0B12) | (0x045E, 0x0B13) => Some(("Xbox Wireless Controller", "Microsoft", "gamepad", true)),
        (0x057E, 0x2009) => Some(("Nintendo Switch Pro Controller", "Nintendo", "gamepad", true)),
        _ => None,
    }
}

/// Lightweight USB VID:PID set for background hotplug detection (zero device opens).
pub fn usb_device_signature() -> Vec<(u16, u16)> {
    let mut list: Vec<(u16, u16)> = Vec::new();
    if let Ok(api) = HidApi::new() {
        for info in api.device_list() {
            let key = (info.vendor_id(), info.product_id());
            if !list.contains(&key) {
                list.push(key);
            }
        }
    }
    list.sort_unstable();
    list
}

/// Enumerate connected Logitech HID++ 2.0 and multi-brand USB HID peripherals via hidapi.
pub fn enumerate_hid_devices(
    configs: &HashMap<String, DeviceConfig>,
    overrides: &HashMap<String, crate::profiles::DeviceOverride>,
) -> Vec<DeviceSummary> {
    let mut found: Vec<DeviceSummary> = Vec::new();
    let mut seen_keys: Vec<(u16, u16)> = Vec::new();

    if let Ok(api) = HidApi::new() {
        for info in api.device_list() {
            let vid = info.vendor_id();
            let pid = info.product_id();
            let known_vendor = KNOWN_VENDORS.iter().find(|&&(v, _)| v == vid).map(|&(_, n)| n);
            let is_hidpp_page = info.usage_page() >= 0xFF00;
            let is_generic_input = info.usage_page() == 0x0001
                && matches!(info.usage(), 0x0002 | 0x0004 | 0x0005 | 0x0006);

            // Allow known vendors OR any generic USB mouse/keyboard/gamepad that has a real product name
            if known_vendor.is_none() && !is_generic_input {
                continue;
            }
            let known = if vid == LOGITECH_VID {
                known_logitech_device(pid)
            } else {
                None
            };
            if vid == LOGITECH_VID && !is_hidpp_page && known.is_none() {
                continue;
            }
            if vid != LOGITECH_VID && info.usage_page() != 0x0001 && !is_hidpp_page {
                continue;
            }
            let prod_raw = info.product_string().unwrap_or("").trim().to_string();
            let known_other = known_usb_device(vid, pid);
            // Filter generic/virtual/motherboard/chassis sub-interfaces BEFORE marking (vid, pid) as seen
            if vid != LOGITECH_VID && known_other.is_none() {
                let low = prod_raw.to_lowercase();
                let is_internal_controller = low.contains("ite device")
                    || low.contains("aura led")
                    || low.contains("aura ")
                    || low.contains("nuvoton")
                    || low.contains("ene ")
                    || low.contains("mystic light")
                    || low.contains("rgb fusion")
                    || low.contains("lighting controller")
                    || (vid == 0x0B05 && pid == 0x1866);
                if is_internal_controller
                    || low.is_empty()
                    || low == "hid interface"
                    || low == "usb input device"
                    || low.contains("hid-compliant")
                    || low.contains("virtual")
                    || low.contains("converted portable")
                    || low.contains("touchpad")
                    || low.contains("i2c")
                    || low.contains("acpi")
                {
                    continue;
                }
            }
            // Corsair Void Elite Wireless exposes audio on 0x0A50 and HID control on 0x0A51: merge into one card
            let canonical_pid = if vid == 0x1B1C && pid == 0x0A51 {
                0x0A50
            } else {
                pid
            };
            if seen_keys.contains(&(vid, canonical_pid)) {
                continue;
            }
            seen_keys.push((vid, canonical_pid));

            let vendor_name = known_other
                .map(|(_, v, _, _)| v)
                .or(known_vendor)
                .or_else(|| {
                    info.manufacturer_string()
                        .map(|s| s.trim())
                        .filter(|s| !s.is_empty())
                })
                .unwrap_or("USB Peripheral");

            let recognized = known.is_some() || known_other.is_some();

            let (mut name, mut kind, wireless) = match (known, known_other) {
                (Some((n, k, w)), _) => (n.to_string(), k.to_string(), w),
                (_, Some((n, _, k, w))) => (n.to_string(), k.to_string(), w),
                (None, None) => {
                    let prod = prod_raw;
                    let lower = prod.to_lowercase();
                    let guessed_kind = if info.usage_page() == 0x0001
                        && matches!(info.usage(), 0x0004 | 0x0005)
                        || lower.contains("controller")
                        || lower.contains("gamepad")
                        || lower.contains("dualsense")
                        || lower.contains("dualshock")
                        || lower.contains("xbox")
                        || lower.contains("8bitdo")
                        || lower.contains("wolverine")
                    {
                        "gamepad"
                    } else if lower.contains("webcam")
                        || lower.contains("camera")
                        || lower.contains("brio")
                        || lower.contains("c920")
                        || lower.contains("c922")
                        || lower.contains("facecam")
                        || lower.contains("streamcam")
                        || lower.contains("kiyo")
                    {
                        "camera"
                    } else if lower.contains("microphone")
                        || lower.contains("yeti")
                        || lower.contains("quadcast")
                        || lower.contains("seiren")
                        || lower.contains("wave:")
                        || lower.contains("wave ")
                        || lower.contains("shure")
                        || lower.contains("fifine")
                        || lower.contains("scarlett")
                        || lower.contains("podmic")
                    {
                        "microphone"
                    } else if info.usage_page() == 0x0001 && info.usage() == 0x0006
                        || lower.contains("keyboard")
                        || lower.contains("wooting")
                        || lower.contains("keychron")
                        || lower.contains("huntsman")
                        || lower.contains("blackwidow")
                        || lower.contains("apex ")
                        || lower.contains("k70")
                        || lower.contains("k100")
                        || lower.contains("alloy")
                        || lower.contains("ducky")
                        || lower.contains("nuphy")
                        || lower.contains("epomaker")
                        || lower.contains("mx keys")
                    {
                        "keyboard"
                    } else if lower.contains("headset")
                        || lower.contains("void")
                        || lower.contains("audio")
                        || lower.contains("arctis")
                        || lower.contains("virtuoso")
                        || lower.contains("cloud ")
                        || lower.contains("blackshark")
                        || lower.contains("kraken")
                        || lower.contains("barracuda")
                        || lower.contains("hs80")
                        || lower.contains("hs70")
                        || lower.contains("astro")
                    {
                        "headset"
                    } else {
                        "mouse"
                    };
                    (
                        if prod.is_empty() {
                            format!("{} Device ({:04X})", vendor_name, pid)
                        } else {
                            prod
                        },
                        guessed_kind.to_string(),
                        lower.contains("wireless") || lower.contains("receiver") || lower.contains("dongle"),
                    )
                }
            };

            let id = if vid == LOGITECH_VID {
                format!("logitech-{:04x}", pid)
            } else {
                format!("usb-{:04x}-{:04x}", vid, pid)
            };

            let mut custom_image = None;
            if let Some(ov) = overrides.get(&id) {
                if ov.hidden {
                    continue;
                }
                if let Some(ref cn) = ov.custom_name {
                    name = cn.clone();
                }
                if let Some(ref ck) = ov.custom_kind {
                    kind = ck.clone();
                }
                custom_image = ov.custom_image.clone();
            }

            let cfg = configs.get(&id);
            let live_dpi = if vid == LOGITECH_VID && kind == "mouse" {
                read_hidpp_dpi(pid).ok()
            } else {
                None
            };
            let active_dpi = live_dpi
                .or_else(|| cfg.and_then(|c| c.dpi_stages.get(c.active_stage).copied()))
                .unwrap_or(800);

            let battery_percent = if vid == LOGITECH_VID && wireless {
                query_hidpp_battery(&api, pid).ok().flatten()
            } else if vid == crate::corsair_headset::CORSAIR_VID && kind == "headset" {
                crate::corsair_headset::read_corsair_void_battery(pid)
                    .ok()
                    .and_then(|t| t.battery_percent)
            } else if vid == crate::razer_hid::RAZER_VID && wireless {
                crate::razer_hid::read_razer_battery(pid).ok()
            } else if crate::compx_hid::COMPX_VIDS.contains(&vid) && wireless {
                crate::compx_hid::read_compx_battery(vid, pid).ok()
            } else if vid == crate::headset_hid::STEELSERIES_VID && kind == "headset" && wireless {
                crate::headset_hid::read_steelseries_headset_battery(pid).ok()
            } else if (vid == crate::headset_hid::HYPERX_KINGSTON_VID
                || vid == crate::headset_hid::HYPERX_HP_VID)
                && kind == "headset"
                && wireless
            {
                crate::headset_hid::read_hyperx_headset_battery(vid, pid).ok()
            } else {
                None
            };

            let backend_label = if vid == LOGITECH_VID {
                "hid++"
            } else if vid == crate::corsair_headset::CORSAIR_VID && kind == "headset" {
                "corsair-hid"
            } else if vid == crate::corsair_mouse_hid::CORSAIR_VID && kind == "mouse" {
                "corsair-mouse-hid"
            } else if vid == crate::razer_hid::RAZER_VID {
                "openrazer-hid"
            } else if vid == crate::steelseries_hid::STEELSERIES_VID && kind == "headset" {
                "headset-hid"
            } else if vid == crate::steelseries_hid::STEELSERIES_VID {
                "rivalcfg-hid"
            } else if vid == crate::glorious_hid::GLORIOUS_VID {
                "sinowealth-hid"
            } else if crate::compx_hid::COMPX_VIDS.contains(&vid) {
                "compx-hid"
            } else {
                "usb-hid"
            };

            found.push(DeviceSummary {
                id,
                name,
                vendor: vendor_name.into(),
                product_id: pid,
                vendor_id: vid,
                kind,
                backend: backend_label.into(),
                connected: true,
                wireless,
                recognized,
                custom_image,
                battery_percent,
                onboard_mode: cfg.map(|c| c.onboard_mode).unwrap_or(true),
                active_dpi,
                polling_rate: cfg.map(|c| c.polling_rate).unwrap_or(1000),
                rgb_enabled: cfg.map(|c| c.rgb_enabled).unwrap_or(true),
                rgb_color: cfg
                    .map(|c| c.rgb_color.clone())
                    .unwrap_or_else(|| "#FFFFFF".into()),
            });
        }
    }

    found
}

fn open_hidpp_interface(api: &HidApi, pid: u16) -> Result<HidDevice, String> {
    // Priority 1: HID++ 2.0 LONG report collection (usage_page 0xFF00, usage 0x0002 -> 20-byte 0x11 reports!)
    for info in api.device_list() {
        if info.vendor_id() == LOGITECH_VID
            && info.product_id() == pid
            && info.usage_page() == 0xFF00
            && info.usage() == 0x0002
        {
            if let Ok(dev) = info.open_device(api) {
                return Ok(dev);
            }
        }
    }
    // Priority 2: Any vendor usage_page >= 0xFF00 with usage == 0x0002
    for info in api.device_list() {
        if info.vendor_id() == LOGITECH_VID
            && info.product_id() == pid
            && info.usage_page() >= 0xFF00
            && info.usage() == 0x0002
        {
            if let Ok(dev) = info.open_device(api) {
                return Ok(dev);
            }
        }
    }
    // Priority 3: Fallback to any vendor-defined HID++ interface
    for info in api.device_list() {
        if info.vendor_id() == LOGITECH_VID
            && info.product_id() == pid
            && info.usage_page() >= 0xFF00
        {
            if let Ok(dev) = info.open_device(api) {
                return Ok(dev);
            }
        }
    }
    api.open(LOGITECH_VID, pid)
        .map_err(|e| format!("Could not open USB HID device {:04X}: {}", pid, e))
}

fn hidpp_request(
    dev: &HidDevice,
    device_idx: u8,
    feature_idx: u8,
    function_id: u8,
    params: &[u8],
) -> Result<[u8; 20], String> {
    let mut pkt = [0u8; 20];
    pkt[0] = HIDPP_LONG_REPORT;
    pkt[1] = device_idx;
    pkt[2] = feature_idx;
    pkt[3] = ((function_id & 0x0F) << 4) | (SW_ID & 0x0F);
    for (i, b) in params.iter().take(16).enumerate() {
        pkt[4 + i] = *b;
    }

    dev.write(&pkt)
        .map_err(|e| format!("HID++ write failed: {}", e))?;

    let mut buf = [0u8; 20];
    for _ in 0..16 {
        buf.fill(0);
        let n = dev
            .read_timeout(&mut buf, 200)
            .map_err(|e| format!("HID++ read failed: {}", e))?;
        if n == 0 {
            return Err("HID++ device timed out".into());
        }
        if n < 7 {
            continue;
        }
        // HID++ 2.0 error frame: report 0x11, matching device_idx, feat 0xFF, orig_feat == feature_idx
        if buf[0] == HIDPP_LONG_REPORT
            && buf[1] == device_idx
            && buf[2] == 0xFF
            && buf[3] == feature_idx
        {
            return Err(format!("HID++ error code 0x{:02X} for feature 0x{:02X}", buf[5], feature_idx));
        }
        if (buf[0] == HIDPP_LONG_REPORT || buf[0] == HIDPP_SHORT_REPORT)
            && buf[1] == device_idx
            && buf[2] == feature_idx
            && (buf[3] >> 4) == (function_id & 0x0F)
            && (buf[3] & 0x0F) == SW_ID
        {
            return Ok(buf);
        }
    }
    Err("No matching HID++ response received".into())
}

fn resolve_feature_with_idx(dev: &HidDevice, feature_id: u16) -> Result<(u8, u8), String> {
    let hi = ((feature_id >> 8) & 0xFF) as u8;
    let lo = (feature_id & 0xFF) as u8;
    for dev_idx in [HIDPP_DEVICE_INDEX_WIRED, 0x01u8] {
        if let Ok(resp) = hidpp_request(dev, dev_idx, 0x00, 0x00, &[hi, lo, 0x00]) {
            let idx = resp[4];
            if idx != 0 {
                return Ok((dev_idx, idx));
            }
        }
    }
    Err(format!("Feature 0x{:04X} not supported or device did not respond", feature_id))
}

fn resolve_feature_index(dev: &HidDevice, device_idx: u8, feature_id: u16) -> Result<u8, String> {
    let hi = ((feature_id >> 8) & 0xFF) as u8;
    let lo = (feature_id & 0xFF) as u8;
    let resp = hidpp_request(dev, device_idx, 0x00, 0x00, &[hi, lo, 0x00])?;
    let idx = resp[4];
    if idx == 0 {
        return Err(format!("Feature 0x{:04X} not supported by device", feature_id));
    }
    Ok(idx)
}

/// Read live DPI from a connected Logitech HID++ 2.0 mouse (feature 0x2201, fn 0x02 getSensorDpi).
pub fn read_hidpp_dpi(pid: u16) -> Result<u16, String> {
    let api = HidApi::new().map_err(|e| format!("hidapi init error: {}", e))?;
    let dev = open_hidpp_interface(&api, pid)?;
    let (dev_idx, feat_idx) = resolve_feature_with_idx(&dev, FEAT_ADJUSTABLE_DPI)?;
    let resp = hidpp_request(&dev, dev_idx, feat_idx, 0x02, &[0x00])?;
    let dpi = u16::from_be_bytes([resp[5], resp[6]]);
    Ok(dpi)
}

fn query_hidpp_battery(api: &HidApi, pid: u16) -> Result<Option<u8>, String> {
    let dev = open_hidpp_interface(api, pid)?;
    for dev_idx in [0x01u8, HIDPP_DEVICE_INDEX_WIRED] {
        if let Ok(feat_idx) = resolve_feature_index(&dev, dev_idx, FEAT_UNIFIED_BATTERY) {
            if let Ok(resp) = hidpp_request(&dev, dev_idx, feat_idx, 0x01, &[]) {
                if resp[4] <= 100 {
                    return Ok(Some(resp[4]));
                }
            }
        }
        if let Ok(feat_idx) = resolve_feature_index(&dev, dev_idx, FEAT_BATTERY_STATUS) {
            if let Ok(resp) = hidpp_request(&dev, dev_idx, feat_idx, 0x00, &[]) {
                if resp[4] <= 100 {
                    return Ok(Some(resp[4]));
                }
            }
        }
    }
    Ok(None)
}

/// Apply live DPI to a connected Logitech HID++ 2.0 mouse (feature 0x2201 ADJUSTABLE_DPI).
pub fn apply_hidpp_dpi(pid: u16, dpi: u16) -> Result<String, String> {
    let api = HidApi::new().map_err(|e| format!("hidapi init error: {}", e))?;
    let dev = open_hidpp_interface(&api, pid)?;
    // If device is locked in Onboard Mode (0x8100), switch to Host Mode so setSensorDpi takes effect immediately
    if let Ok((dev_idx, ob_idx)) = resolve_feature_with_idx(&dev, FEAT_ONBOARD_PROFILES) {
        if let Ok(mode_resp) = hidpp_request(&dev, dev_idx, ob_idx, 0x02, &[]) {
            if mode_resp[4] == 0x01 {
                let _ = hidpp_request(&dev, dev_idx, ob_idx, 0x01, &[0x02]);
            }
        }
    }
    let (dev_idx, feat_idx) = resolve_feature_with_idx(&dev, FEAT_ADJUSTABLE_DPI)?;
    let hi = ((dpi >> 8) & 0xFF) as u8;
    let lo = (dpi & 0xFF) as u8;
    // Function 3 = setSensorDpi(sensorIdx=0, dpiHi, dpiLo)
    hidpp_request(&dev, dev_idx, feat_idx, 0x03, &[0x00, hi, lo])?;
    Ok(format!("Applied {} DPI live to hardware", dpi))
}

/// Apply live polling rate to a connected Logitech HID++ 2.0 mouse (feature 0x8060 REPORT_RATE).
pub fn apply_hidpp_polling_rate(pid: u16, rate_hz: u16) -> Result<String, String> {
    let interval_ms: u8 = match rate_hz {
        1000 => 1,
        500 => 2,
        250 => 4,
        125 => 8,
        _ => return Err(format!("Unsupported polling rate: {} Hz", rate_hz)),
    };
    let api = HidApi::new().map_err(|e| format!("hidapi init error: {}", e))?;
    let dev = open_hidpp_interface(&api, pid)?;
    let (dev_idx, feat_idx) = resolve_feature_with_idx(&dev, FEAT_REPORT_RATE)?;
    // Function 2 = setReportRate(interval_ms)
    hidpp_request(&dev, dev_idx, feat_idx, 0x02, &[interval_ms])?;
    Ok(format!("Applied {} Hz polling rate live to hardware", rate_hz))
}

/// Toggle Onboard Memory Mode (feature 0x8100 ONBOARD_PROFILES).
pub fn apply_hidpp_onboard_mode(pid: u16, enabled: bool, slot: u8) -> Result<String, String> {
    let api = HidApi::new().map_err(|e| format!("hidapi init error: {}", e))?;
    let dev = open_hidpp_interface(&api, pid)?;
    let (dev_idx, feat_idx) = resolve_feature_with_idx(&dev, FEAT_ONBOARD_PROFILES)?;
    // Function 1 = setMode(1 = onboard, 2 = host)
    let mode_byte = if enabled { 0x01 } else { 0x02 };
    hidpp_request(&dev, dev_idx, feat_idx, 0x01, &[mode_byte])?;
    if enabled {
        let clamped_slot = slot.clamp(1, 5);
        // Function 3 = setCurrentProfile(0x00, slot)
        let _ = hidpp_request(&dev, dev_idx, feat_idx, 0x03, &[0x00, clamped_slot]);
    }
    Ok(if enabled {
        format!("Onboard Memory Mode enabled (Slot {})", slot.clamp(1, 5))
    } else {
        "Software Host Mode enabled".into()
    })
}

/// Apply fixed RGB color across Logitech HID++ 2.0 RGB zones (feature 0x8071 RGB_EFFECTS).
pub fn apply_hidpp_rgb(pid: u16, enabled: bool, hex_color: &str) -> Result<String, String> {
    let (r, g, b) = parse_hex_rgb(hex_color)?;
    let api = HidApi::new().map_err(|e| format!("hidapi init error: {}", e))?;
    let dev = open_hidpp_interface(&api, pid)?;
    let (dev_idx, feat_idx) = resolve_feature_with_idx(&dev, FEAT_RGB_EFFECTS)?;
    let effect_type: u8 = if enabled { 0x01 } else { 0x00 }; // 0x01 = fixed, 0x00 = off
    let mut applied_zones = 0u8;
    for zone in [0x00u8, 0x01u8] {
        // Function 1 = setClusterEffect(zone, effect, r, g, b, ...)
        if hidpp_request(&dev, dev_idx, feat_idx, 0x01, &[zone, effect_type, r, g, b]).is_ok() {
            applied_zones += 1;
        }
    }
    if applied_zones == 0 {
        return Err("Device rejected HID++ RGB write".into());
    }
    Ok(if enabled {
        format!("Applied RGB {} live to hardware", hex_color)
    } else {
        "Disabled RGB LEDs live on hardware".into()
    })
}

/// Divert or remap a Logitech button CID via feature 0x1B04 (REPROG_CONTROLS_V4).
pub fn apply_hidpp_button_remap(pid: u16, cid: u16, action: &str) -> Result<String, String> {
    let api = HidApi::new().map_err(|e| format!("hidapi init error: {}", e))?;
    let dev = open_hidpp_interface(&api, pid)?;
    // Switch to host mode so REPROG_CONTROLS_V4 diversion takes effect immediately
    if let Ok((dev_idx, ob_idx)) = resolve_feature_with_idx(&dev, FEAT_ONBOARD_PROFILES) {
        if let Ok(mode_resp) = hidpp_request(&dev, dev_idx, ob_idx, 0x02, &[]) {
            if mode_resp[4] == 0x01 {
                let _ = hidpp_request(&dev, dev_idx, ob_idx, 0x01, &[0x02]);
            }
        }
    }
    let (dev_idx, feat_idx) = resolve_feature_with_idx(&dev, FEAT_REPROG_CONTROLS_V4)?;
    let cid_hi = ((cid >> 8) & 0xFF) as u8;
    let cid_lo = (cid & 0xFF) as u8;

    // Function 3 = setCidReporting(cidHi, cidLo, flags, remapHi, remapLo)
    // Setting divert=1 (bit 0) + dvalid=1 (bit 1) = 0x03 diverts the button so it does nothing in hardware
    if action.starts_with("macro:") {
        return Err("Macros run in software host mode; saved to profile".into());
    }
    let flags: u8 = if action == "disabled" { 0x03 } else { 0x02 };
    let (remap_hi, remap_lo) = match action {
        "left_click" => (0x00, 0x50),
        "right_click" => (0x00, 0x51),
        "middle_click" => (0x00, 0x52),
        "back" => (0x00, 0x53),
        "forward" => (0x00, 0x56),
        "dpi_up" => (0x00, 0x5D),
        "dpi_down" => (0x00, 0x5B),
        "dpi_shift" => (0x00, 0xD0),
        "profile_cycle" => (0x00, 0x5E),
        "scroll_left" => (0x00, 0x5A),
        "scroll_right" => (0x00, 0x5C),
        _ => (0x00, 0x00),
    };
    hidpp_request(
        &dev,
        dev_idx,
        feat_idx,
        0x03,
        &[cid_hi, cid_lo, flags, remap_hi, remap_lo],
    )?;
    Ok(format!("Updated button 0x{:04X} -> {} live on hardware", cid, action))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[ignore]
    fn probe_live_g502_hero() {
        let api = HidApi::new().expect("hidapi");
        for info in api.device_list() {
            if info.vendor_id() == LOGITECH_VID && info.product_id() == 0xC08B {
                println!(
                    "G502 iface={} usage_page=0x{:04X} usage=0x{:04X} path={:?}",
                    info.interface_number(),
                    info.usage_page(),
                    info.usage(),
                    info.path()
                );
            }
        }
        let dpi = read_hidpp_dpi(0xC08B);
        println!("LIVE G502 DPI READ: {:?}", dpi);
        assert!(dpi.is_ok(), "Expected live G502 HERO DPI read to succeed: {:?}", dpi);
    }
}

pub fn parse_hex_rgb(hex: &str) -> Result<(u8, u8, u8), String> {
    let clean = hex.trim().trim_start_matches('#');
    if !clean.is_ascii() || clean.len() != 6 {
        return Err("Color must be a 6-digit ASCII hex string (e.g. #FFFFFF)".into());
    }
    let r = u8::from_str_radix(&clean[0..2], 16).map_err(|_| "Invalid hex red")?;
    let g = u8::from_str_radix(&clean[2..4], 16).map_err(|_| "Invalid hex green")?;
    let b = u8::from_str_radix(&clean[4..6], 16).map_err(|_| "Invalid hex blue")?;
    Ok((r, g, b))
}
