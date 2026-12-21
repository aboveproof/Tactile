//! Optional OpenLinkHub REST API bridge (default http://127.0.0.1:27003).
//! Reads live Corsair iCUE LINK hubs, AIO coolers, fan RPMs, and coolant temperatures
//! without fighting OpenLinkHub for USB HID handles on Linux.

use serde::Serialize;
use serde_json::Value;
use std::io::Read;
use std::time::Duration;

const MAX_OPENLINKHUB_JSON_BYTES: u64 = 256 * 1024;

#[derive(Debug, Clone, Serialize)]
pub struct OpenLinkHubChannel {
    pub name: String,
    pub rpm: Option<u32>,
    pub temp_celsius: Option<f32>,
}

#[derive(Debug, Clone, Serialize)]
pub struct OpenLinkHubDevice {
    pub id: String,
    pub product: String,
    pub device_type: String,
    pub channels: Vec<OpenLinkHubChannel>,
}

#[derive(Debug, Clone, Serialize)]
pub struct OpenLinkHubStatus {
    pub connected: bool,
    pub endpoint: String,
    pub device_count: usize,
    pub devices: Vec<OpenLinkHubDevice>,
    pub message: String,
}

fn extract_channels(obj: &Value) -> Vec<OpenLinkHubChannel> {
    let mut channels = Vec::new();
    let nested = obj
        .get("GetDevice")
        .and_then(|d| d.get("Devices"))
        .or_else(|| obj.get("devices"))
        .or_else(|| obj.get("Devices"));

    if let Some(Value::Object(map)) = nested {
        for (ch_id, ch_val) in map {
            let name = ch_val
                .get("name")
                .or_else(|| ch_val.get("Name"))
                .and_then(|v| v.as_str())
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| format!("Channel {}", ch_id));

            let rpm = ch_val
                .get("rpm")
                .or_else(|| ch_val.get("Rpm"))
                .and_then(|v| v.as_u64())
                .map(|n| n as u32);

            let temp = ch_val
                .get("temperature")
                .or_else(|| ch_val.get("Temperature"))
                .and_then(|v| v.as_f64())
                .map(|t| ((t * 10.0).round() / 10.0) as f32)
                .filter(|&t| t > 0.0 && t < 130.0);

            if rpm.is_some() || temp.is_some() {
                channels.push(OpenLinkHubChannel {
                    name,
                    rpm,
                    temp_celsius: temp,
                });
            }
        }
    }
    channels.sort_by(|a, b| a.name.cmp(&b.name));
    channels
}

pub fn probe_openlinkhub(port: u16) -> OpenLinkHubStatus {
    let safe_port = if port < 1024 { 27003 } else { port };
    let endpoint = format!("http://127.0.0.1:{}", safe_port);
    let url = format!("{}/api/devices", endpoint);

    let agent = ureq::AgentBuilder::new()
        .redirects(0)
        .timeout_connect(Duration::from_millis(350))
        .timeout_read(Duration::from_millis(600))
        .build();

    let resp = match agent.get(&url).set("Accept", "application/json").call() {
        Ok(r) => r,
        Err(_) => {
            return OpenLinkHubStatus {
                connected: false,
                endpoint,
                device_count: 0,
                devices: Vec::new(),
                message: "OpenLinkHub daemon not detected on 127.0.0.1:27003".into(),
            };
        }
    };

    let mut body_buf = Vec::new();
    let read_ok = resp
        .into_reader()
        .take(MAX_OPENLINKHUB_JSON_BYTES)
        .read_to_end(&mut body_buf)
        .is_ok();
    let Ok(json) = (if read_ok {
        serde_json::from_slice::<Value>(&body_buf)
    } else {
        Err(serde_json::Error::io(std::io::Error::new(
            std::io::ErrorKind::InvalidData,
            "read failed",
        )))
    }) else {
        return OpenLinkHubStatus {
            connected: true,
            endpoint,
            device_count: 0,
            devices: Vec::new(),
            message: "Connected to OpenLinkHub (unexpected JSON payload)".into(),
        };
    };

    let mut devices = Vec::new();
    let root_map = json
        .get("devices")
        .and_then(|v| v.as_object())
        .or_else(|| json.as_object());

    if let Some(map) = root_map {
        for (id, val) in map {
            if !val.is_object() {
                continue;
            }
            let product = val
                .get("Product")
                .or_else(|| val.get("product"))
                .or_else(|| val.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or("Corsair Device")
                .trim()
                .to_string();

            let device_type = val
                .get("ProductType")
                .or_else(|| val.get("type"))
                .and_then(|v| v.as_str())
                .unwrap_or("iCUE LINK")
                .trim()
                .to_string();

            let channels = extract_channels(val);
            devices.push(OpenLinkHubDevice {
                id: id.clone(),
                product,
                device_type,
                channels,
            });
        }
    }

    devices.sort_by(|a, b| a.product.cmp(&b.product));
    let count = devices.len();
    OpenLinkHubStatus {
        connected: true,
        endpoint,
        device_count: count,
        devices,
        message: format!("OpenLinkHub online ({} Corsair devices)", count),
    }
}
