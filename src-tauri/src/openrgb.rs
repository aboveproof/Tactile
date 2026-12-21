use crate::hid_backend::parse_hex_rgb;
use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::net::{IpAddr, SocketAddr, TcpStream, ToSocketAddrs};
use std::time::Duration;

const OPENRGB_MAGIC: &[u8; 4] = b"ORGB";
const PKT_REQUEST_CONTROLLER_COUNT: u32 = 0;
const PKT_REQUEST_CONTROLLER_DATA: u32 = 1;
const PKT_SET_CLIENT_NAME: u32 = 50;
const PKT_UPDATE_LEDS: u32 = 1050;
const PKT_SET_CUSTOM_MODE: u32 = 1100;
const MAX_READ_BYTES: usize = 256 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OpenRgbController {
    pub index: u32,
    pub name: String,
    pub device_type: String,
    pub led_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OpenRgbStatus {
    pub connected: bool,
    pub endpoint: String,
    pub controller_count: u32,
    pub controllers: Vec<OpenRgbController>,
    pub message: String,
}

fn is_allowed_openrgb_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => {
            if v4.is_loopback() {
                return true;
            }
            if v4.is_link_local() || v4.is_unspecified() || v4.is_multicast() || v4.is_broadcast() {
                return false;
            }
            v4.is_private()
        }
        IpAddr::V6(v6) => {
            if v6.is_loopback() {
                return true;
            }
            let seg0 = v6.segments()[0];
            (seg0 & 0xfe00) == 0xfc00
        }
    }
}

pub fn validate_openrgb_target(host: &str, port: u16) -> Result<SocketAddr, String> {
    let trimmed = host.trim();
    if trimmed.is_empty() || trimmed.len() > 128 {
        return Err("Invalid OpenRGB host".into());
    }
    if port < 1024 {
        return Err("OpenRGB port must be >= 1024".into());
    }
    let endpoint = format!("{}:{}", trimmed, port);
    let mut addrs = endpoint
        .to_socket_addrs()
        .map_err(|_| format!("Could not resolve OpenRGB host '{}'", trimmed))?;
    let addr = addrs
        .next()
        .ok_or_else(|| format!("No address resolved for '{}'", trimmed))?;
    if !is_allowed_openrgb_ip(addr.ip()) {
        return Err("OpenRGB host must be localhost or a private LAN IP".into());
    }
    Ok(addr)
}

fn write_packet(stream: &mut TcpStream, dev_idx: u32, pkt_id: u32, payload: &[u8]) -> Result<(), String> {
    let mut header = Vec::with_capacity(16 + payload.len());
    header.extend_from_slice(OPENRGB_MAGIC);
    header.extend_from_slice(&dev_idx.to_le_bytes());
    header.extend_from_slice(&pkt_id.to_le_bytes());
    header.extend_from_slice(&(payload.len() as u32).to_le_bytes());
    header.extend_from_slice(payload);
    stream
        .write_all(&header)
        .map_err(|e| format!("OpenRGB write error: {}", e))
}

fn read_packet(stream: &mut TcpStream) -> Result<(u32, Vec<u8>), String> {
    let mut header = [0u8; 16];
    stream
        .read_exact(&mut header)
        .map_err(|e| format!("OpenRGB read error: {}", e))?;
    if &header[0..4] != OPENRGB_MAGIC {
        return Err("Invalid OpenRGB packet header".into());
    }
    let pkt_id = u32::from_le_bytes([header[8], header[9], header[10], header[11]]);
    let size = u32::from_le_bytes([header[12], header[13], header[14], header[15]]) as usize;
    if size > MAX_READ_BYTES {
        return Err("OpenRGB response exceeded size cap".into());
    }
    let mut payload = vec![0u8; size];
    if !payload.is_empty() {
        stream
            .read_exact(&mut payload)
            .map_err(|e| format!("OpenRGB payload error: {}", e))?;
    }
    Ok((pkt_id, payload))
}

fn read_u16_le(buf: &[u8], off: &mut usize) -> Option<u16> {
    if *off + 2 > buf.len() {
        return None;
    }
    let v = u16::from_le_bytes([buf[*off], buf[*off + 1]]);
    *off += 2;
    Some(v)
}

fn read_u32_le(buf: &[u8], off: &mut usize) -> Option<u32> {
    if *off + 4 > buf.len() {
        return None;
    }
    let v = u32::from_le_bytes([buf[*off], buf[*off + 1], buf[*off + 2], buf[*off + 3]]);
    *off += 4;
    Some(v)
}

fn read_orgb_string(buf: &[u8], off: &mut usize) -> Option<String> {
    let len = read_u16_le(buf, off)? as usize;
    if *off + len > buf.len() {
        return None;
    }
    let slice = &buf[*off..*off + len];
    *off += len;
    let s = String::from_utf8_lossy(slice)
        .trim_end_matches('\0')
        .trim()
        .to_string();
    Some(s)
}

fn device_type_name(t: u32) -> &'static str {
    match t {
        0 => "Motherboard",
        1 => "DRAM",
        2 => "GPU",
        3 => "Cooler",
        4 => "LED Strip",
        5 => "Keyboard",
        6 => "Mouse",
        7 => "Mousemat",
        8 => "Headset",
        9 => "Headset Stand",
        10 => "Gamepad",
        11 => "Light",
        12 => "Speaker",
        _ => "RGB Device",
    }
}

fn parse_controller_data(index: u32, data: &[u8]) -> Option<OpenRgbController> {
    let mut off = 0usize;
    let _data_size = read_u32_le(data, &mut off)?;
    let dev_type = read_u32_le(data, &mut off)?;
    let name = read_orgb_string(data, &mut off)?;
    let _description = read_orgb_string(data, &mut off)?;
    let _version = read_orgb_string(data, &mut off)?;
    let _serial = read_orgb_string(data, &mut off)?;
    let _location = read_orgb_string(data, &mut off)?;

    // Skip modes array
    let num_modes = read_u16_le(data, &mut off)? as usize;
    let _active_mode = read_u32_le(data, &mut off)?;
    for _ in 0..num_modes {
        let _mode_name = read_orgb_string(data, &mut off)?;
        // value, flags, speed_min, speed_max, colors_min, colors_max, speed, direction, color_mode = 9 * u32
        off = off.checked_add(36)?;
        let num_colors = read_u16_le(data, &mut off)? as usize;
        off = off.checked_add(num_colors * 4)?;
        if off > data.len() {
            return Some(OpenRgbController {
                index,
                name,
                device_type: device_type_name(dev_type).into(),
                led_count: 1,
            });
        }
    }

    // Skip zones array
    let num_zones = read_u16_le(data, &mut off)? as usize;
    for _ in 0..num_zones {
        let _zname = read_orgb_string(data, &mut off)?;
        // type, leds_min, leds_max, leds_count = 4 * u32
        off = off.checked_add(16)?;
        let matrix_len = read_u16_le(data, &mut off)? as usize;
        off = off.checked_add(matrix_len)?;
        if off > data.len() {
            return Some(OpenRgbController {
                index,
                name,
                device_type: device_type_name(dev_type).into(),
                led_count: 1,
            });
        }
    }

    let num_leds = read_u16_le(data, &mut off).unwrap_or(1) as u32;
    Some(OpenRgbController {
        index,
        name: if name.is_empty() {
            format!("Controller #{}", index)
        } else {
            name
        },
        device_type: device_type_name(dev_type).into(),
        led_count: num_leds.max(1),
    })
}

fn connect_openrgb(host: &str, port: u16) -> Result<TcpStream, String> {
    let addr = validate_openrgb_target(host, port)?;
    let sock = TcpStream::connect_timeout(&addr, Duration::from_millis(350))
        .map_err(|_| format!("OpenRGB SDK server not running on {}:{}", host.trim(), port))?;
    let _ = sock.set_read_timeout(Some(Duration::from_millis(500)));
    let _ = sock.set_write_timeout(Some(Duration::from_millis(500)));
    Ok(sock)
}

pub fn probe_openrgb(host: &str, port: u16) -> OpenRgbStatus {
    let endpoint = format!("{}:{}", host.trim(), port);
    let mut sock = match connect_openrgb(host, port) {
        Ok(s) => s,
        Err(msg) => {
            return OpenRgbStatus {
                connected: false,
                endpoint,
                controller_count: 0,
                controllers: vec![],
                message: msg,
            };
        }
    };

    if write_packet(&mut sock, 0, PKT_SET_CLIENT_NAME, b"Tactile\0").is_err()
        || write_packet(&mut sock, 0, PKT_REQUEST_CONTROLLER_COUNT, &[]).is_err()
    {
        return OpenRgbStatus {
            connected: false,
            endpoint,
            controller_count: 0,
            controllers: vec![],
            message: "OpenRGB handshake failed".into(),
        };
    }

    let count = match read_packet(&mut sock) {
        Ok((pkt_id, payload)) if pkt_id == PKT_REQUEST_CONTROLLER_COUNT && payload.len() >= 4 => {
            u32::from_le_bytes([payload[0], payload[1], payload[2], payload[3]]).min(32)
        }
        _ => {
            return OpenRgbStatus {
                connected: false,
                endpoint,
                controller_count: 0,
                controllers: vec![],
                message: "Host did not respond with valid OpenRGB protocol".into(),
            };
        }
    };

    let mut controllers = Vec::with_capacity(count as usize);
    for idx in 0..count {
        if write_packet(&mut sock, idx, PKT_REQUEST_CONTROLLER_DATA, &[]).is_ok() {
            if let Ok((pkt_id, payload)) = read_packet(&mut sock) {
                if pkt_id == PKT_REQUEST_CONTROLLER_DATA {
                    if let Some(ctrl) = parse_controller_data(idx, &payload) {
                        controllers.push(ctrl);
                    }
                }
            }
        }
    }

    OpenRgbStatus {
        connected: true,
        endpoint,
        controller_count: count,
        controllers,
        message: format!("Connected to OpenRGB ({} controllers)", count),
    }
}

/// Set a solid hex color across one OpenRGB controller (or all controllers if target_index is None).
pub fn set_openrgb_color(
    host: &str,
    port: u16,
    target_index: Option<u32>,
    hex_color: &str,
) -> Result<String, String> {
    let (r, g, b) = parse_hex_rgb(hex_color)?;
    let status = probe_openrgb(host, port);
    if !status.connected {
        return Err(status.message);
    }
    let mut sock = connect_openrgb(host, port)?;
    write_packet(&mut sock, 0, PKT_SET_CLIENT_NAME, b"Tactile\0")?;

    let targets: Vec<&OpenRgbController> = match target_index {
        Some(idx) => status.controllers.iter().filter(|c| c.index == idx).collect(),
        None => status.controllers.iter().collect(),
    };
    if targets.is_empty() {
        return Err("No matching OpenRGB controller found".into());
    }

    for ctrl in &targets {
        let _ = write_packet(&mut sock, ctrl.index, PKT_SET_CUSTOM_MODE, &[]);
        let led_count = ctrl.led_count.min(1024) as u16;
        let data_size = 4u32 + 2u32 + (led_count as u32) * 4u32;
        let mut payload = Vec::with_capacity(data_size as usize);
        payload.extend_from_slice(&data_size.to_le_bytes());
        payload.extend_from_slice(&led_count.to_le_bytes());
        for _ in 0..led_count {
            payload.push(r);
            payload.push(g);
            payload.push(b);
            payload.push(0x00);
        }
        write_packet(&mut sock, ctrl.index, PKT_UPDATE_LEDS, &payload)?;
    }

    Ok(format!(
        "Synced {} across {} OpenRGB controller(s)",
        hex_color.to_uppercase(),
        targets.len()
    ))
}
