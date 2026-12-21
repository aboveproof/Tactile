use hidapi::{HidApi, HidDevice};
use serde::{Deserialize, Serialize};

pub const CORSAIR_VID: u16 = 0x1B1C;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CorsairHeadsetTelemetry {
    pub connected: bool,
    pub battery_percent: Option<u8>,
    pub charging: bool,
    pub mic_up: bool,
    pub raw_status: String,
}

fn candidate_control_pids(pid: u16) -> Vec<u16> {
    // Corsair Void Elite Wireless exposes display product on 0x0A50 and HID control iface=3 on 0x0A51
    match pid {
        0x0A50 => vec![0x0A51, 0x0A50],
        0x0A55 => vec![0x0A55, 0x0A56],
        _ => vec![pid],
    }
}

fn open_corsair_io(api: &HidApi, pid: u16, prefer_usage_page: u16) -> Result<HidDevice, String> {
    let pids = candidate_control_pids(pid);
    for &p in &pids {
        for info in api.device_list() {
            if info.vendor_id() == CORSAIR_VID
                && info.product_id() == p
                && info.usage_page() == prefer_usage_page
            {
                if let Ok(dev) = info.open_device(api) {
                    return Ok(dev);
                }
            }
        }
    }
    for &p in &pids {
        for info in api.device_list() {
            if info.vendor_id() == CORSAIR_VID
                && info.product_id() == p
                && info.usage_page() >= 0xFF00
            {
                if let Ok(dev) = info.open_device(api) {
                    return Ok(dev);
                }
            }
        }
    }
    Err(format!("Could not open Corsair headset {:04X}", pid))
}

/// Read live battery percentage, charging state, and mic-up state from Corsair Void / Void Elite Wireless.
pub fn read_corsair_void_battery(pid: u16) -> Result<CorsairHeadsetTelemetry, String> {
    let api = HidApi::new().map_err(|e| format!("hidapi init error: {}", e))?;
    // Output/Input control endpoint is usage_page 0xFFC5 (verified live on Void Elite 0x0A51 iface=3)
    let dev = open_corsair_io(&api, pid, 0xFFC5)?;

    let mut req = [0u8; 64];
    req[0] = 0xC9;
    req[1] = 0x64;
    dev.write(&req)
        .map_err(|e| format!("Corsair battery request failed: {}", e))?;

    let mut buf = [0u8; 64];
    for _ in 0..8 {
        buf.fill(0);
        let n = dev
            .read_timeout(&mut buf, 250)
            .map_err(|e| format!("Corsair battery read failed: {}", e))?;
        if n == 0 {
            break;
        }
        let (status_byte, batt_raw, flags_byte) = if n >= 5 && (buf[0] == 0x64 || buf[0] == 0xC9) {
            (buf[4], buf[2], buf[3])
        } else if n >= 6 && (buf[1] == 0x64 || buf[1] == 0xC9) {
            (buf[5], buf[3], buf[4])
        } else {
            continue;
        };

        let mic_up = (batt_raw & 0x80) != 0;
        let level = (batt_raw & 0x7F).min(100);
        let charging = status_byte == 0x04 || status_byte == 0x05;
        let disconnected = status_byte == 0x00 && level == 0;

        if disconnected {
            return Ok(CorsairHeadsetTelemetry {
                connected: false,
                battery_percent: None,
                charging: false,
                mic_up,
                raw_status: format!("Headset sleeping (0x{:02X})", flags_byte),
            });
        }

        return Ok(CorsairHeadsetTelemetry {
            connected: true,
            battery_percent: Some(level),
            charging,
            mic_up,
            raw_status: if status_byte == 0x05 {
                format!("Full ({}%)", level)
            } else if charging {
                format!("Charging ({}%)", level)
            } else {
                format!("Battery {}%", level)
            },
        });
    }

    Err("No telemetry response from Corsair Void receiver".into())
}

/// Set hardware sidetone level (0..=100) on Corsair Void / Void Elite Wireless.
pub fn apply_corsair_void_sidetone(pid: u16, percent: u8) -> Result<String, String> {
    let api = HidApi::new().map_err(|e| format!("hidapi init error: {}", e))?;
    let clamped = percent.min(100);
    let hw_level: u8 = 200 + ((clamped as u16 * 55) / 100) as u8;

    let mut pkt = [0u8; 64];
    pkt[0] = 0xFF;
    pkt[1] = 0x0B;
    pkt[2] = 0x00;
    pkt[3] = 0xFF;
    pkt[4] = 0x04;
    pkt[5] = 0x0E;
    pkt[6] = 0xFF;
    pkt[7] = 0x05;
    pkt[8] = 0x01;
    pkt[9] = 0x04;
    pkt[10] = 0x00;
    pkt[11] = hw_level;

    // Try 0xFF00 feature report first, then 0xFFC5 write
    if let Ok(dev) = open_corsair_io(&api, pid, 0xFF00) {
        if dev.send_feature_report(&pkt).is_ok() {
            return Ok(format!("Applied {}% sidetone live to Corsair headset", clamped));
        }
    }
    let dev = open_corsair_io(&api, pid, 0xFFC5)?;
    if dev.send_feature_report(&pkt).is_err() {
        dev.write(&pkt)
            .map_err(|e| format!("Corsair sidetone write failed: {}", e))?;
    }
    Ok(format!("Applied {}% sidetone live to Corsair headset", clamped))
}

/// Toggle Corsair Void earcup LEDs (on/off).
pub fn apply_corsair_void_led(pid: u16, enabled: bool) -> Result<String, String> {
    let api = HidApi::new().map_err(|e| format!("hidapi init error: {}", e))?;
    let dev = open_corsair_io(&api, pid, 0xFFC5)?;

    let mut pkt = [0u8; 64];
    pkt[0] = 0xC8;
    pkt[1] = if enabled { 0x00 } else { 0x01 };
    pkt[2] = 0x00;

    dev.write(&pkt)
        .map_err(|e| format!("Corsair LED write failed: {}", e))?;
    Ok(if enabled {
        "Enabled Corsair headset LEDs live".into()
    } else {
        "Disabled Corsair headset LEDs live".into()
    })
}

/// Toggle Corsair Void voice prompts (on/off).
pub fn apply_corsair_void_voice_prompts(pid: u16, enabled: bool) -> Result<String, String> {
    let api = HidApi::new().map_err(|e| format!("hidapi init error: {}", e))?;
    let dev = open_corsair_io(&api, pid, 0xFFC5)?;

    let mut pkt = [0u8; 64];
    pkt[0] = 0xCA;
    pkt[1] = if enabled { 0x02 } else { 0x03 };
    dev.write(&pkt)
        .map_err(|e| format!("Corsair voice prompt write failed: {}", e))?;
    Ok(format!(
        "Corsair voice prompts {}",
        if enabled { "enabled" } else { "disabled" }
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[ignore]
    fn probe_live_corsair_void() {
        let batt = read_corsair_void_battery(0x0A50);
        println!("LIVE CORSAIR VOID TELEMETRY: {:?}", batt);
        assert!(batt.is_ok(), "Expected live Corsair Void telemetry: {:?}", batt);
    }
}
