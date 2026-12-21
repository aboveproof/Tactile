//! Cross-platform SteelSeries USB HID driver based on the open-source rivalcfg protocol.
//! Supports DPI, polling rate, and static RGB on Rival, Aerox, Sensei, and Prime mice.

use crate::hid_backend::parse_hex_rgb;
use hidapi::{HidApi, HidDevice};

pub const STEELSERIES_VID: u16 = 0x1038;

fn open_steelseries_control(api: &HidApi, pid: u16) -> Result<HidDevice, String> {
    for info in api.device_list() {
        if info.vendor_id() == STEELSERIES_VID
            && info.product_id() == pid
            && (info.usage_page() >= 0xFF00 || info.interface_number() == 0)
        {
            if let Ok(dev) = info.open_device(api) {
                return Ok(dev);
            }
        }
    }
    api.open(STEELSERIES_VID, pid)
        .map_err(|e| format!("Could not open SteelSeries USB device {:04X}: {}", pid, e))
}

fn write_ss_packet(pid: u16, payload: &[u8]) -> Result<(), String> {
    let api = HidApi::new().map_err(|e| format!("hidapi init error: {}", e))?;
    let dev = open_steelseries_control(&api, pid)?;
    let mut buf = [0u8; 65];
    for (i, &b) in payload.iter().take(64).enumerate() {
        buf[1 + i] = b;
    }
    if dev.write(&buf).is_ok() {
        return Ok(());
    }
    dev.send_feature_report(&buf)
        .map_err(|e| format!("SteelSeries HID write failed: {}", e))
}

/// Set live DPI on a SteelSeries mouse (rivalcfg Rival 3 / Aerox 3 / Prime format).
pub fn apply_steelseries_dpi(pid: u16, dpi: u16) -> Result<String, String> {
    let clamped = dpi.clamp(100, 18000);
    let step = ((clamped / 100).max(1).min(180)) as u8;
    // Command 0x2D (Aerox/Rival 3 set CPI bank 1) + fallback 0x03 (classic Rival)
    if write_ss_packet(pid, &[0x2D, 0x01, 0x01, step]).is_err() {
        write_ss_packet(pid, &[0x03, 0x01, step])?;
    }
    Ok(format!("Applied {} DPI live via SteelSeries HID", clamped))
}

/// Set live USB polling rate on a SteelSeries mouse.
pub fn apply_steelseries_polling_rate(pid: u16, rate_hz: u16) -> Result<String, String> {
    let code: u8 = match rate_hz {
        1000 => 0x01,
        500 => 0x02,
        250 => 0x03,
        125 => 0x04,
        _ => return Err(format!("Unsupported SteelSeries polling rate: {} Hz", rate_hz)),
    };
    write_ss_packet(pid, &[0x04, 0x00, code])?;
    Ok(format!("Applied {} Hz live via SteelSeries HID", rate_hz))
}

/// Set live static RGB color on a SteelSeries mouse.
pub fn apply_steelseries_rgb(pid: u16, enabled: bool, hex_color: &str) -> Result<String, String> {
    let (r, g, b) = if enabled {
        parse_hex_rgb(hex_color)?
    } else {
        (0, 0, 0)
    };
    write_ss_packet(pid, &[0x05, 0x00, r, g, b])?;
    Ok(if enabled {
        format!("Applied SteelSeries RGB {} live", hex_color)
    } else {
        "Disabled SteelSeries LEDs live".into()
    })
}
