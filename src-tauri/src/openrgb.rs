use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::net::{IpAddr, SocketAddr, TcpStream, ToSocketAddrs};
use std::time::Duration;

const OPENRGB_MAGIC: &[u8; 4] = b"ORGB";
const PKT_REQUEST_CONTROLLER_COUNT: u32 = 0;
const PKT_SET_CLIENT_NAME: u32 = 50;
const MAX_READ_BYTES: usize = 64 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OpenRgbStatus {
    pub connected: bool,
    pub endpoint: String,
    pub controller_count: u32,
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
            // Allow Unique Local Addresses (fc00::/7), block link-local fe80::/10 and global IPs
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

pub fn probe_openrgb(host: &str, port: u16) -> OpenRgbStatus {
    let endpoint = format!("{}:{}", host.trim(), port);
    let addr = match validate_openrgb_target(host, port) {
        Ok(a) => a,
        Err(msg) => {
            return OpenRgbStatus {
                connected: false,
                endpoint,
                controller_count: 0,
                message: msg,
            };
        }
    };
    let stream = TcpStream::connect_timeout(&addr, Duration::from_millis(350));
    let Ok(mut sock) = stream else {
        return OpenRgbStatus {
            connected: false,
            endpoint: endpoint.clone(),
            controller_count: 0,
            message: format!("OpenRGB SDK server not running on {}", endpoint),
        };
    };
    let _ = sock.set_read_timeout(Some(Duration::from_millis(400)));
    let _ = sock.set_write_timeout(Some(Duration::from_millis(400)));

    if write_packet(&mut sock, 0, PKT_SET_CLIENT_NAME, b"Tactile\0").is_err()
        || write_packet(&mut sock, 0, PKT_REQUEST_CONTROLLER_COUNT, &[]).is_err()
    {
        return OpenRgbStatus {
            connected: false,
            endpoint,
            controller_count: 0,
            message: "OpenRGB handshake failed".into(),
        };
    }

    match read_packet(&mut sock) {
        Ok((pkt_id, payload)) if pkt_id == PKT_REQUEST_CONTROLLER_COUNT && payload.len() >= 4 => {
            let count = u32::from_le_bytes([payload[0], payload[1], payload[2], payload[3]]);
            OpenRgbStatus {
                connected: true,
                endpoint,
                controller_count: count,
                message: format!("Connected to OpenRGB ({} controllers)", count),
            }
        }
        _ => OpenRgbStatus {
            connected: false,
            endpoint,
            controller_count: 0,
            message: "Host did not respond with valid OpenRGB protocol".into(),
        },
    }
}
