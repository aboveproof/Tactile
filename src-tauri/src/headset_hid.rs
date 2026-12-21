//! Universal multi-brand wireless headset HID codec (modeled after Sapd/HeadsetControl).
//! Supports live battery and sidetone queries for:
//! - SteelSeries Arctis 7 / 7+ / Nova 7 / Pro Wireless (VID 0x1038)
//! - HyperX Cloud Flight / Cloud II Wireless (VID 0x0951 / 0x03F0)
//! - Corsair Void / HS70 / HS80 (delegates to corsair_headset.rs)

use hidapi::{HidApi, HidDevice};

pub const STEELSERIES_VID: u16 = 0x1038;
pub const HYPERX_KINGSTON_VID: u16 = 0x0951;
pub const HYPERX_HP_VID: u16 = 0x03F0;

fn open_vendor_headset(vid: u16, pid: u16) -> Result<HidDevice, String> {
    let api = HidApi::new().map_err(|e| format!("HID init failed: {}", e))?;
    for info in api.device_list() {
        if info.vendor_id() == vid && info.product_id() == pid && info.usage_page() >= 0xFF00 {
            if let Ok(dev) = info.open_device(&api) {
                return Ok(dev);
            }
        }
    }
    Err(format!(
        "Headset HID control interface not accessible ({:04X}:{:04X})",
        vid, pid
    ))
}

/// Parse SteelSeries Arctis/Nova battery response byte into 0..=100%.
/// `is_bar_scale` is true for Nova 7 / 7+ packets (0..=4 bars) and false for Arctis 7 (0..=100%).
pub fn parse_arctis_battery(resp: &[u8], is_bar_scale: bool) -> Option<u8> {
    if resp.len() < 4 {
        return None;
    }
    let raw = resp[2];
    if raw == 0 {
        return None;
    }
    if is_bar_scale {
        if raw <= 4 {
            return Some(raw.saturating_mul(25).min(100));
        }
        return if raw <= 100 { Some(raw) } else { None };
    }
    if raw <= 100 {
        Some(raw)
    } else {
        None
    }
}

/// Query live battery percentage from supported SteelSeries Arctis / Nova wireless headsets.
pub fn read_steelseries_headset_battery(pid: u16) -> Result<u8, String> {
    let dev = open_vendor_headset(STEELSERIES_VID, pid)?;
    // Arctis 7 / Pro Wireless battery request (0x06 0x18) -> 0..=100%
    let mut pkt = [0u8; 32];
    pkt[0] = 0x06;
    pkt[1] = 0x18;
    if dev.write(&pkt).is_ok() {
        let mut resp = [0u8; 32];
        if let Ok(n) = dev.read_timeout(&mut resp, 250) {
            if let Some(pct) = parse_arctis_battery(&resp[..n], false) {
                return Ok(pct);
            }
        }
    }
    // Nova 7 / Arctis 7+ battery request (0x00 0xB0) -> 0..=4 bar scale
    let mut nova_pkt = [0u8; 65];
    nova_pkt[0] = 0x00;
    nova_pkt[1] = 0xB0;
    dev.write(&nova_pkt)
        .map_err(|e| format!("SteelSeries battery write failed: {}", e))?;
    let mut resp = [0u8; 64];
    let n = dev
        .read_timeout(&mut resp, 250)
        .map_err(|e| format!("SteelSeries battery read failed: {}", e))?;
    parse_arctis_battery(&resp[..n], true).ok_or_else(|| "Headset battery not reported".into())
}

/// Write hardware sidetone (0..=100) to supported SteelSeries Arctis / Nova headsets.
pub fn apply_steelseries_sidetone(pid: u16, level: u8) -> Result<String, String> {
    let dev = open_vendor_headset(STEELSERIES_VID, pid)?;
    let clamped = level.min(100);
    let scaled = ((clamped as u16 * 18) / 100) as u8; // Arctis range 0x00..=0x12
    let mut pkt = [0u8; 32];
    pkt[0] = 0x06;
    pkt[1] = 0x35;
    pkt[2] = 0x01;
    pkt[3] = 0x00;
    pkt[4] = scaled;
    dev.write(&pkt)
        .map_err(|e| format!("SteelSeries sidetone write failed: {}", e))?;
    Ok(format!("Applied {}% sidetone over SteelSeries HID", clamped))
}

/// Query live battery percentage from HyperX Cloud Flight / Cloud II Wireless.
pub fn read_hyperx_headset_battery(vid: u16, pid: u16) -> Result<u8, String> {
    let dev = open_vendor_headset(vid, pid)?;
    let mut pkt = [0u8; 20];
    pkt[0] = 0x21;
    pkt[1] = 0xFF;
    pkt[2] = 0x05;
    dev.write(&pkt)
        .map_err(|e| format!("HyperX battery write failed: {}", e))?;
    let mut resp = [0u8; 20];
    let n = dev
        .read_timeout(&mut resp, 250)
        .map_err(|e| format!("HyperX battery read failed: {}", e))?;
    if n >= 8 && resp[7] > 0 && resp[7] <= 100 {
        return Ok(resp[7]);
    }
    Err("HyperX battery not reported".into())
}
