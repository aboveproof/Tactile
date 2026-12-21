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
    #[serde(default = "default_true")]
    pub auto_install_updates: bool,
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
            auto_install_updates: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MacroStep {
    pub kind: String, // "key_down" | "key_up" | "delay"
    pub key: String,
    pub delay_ms: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MacroRecord {
    pub id: String,
    pub name: String,
    pub mode: String, // "once" | "repeat" | "toggle"
    pub steps: Vec<MacroStep>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HeadsetConfig {
    pub eq_preset: String,
    pub eq_bands: Vec<i8>,
    pub sidetone: u8,
    pub mic_gain: u8,
    pub mic_mute: bool,
    pub noise_gate: bool,
    pub surround: bool,
    pub lighting_mode: String,
    pub lighting_color: String,
    pub auto_off_minutes: u8,
    #[serde(default = "default_true")]
    pub voice_prompts: bool,
}

impl Default for HeadsetConfig {
    fn default() -> Self {
        Self {
            eq_preset: "flat".into(),
            eq_bands: vec![0, 0, 0, 0, 0],
            sidetone: 0,
            mic_gain: 70,
            mic_mute: false,
            noise_gate: true,
            surround: false,
            lighting_mode: "fixed".into(),
            lighting_color: "#E61919".into(),
            auto_off_minutes: 30,
            voice_prompts: true,
        }
    }
}

impl HeadsetConfig {
    pub fn sanitize(&mut self) {
        self.eq_bands.resize(5, 0);
        for b in &mut self.eq_bands {
            *b = (*b).clamp(-12, 12);
        }
        self.sidetone = self.sidetone.min(100);
        self.mic_gain = self.mic_gain.min(100);
        self.auto_off_minutes = self.auto_off_minutes.min(120);
        if !matches!(self.lighting_mode.as_str(), "fixed" | "breathing" | "cycle" | "off") {
            self.lighting_mode = "fixed".into();
        }
        if crate::hid_backend::parse_hex_rgb(&self.lighting_color).is_err() {
            self.lighting_color = "#E61919".into();
        }
        self.eq_preset = self.eq_preset.chars().take(32).collect();
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct DeviceOverride {
    pub custom_name: Option<String>,
    pub custom_kind: Option<String>,
    #[serde(default)]
    pub custom_image: Option<String>,
    #[serde(default)]
    pub hidden: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppStore {
    pub active_profile_id: String,
    pub profiles: Vec<ProfileRecord>,
    pub device_configs: HashMap<String, DeviceConfig>,
    #[serde(default)]
    pub headset_configs: HashMap<String, HeadsetConfig>,
    #[serde(default)]
    pub device_overrides: HashMap<String, DeviceOverride>,
    #[serde(default)]
    pub macros: Vec<MacroRecord>,
    #[serde(default)]
    pub gist_id: Option<String>,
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
            headset_configs: HashMap::new(),
            device_overrides: HashMap::new(),
            macros: Vec::new(),
            gist_id: None,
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
        self.macros.truncate(64);
        for m in &mut self.macros {
            m.id = m.id.trim().chars().take(48).collect();
            m.name = m.name.trim().chars().take(48).collect();
            if m.name.is_empty() {
                m.name = "Macro".into();
            }
            if !matches!(m.mode.as_str(), "once" | "repeat" | "toggle") {
                m.mode = "once".into();
            }
            m.steps.truncate(128);
            for s in &mut m.steps {
                if !matches!(s.kind.as_str(), "key_down" | "key_up" | "delay") {
                    s.kind = "key_down".into();
                }
                s.key = s.key.trim().chars().take(32).collect();
                s.delay_ms = s.delay_ms.min(10_000);
            }
        }
        if let Some(ref gid) = self.gist_id {
            let trimmed = gid.trim();
            if trimmed.is_empty()
                || trimmed.len() > 64
                || !trimmed.chars().all(|c| c.is_ascii_alphanumeric())
            {
                self.gist_id = None;
            }
        }
        self.headset_configs.retain(|k, _| k.len() <= 64);
        if self.headset_configs.len() > 64 {
            let keep: Vec<String> = self.headset_configs.keys().take(64).cloned().collect();
            self.headset_configs.retain(|k, _| keep.contains(k));
        }
        self.device_overrides.retain(|k, _| k.len() <= 64);
        if self.device_overrides.len() > 64 {
            let keep: Vec<String> = self.device_overrides.keys().take(64).cloned().collect();
            self.device_overrides.retain(|k, _| keep.contains(k));
        }
        self.device_configs.retain(|k, _| k.len() <= 64);
        if self.device_configs.len() > 64 {
            let keep: Vec<String> = self.device_configs.keys().take(64).cloned().collect();
            self.device_configs.retain(|k, _| keep.contains(k));
        }
        for ov in self.device_overrides.values_mut() {
            if let Some(ref mut n) = ov.custom_name {
                let trimmed: String = n.trim().chars().take(64).collect();
                if trimmed.is_empty() {
                    ov.custom_name = None;
                } else {
                    *n = trimmed;
                }
            }
            if let Some(ref k) = ov.custom_kind {
                if !matches!(k.as_str(), "mouse" | "keyboard" | "headset" | "microphone" | "camera" | "gamepad") {
                    ov.custom_kind = None;
                }
            }
            if let Some(ref img) = ov.custom_image {
                let ok_prefix = img.starts_with("data:image/png;base64,")
                    || img.starts_with("data:image/webp;base64,");
                if !ok_prefix || img.len() > 350_000 {
                    ov.custom_image = None;
                }
            }
        }
        for hc in self.headset_configs.values_mut() {
            hc.sanitize();
        }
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
            cfg.name = cfg.name.trim().chars().take(64).collect();
            cfg.buttons.truncate(32);
            if !matches!(cfg.rgb_mode.as_str(), "fixed" | "breathing" | "cycle" | "off") {
                cfg.rgb_mode = "fixed".into();
            }
            if crate::hid_backend::parse_hex_rgb(&cfg.rgb_color).is_err() {
                cfg.rgb_color = "#FFFFFF".into();
            }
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
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(parent, fs::Permissions::from_mode(0o700));
        }
    }
    let json = serde_json::to_string_pretty(store)
        .map_err(|e| format!("Failed serializing store: {}", e))?;
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, json).map_err(|e| format!("Failed writing temp store: {}", e))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&tmp_path, fs::Permissions::from_mode(0o600));
    }
    fs::rename(&tmp_path, &path).map_err(|e| format!("Failed committing store: {}", e))
}
