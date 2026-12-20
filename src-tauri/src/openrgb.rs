use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::time::Duration;

const OPENRGB_MAGIC: &[u8; 4] = b"ORGB";
const PKT_REQUEST_CONTROLLER_COUNT: u32 = 0;
const PKT_SET_CLIENT_NAME: u32 = 50;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OpenRgbStatus {
    pub connected: bool,
    pub endpoint: String,
    pub controller_count: u32,
    pub message: String,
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
    let mut payload = vec![0u8; size.min(1024 * 1024)];
    if !payload.is_empty() {
        stream
            .read_exact(&mut payload)
            .map_err(|e| format!("OpenRGB payload error: {}", e))?;
    }
    Ok((pkt_id, payload))
}

pub fn probe_openrgb(host: &str, port: u16) -> OpenRgbStatus {
    let endpoint = format!("{}:{}", host, port);
    let Ok(addr) = endpoint.parse::<SocketAddr>() else {
        return OpenRgbStatus {
            connected: false,
            endpoint,
            controller_count: 0,
            message: "Invalid OpenRGB host/port".into(),
        };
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

    let _ = write_packet(&mut sock, 0, PKT_SET_CLIENT_NAME, b"Tactile\0");
    if write_packet(&mut sock, 0, PKT_REQUEST_CONTROLLER_COUNT, &[]).is_ok() {
        if let Ok((_, payload)) = read_packet(&mut sock) {
            if payload.len() >= 4 {
                let count = u32::from_le_bytes([payload[0], payload[1], payload[2], payload[3]]);
                return OpenRgbStatus {
                    connected: true,
                    endpoint,
                    controller_count: count,
                    message: format!("Connected to OpenRGB ({} controllers)", count),
                };
            }
        }
    }

    OpenRgbStatus {
        connected: true,
        endpoint,
        controller_count: 0,
        message: "Connected to OpenRGB SDK".into(),
    }
}
