//! Native Corsair Mouse USB HID protocol codec (0x1B1C).
//! Supports DPI and polling rate writes for Corsair Dark Core, M65, Harpoon, Sabre, Katar,
//! Nightsword, Scimitar, and M75 mice over standard 64-byte vendor HID packets.

use hidapi::{HidApi, HidDevice};

pub const CORSAIR_VID: u16 = 0x1B1C;

fn open_corsair_mouse(pid: u16) -> Result<HidDevice, String> {
    let api = HidApi::new().map_err(|e| format!("HID init failed: {}", e))?;
    for info in api.device_list() {
        if info.vendor_id() == CORSAIR_VID
            && info.product_id() == pid
            && info.usage_page() >= 0xFF00
        {
            if let Ok(dev) = info.open_device(&api) {
                return Ok(dev);
            }
        }
    }
    Err(format!("Corsair mouse HID interface not found (1B1C:{:04X})", pid))
}

pub fn apply_corsair_mouse_dpi(pid: u16, dpi: u16) -> Result<(), String> {
    let dev = open_corsair_mouse(pid)?;
    let clamped = dpi.clamp(100, 26000);
    // Corsair Bragi/Legacy DPI register write (0x08 0x01 0x1F)
    let mut pkt = [0u8; 65];
    pkt[0] = 0x00;
    pkt[1] = 0x08;
    pkt[2] = 0x01;
    pkt[3] = 0x1F;
    pkt[4] = 0x00;
    pkt[5] = (clamped & 0xFF) as u8;
    pkt[6] = (clamped >> 8) as u8;
    dev.write(&pkt)
        .map_err(|e| format!("Corsair mouse DPI write failed: {}", e))?;
    Ok(())
}

pub fn apply_corsair_mouse_polling_rate(pid: u16, hz: u16) -> Result<(), String> {
    let dev = open_corsair_mouse(pid)?;
    let code: u8 = match hz {
        125 => 0x01,
        250 => 0x02,
        500 => 0x03,
        1000 => 0x04,
        2000 => 0x05,
        4000 => 0x06,
        8000 => 0x07,
        _ => 0x04,
    };
    let mut pkt = [0u8; 65];
    pkt[0] = 0x00;
    pkt[1] = 0x08;
    pkt[2] = 0x01;
    pkt[3] = 0x01;
    pkt[4] = 0x00;
    pkt[5] = code;
    dev.write(&pkt)
        .map_err(|e| format!("Corsair mouse polling write failed: {}", e))?;
    Ok(())
}
