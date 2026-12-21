//! Cross-platform Razer USB HID driver implementing the OpenRazer 90-byte feature report protocol.
//! Supports DPI, polling rate, static Chroma RGB, and wireless battery telemetry on Windows, Linux, and macOS.

use crate::hid_backend::parse_hex_rgb;
use hidapi::{HidApi, HidDevice};
use std::thread;
use std::time::Duration;

pub const RAZER_VID: u16 = 0x1532;

fn build_razer_report(
    tx_id: u8,
    command_class: u8,
    command_id: u8,
    args: &[u8],
) -> [u8; 91] {
    let mut pkt = [0u8; 91];
    // pkt[0] = 0x00 HID report ID
    pkt[1] = 0x00; // status: new command
    pkt[2] = tx_id;
    pkt[3] = 0x00; // remaining_packets hi
    pkt[4] = 0x00; // remaining_packets lo
    pkt[5] = 0x00; // protocol_type
    let len = args.len().min(80);
    pkt[6] = len as u8;
    pkt[7] = command_class;
    pkt[8] = command_id;
    for (i, &b) in args.iter().take(80).enumerate() {
        pkt[9 + i] = b;
    }
    // OpenRazer CRC: XOR of report bytes 2..88 (which are pkt[3..89])
    let mut crc = 0u8;
    for &b in &pkt[3..89] {
        crc ^= b;
    }
    pkt[89] = crc;
    pkt[90] = 0x00;
    pkt
}

fn open_razer_control(api: &HidApi, pid: u16) -> Result<HidDevice, String> {
    // Prefer vendor control usage page or interface 0
    for info in api.device_list() {
        if info.vendor_id() == RAZER_VID
            && info.product_id() == pid
            && (info.usage_page() >= 0xFF00 || info.interface_number() == 0)
        {
            if let Ok(dev) = info.open_device(api) {
                return Ok(dev);
            }
        }
    }
    api.open(RAZER_VID, pid)
        .map_err(|e| format!("Could not open Razer USB device {:04X}: {}", pid, e))
}

fn send_razer_command(
    pid: u16,
    command_class: u8,
    command_id: u8,
    args: &[u8],
) -> Result<[u8; 91], String> {
    let api = HidApi::new().map_err(|e| format!("hidapi init error: {}", e))?;
    let dev = open_razer_control(&api, pid)?;

    // Modern Razer mice (Viper V2/V3, DeathAdder V3, Basilisk V3) use tx_id 0x1F; older models use 0x3F
    for tx_id in [0x1Fu8, 0x3Fu8] {
        let pkt = build_razer_report(tx_id, command_class, command_id, args);
        if dev.send_feature_report(&pkt).is_err() {
            continue;
        }
        thread::sleep(Duration::from_millis(8));
        let mut resp = [0u8; 91];
        if dev.get_feature_report(&mut resp).is_ok() && resp[1] == 0x02 {
            // 0x02 = RAZER_CMD_SUCCESSFUL
            return Ok(resp);
        }
    }

    Err(format!(
        "Razer device {:04X} did not acknowledge command 0x{:02X}:0x{:02X}",
        pid, command_class, command_id
    ))
}

/// Set live X/Y DPI on a Razer mouse via OpenRazer command 0x04:0x05.
pub fn apply_razer_dpi(pid: u16, dpi: u16) -> Result<String, String> {
    let clamped = dpi.clamp(100, 30000);
    let hi = ((clamped >> 8) & 0xFF) as u8;
    let lo = (clamped & 0xFF) as u8;
    // [varstore=0x01, dpi_x_hi, dpi_x_lo, dpi_y_hi, dpi_y_lo, 0x00, 0x00]
    send_razer_command(pid, 0x04, 0x05, &[0x01, hi, lo, hi, lo, 0x00, 0x00])?;
    Ok(format!("Applied {} DPI live via OpenRazer HID", clamped))
}

/// Set live USB polling rate on a Razer mouse via OpenRazer command 0x00:0x05.
pub fn apply_razer_polling_rate(pid: u16, rate_hz: u16) -> Result<String, String> {
    let code: u8 = match rate_hz {
        1000 => 0x01,
        500 => 0x02,
        250 => 0x04,
        125 => 0x08,
        _ => return Err(format!("Unsupported Razer polling rate: {} Hz", rate_hz)),
    };
    send_razer_command(pid, 0x00, 0x05, &[code])?;
    Ok(format!("Applied {} Hz live via OpenRazer HID", rate_hz))
}

/// Set live static Chroma RGB color on a Razer device via Extended Matrix 0x0F:0x02.
pub fn apply_razer_rgb(pid: u16, enabled: bool, hex_color: &str) -> Result<String, String> {
    let (r, g, b) = parse_hex_rgb(hex_color)?;
    let effect_id: u8 = if enabled { 0x01 } else { 0x00 }; // 0x01 = static, 0x00 = none
    // [varstore=0x01, led_id=0x00 (all), effect_id, 0x00, 0x00, 0x01, r, g, b]
    send_razer_command(pid, 0x0F, 0x02, &[0x01, 0x00, effect_id, 0x00, 0x00, 0x01, r, g, b])?;
    Ok(if enabled {
        format!("Applied Razer Chroma {} live", hex_color)
    } else {
        "Disabled Razer Chroma LEDs live".into()
    })
}

/// Query wireless battery percentage from a Razer mouse/headset via OpenRazer command 0x07:0x80.
pub fn read_razer_battery(pid: u16) -> Result<u8, String> {
    let resp = send_razer_command(pid, 0x07, 0x80, &[0x00, 0x00])?;
    // resp[10] is raw battery 0..=255 (argument byte 1)
    let raw = resp[10] as u16;
    let pct = ((raw * 100) / 255).min(100) as u8;
    Ok(pct)
}
