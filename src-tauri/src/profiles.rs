use crate::hid_backend::{default_device_config, DeviceConfig};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProfileRecord {
    pub id: String,
    pub name: String,
    pub app_match: Option<String>, // optional exe / window class for auto-switching
    pub locked_dpi: Option<u16>,
    pub disable_dpi_buttons: bool,
    pub polling_rate: u16,
    pub rgb_color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TraySettings {
    pub close_to_tray: bool,
    pub start_minimized: bool,
    pub show_tray_icon: bool,
}

impl Default for TraySettings {
    fn default() -> Self {
        Self {
            close_to_tray: true,
            start_minimized: false,
            show_tray_icon: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    pub auto_switch_profiles: bool,
    pub launch_at_login: bool,
    pub prefer_onboard_memory: bool,
    pub dpi_step: u16,
    pub default_polling_rate: u16,
    pub low_battery_threshold: u8,
    pub openrgb_host: String,
    pub openrgb_port: u16,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            auto_switch_profiles: true,
            launch_at_login: false,
            prefer_onboard_memory: true,
            dpi_step: 50,
            default_polling_rate: 1000,
            low_battery_threshold: 15,
            openrgb_host: "127.0.0.1".into(),
            openrgb_port: 6742,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppStore {
    pub active_profile_id: String,
    pub profiles: Vec<ProfileRecord>,
    pub device_configs: HashMap<String, DeviceConfig>,
    pub active_input_preset: Option<String>,
    pub active_output_preset: Option<String>,
    #[serde(default)]
    pub tray: TraySettings,
    #[serde(default)]
    pub settings: AppSettings,
}

impl Default for AppStore {
    fn default() -> Self {
        let mut device_configs = HashMap::new();
        let mut g502 = default_device_config("logitech-c08b", "G502 HERO");
        g502.dpi_stages = vec![800];
        g502.active_stage = 0;
        for b in &mut g502.buttons {
            if matches!(b.action.as_str(), "dpi_up" | "dpi_down" | "dpi_shift") {
                b.action = "disabled".into();
            }
        }
        device_configs.insert("logitech-c08b".into(), g502.clone());
        let mut demo = g502;
        demo.device_id = "demo-g502-hero".into();
        device_configs.insert("demo-g502-hero".into(), demo);

        Self {
            active_profile_id: "desktop-default".into(),
            profiles: vec![
                ProfileRecord {
                    id: "desktop-default".into(),
                    name: "Desktop: 800 DPI Locked".into(),
                    app_match: None,
                    locked_dpi: Some(800),
                    disable_dpi_buttons: true,
                    polling_rate: 1000,
                    rgb_color: "#00b8fc".into(),
                },
                ProfileRecord {
                    id: "fps-competitive".into(),
                    name: "FPS Competitive".into(),
                    app_match: Some("cs2.exe".into()),
                    locked_dpi: Some(800),
                    disable_dpi_buttons: true,
                    polling_rate: 1000,
                    rgb_color: "#ff3b5c".into(),
                },
            ],
            device_configs,
            active_input_preset: Some("blue-voice-broadcast".into()),
            active_output_preset: Some("flat-bypass".into()),
            tray: TraySettings::default(),
            settings: AppSettings::default(),
        }
    }
}

pub fn store_path() -> PathBuf {
    let base = dirs::config_dir().unwrap_or_else(|| PathBuf::from("."));
    base.join("tactile").join("store.json")
}

pub fn load_store() -> AppStore {
    let path = store_path();
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(parsed) = serde_json::from_str::<AppStore>(&raw) {
            return parsed;
        }
    }
    let default_store = AppStore::default();
    let _ = save_store(&default_store);
    default_store
}

pub fn save_store(store: &AppStore) -> Result<(), String> {
    let path = store_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed creating config dir: {}", e))?;
    }
    let json = serde_json::to_string_pretty(store)
        .map_err(|e| format!("Failed serializing store: {}", e))?;
    fs::write(&path, json).map_err(|e| format!("Failed writing store: {}", e))
}
