//! Native Glorious / Sinowealth (VID 0x258A) USB HID Feature Report codec.
//! Supports Model O, Model O-, Model D, Model D-, and Sinowealth OEM mice
//! using read-modify-write on HID Feature Report 0x04 (matching libratbag & gloriousctl).

use hidapi::{HidApi, HidDevice};

pub const GLORIOUS_VID: u16 = 0x258A;

fn open_glorious_control(pid: u16) -> Result<HidDevice, String> {
    let api = HidApi::new().map_err(|e| format!("HID init failed: {}", e))?;
    for info in api.device_list() {
        if info.vendor_id() == GLORIOUS_VID
            && info.product_id() == pid
            && (info.interface_number() == 1 || info.usage_page() >= 0xFF00)
        {
            if let Ok(dev) = info.open_device(&api) {
                return Ok(dev);
            }
        }
    }
    Err(format!(
        "Glorious Sinowealth HID control interface not found (258A:{:04X})",
        pid
    ))
}

pub fn encode_glorious_polling_code(hz: u16) -> u8 {
    match hz {
        125 => 0x01,
        250 => 0x02,
        500 => 0x03,
        _ => 0x04, // 1000 Hz
    }
}

pub fn encode_glorious_dpi_step(dpi: u16) -> u8 {
    let clamped = dpi.clamp(400, 12000);
    ((clamped / 100).saturating_sub(1)).clamp(3, 119) as u8
}

pub fn apply_glorious_dpi(pid: u16, dpi: u16) -> Result<String, String> {
    let dev = open_glorious_control(pid)?;
    let mut buf = [0u8; 520];
    buf[0] = 0x04;
    let n = dev
        .get_feature_report(&mut buf)
        .map_err(|e| format!("Glorious feature report read failed: {}", e))?;
    if n < 32 {
        return Err("Unexpected short Sinowealth feature report".into());
    }
    let step = encode_glorious_dpi_step(dpi);
    // Active stage 1 X/Y DPI bytes in Sinowealth report 0x04
    buf[13] = step;
    buf[14] = step;
    dev.send_feature_report(&buf[..n])
        .map_err(|e| format!("Glorious DPI write failed: {}", e))?;
    Ok(format!("Applied {} DPI over Sinowealth HID", dpi))
}

pub fn apply_glorious_polling_rate(pid: u16, hz: u16) -> Result<String, String> {
    let dev = open_glorious_control(pid)?;
    let mut buf = [0u8; 520];
    buf[0] = 0x04;
    let n = dev
        .get_feature_report(&mut buf)
        .map_err(|e| format!("Glorious feature report read failed: {}", e))?;
    if n < 32 {
        return Err("Unexpected short Sinowealth feature report".into());
    }
    buf[4] = encode_glorious_polling_code(hz);
    dev.send_feature_report(&buf[..n])
        .map_err(|e| format!("Glorious polling rate write failed: {}", e))?;
    Ok(format!("Applied {} Hz over Sinowealth HID", hz))
}

pub fn apply_glorious_sensor_tuning(
    pid: u16,
    lod_mm: u8,
    debounce_ms: u8,
) -> Result<String, String> {
    let dev = open_glorious_control(pid)?;
    let mut buf = [0u8; 520];
    buf[0] = 0x04;
    let n = dev
        .get_feature_report(&mut buf)
        .map_err(|e| format!("Glorious feature report read failed: {}", e))?;
    if n < 140 {
        return Err("Unexpected short Sinowealth feature report".into());
    }
    // Sinowealth debounce (4..=16 ms, stored as ms / 2) and LOD (0x01 = 2mm, 0x02 = 3mm)
    buf[134] = (debounce_ms.clamp(4, 16) / 2).max(2);
    buf[135] = if lod_mm <= 1 { 0x01 } else { 0x02 };
    dev.send_feature_report(&buf[..n])
        .map_err(|e| format!("Glorious sensor write failed: {}", e))?;
    Ok(format!(
        "Applied LOD {}mm · {}ms debounce over Sinowealth HID",
        lod_mm, debounce_ms
    ))
}
