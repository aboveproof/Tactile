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
    #[serde(default = "default_true")]
    pub auto_check_updates: bool,
}

fn default_true() -> bool {
    true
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
            auto_check_updates: true,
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

impl AppStore {
    pub fn sanitize(&mut self) {
        if self.profiles.is_empty() {
            self.profiles = AppStore::default().profiles;
        }
        self.profiles.truncate(64);
        for p in &mut self.profiles {
            p.name = p.name.trim().chars().take(64).collect();
            if p.name.is_empty() {
                p.name = "Profile".into();
            }
            if let Some(dpi) = p.locked_dpi {
                p.locked_dpi = Some(dpi.clamp(100, 25600));
            }
            if !matches!(p.polling_rate, 125 | 250 | 500 | 1000) {
                p.polling_rate = 1000;
            }
        }
        if !self.profiles.iter().any(|p| p.id == self.active_profile_id) {
            self.active_profile_id = self.profiles[0].id.clone();
        }
        for cfg in self.device_configs.values_mut() {
            if cfg.dpi_stages.is_empty() {
                cfg.dpi_stages = vec![800];
            }
            cfg.dpi_stages.truncate(5);
            for d in &mut cfg.dpi_stages {
                *d = (*d).clamp(100, 25600);
            }
            cfg.active_stage = cfg.active_stage.min(cfg.dpi_stages.len() - 1);
            if !matches!(cfg.polling_rate, 125 | 250 | 500 | 1000) {
                cfg.polling_rate = 1000;
            }
            cfg.onboard_slot = cfg.onboard_slot.clamp(1, 5);
            cfg.rgb_brightness = cfg.rgb_brightness.min(100);
        }
        // Prevent tray lockout: if tray icon is disabled, never hide window to tray
        if !self.tray.show_tray_icon {
            self.tray.close_to_tray = false;
            self.tray.start_minimized = false;
        }
        if !matches!(self.settings.dpi_step, 25 | 50 | 100) {
            self.settings.dpi_step = 50;
        }
        if !matches!(self.settings.default_polling_rate, 125 | 250 | 500 | 1000) {
            self.settings.default_polling_rate = 1000;
        }
        self.settings.low_battery_threshold = self.settings.low_battery_threshold.clamp(5, 50);
        if self.settings.openrgb_port < 1024 {
            self.settings.openrgb_port = 6742;
        }
        if self.settings.openrgb_host.trim().is_empty() {
            self.settings.openrgb_host = "127.0.0.1".into();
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
        if let Ok(mut parsed) = serde_json::from_str::<AppStore>(&raw) {
            parsed.sanitize();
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
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, json).map_err(|e| format!("Failed writing temp store: {}", e))?;
    fs::rename(&tmp_path, &path).map_err(|e| format!("Failed committing store: {}", e))
}
