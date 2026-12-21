//! Native Compx CX52850 / PAW3395 / PAW3950 USB HID mouse protocol codec.
//! Covers Pulsar (X2/X2V2/X2H/Xlite), Lamzu (Atlantis/Maya/Thorn), VGN/VXE (Dragonfly/R1),
//! ATK (F1/X1/Z1), WLmouse (Beast X), Darmoshark (M3), Zaopin (Z1/Z2), Scyrox (V8),
//! Ninjutso (Sora), AJAZZ (AJ139/AJ159), MCHOSE (A5/L7), and Delux (M800).
//!
//! Standard 17-byte Compx report packet (Report ID 0x08):
//!   [0x08, cmd, 0x00, addr_hi, addr_lo, len, data..., checksum]
//!   checksum = 0x55u8.wrapping_sub(sum(bytes[0..16]))

use hidapi::{HidApi, HidDevice};

pub const COMPX_VIDS: &[u16] = &[
    0x373B, // ATK / VXE / VGN
    0x3554, // Compx / Pulsar / Lamzu / WLmouse / Darmoshark / Scyrox / MCHOSE / Zaopin
    0x248A, // Maxxter / Delux / AJAZZ
    0x25A7, // Areson / Pulsar / Ninjutso
    0x1D57, // Xenta / generic Compx receivers
];

fn build_compx_packet(cmd: u8, addr: u16, data: &[u8]) -> [u8; 17] {
    let mut pkt = [0u8; 17];
    pkt[0] = 0x08;
    pkt[1] = cmd;
    pkt[2] = 0x00;
    pkt[3] = (addr >> 8) as u8;
    pkt[4] = (addr & 0xFF) as u8;
    let copy_len = data.len().min(10);
    pkt[5] = copy_len as u8;
    pkt[6..6 + copy_len].copy_from_slice(&data[..copy_len]);
    let sum: u8 = pkt[..16].iter().fold(0u8, |acc, &b| acc.wrapping_add(b));
    pkt[16] = 0x55u8.wrapping_sub(sum);
    pkt
}

fn open_compx_device(vid: u16, pid: u16) -> Result<HidDevice, String> {
    let api = HidApi::new().map_err(|e| format!("HID init failed: {}", e))?;
    for info in api.device_list() {
        if info.vendor_id() == vid && info.product_id() == pid && info.usage_page() >= 0xFF00 {
            if let Ok(dev) = info.open_device(&api) {
                return Ok(dev);
            }
        }
    }
    Err(format!(
        "Compx vendor HID control interface not accessible for {:04X}:{:04X}",
        vid, pid
    ))
}

fn send_on_handle(dev: &HidDevice, cmd: u8, addr: u16, data: &[u8]) -> Result<[u8; 17], String> {
    let pkt = build_compx_packet(cmd, addr, data);
    dev.write(&pkt)
        .map_err(|e| format!("Compx HID write failed: {}", e))?;
    let mut resp = [0u8; 17];
    let _ = dev.read_timeout(&mut resp, 250);
    Ok(resp)
}

fn send_compx(vid: u16, pid: u16, cmd: u8, addr: u16, data: &[u8]) -> Result<[u8; 17], String> {
    let dev = open_compx_device(vid, pid)?;
    send_on_handle(&dev, cmd, addr, data)
}

/// Write polling rate (125 / 250 / 500 / 1000 / 2000 / 4000 / 8000 Hz) to Compx PAW3395/3950 mouse.
pub fn apply_compx_polling_rate(vid: u16, pid: u16, hz: u16) -> Result<(), String> {
    let code: u8 = match hz {
        125 => 0x08,
        250 => 0x04,
        500 => 0x02,
        1000 => 0x01,
        2000 => 0x10,
        4000 => 0x20,
        8000 => 0x40,
        _ => 0x01,
    };
    let checksum = 0x55u8.wrapping_sub(code);
    send_compx(vid, pid, 0x07, 0x0000, &[code, checksum])?;
    Ok(())
}

pub fn encode_compx_dpi(dpi: u16) -> (u8, u8) {
    let clamped = dpi.clamp(100, 26000);
    let raw = (clamped / 50).saturating_sub(1);
    let step = (raw & 0xFF) as u8;
    let hi = ((raw >> 8) & 0xFF) as u8;
    (step, hi)
}

/// Write active stage DPI (100..=26000) to Compx PAW3395/3950 sensor register.
pub fn apply_compx_dpi(vid: u16, pid: u16, dpi: u16) -> Result<(), String> {
    let (step, hi) = encode_compx_dpi(dpi);
    let chk = 0x55u8.wrapping_sub(step.wrapping_add(step).wrapping_add(hi));
    send_compx(vid, pid, 0x07, 0x000C, &[step, step, hi, chk])?;
    Ok(())
}

/// Write Lift-Off Distance (1 = 1mm Low, 2 = 2mm High), Debounce ms (0..=16),
/// Motion Sync, Angle Snapping, and Ripple Control to Compx sensor registers.
pub fn apply_compx_sensor_tuning(
    vid: u16,
    pid: u16,
    lod_mm: u8,
    debounce_ms: u8,
    motion_sync: bool,
    angle_snapping: bool,
    ripple_control: bool,
) -> Result<(), String> {
    let dev = open_compx_device(vid, pid)?;
    let lod_val = if lod_mm <= 1 { 0x01 } else { 0x02 };
    let lod_chk = 0x55u8.wrapping_sub(lod_val);
    send_on_handle(&dev, 0x07, 0x000A, &[lod_val, lod_chk])?;

    let db = debounce_ms.min(16);
    let db_chk = 0x55u8.wrapping_sub(db);
    send_on_handle(&dev, 0x07, 0x00A9, &[db, db_chk])?;

    let flags: u8 = (if motion_sync { 0x01 } else { 0 })
        | (if angle_snapping { 0x02 } else { 0 })
        | (if ripple_control { 0x04 } else { 0 });
    let fl_chk = 0x55u8.wrapping_sub(flags);
    send_on_handle(&dev, 0x07, 0x00AB, &[flags, fl_chk])?;
    Ok(())
}

/// Read live wireless battery percentage (0..=100) from Compx receiver.
pub fn read_compx_battery(vid: u16, pid: u16) -> Result<u8, String> {
    let resp = send_compx(vid, pid, 0x04, 0x0000, &[])?;
    let pct = resp[6];
    if pct <= 100 && pct > 0 {
        Ok(pct)
    } else {
        Err("Battery telemetry not reported".into())
    }
}
