mod audio_mixer;
mod compx_hid;
mod corsair_headset;
mod corsair_mouse_hid;
mod device_catalog;
mod gist_sync;
mod glorious_hid;
mod headset_hid;
mod hid_backend;
mod hotkeys;
mod linux_backends;
mod macro_engine;
mod monitor;
mod openlinkhub;
mod openrgb;
mod os_mouse;
mod profiles;
mod razer_hid;
mod screen_sync;
mod steelseries_hid;
mod updater;
mod window_watcher;

use audio_mixer::{
    get_audio_mixer, set_app_audio_mute, set_app_audio_volume, set_default_audio_endpoint,
    set_system_volume, toggle_system_mute, AudioMixerState,
};
use compx_hid::{
    apply_compx_dpi, apply_compx_polling_rate, apply_compx_sensor_tuning, COMPX_VIDS,
};
use corsair_mouse_hid::{apply_corsair_mouse_dpi, apply_corsair_mouse_polling_rate, CORSAIR_VID};
use device_catalog::{get_supported_catalog, SupportedDeviceEntry};
use glorious_hid::{
    apply_glorious_dpi, apply_glorious_polling_rate, apply_glorious_sensor_tuning, GLORIOUS_VID,
};
use headset_hid::{apply_steelseries_sidetone, STEELSERIES_VID as HS_STEELSERIES_VID};
use hotkeys::{list_global_hotkeys, spawn_global_hotkey_listener, GlobalHotkeyBinding};
use screen_sync::sample_screen_ambient_hex;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use corsair_headset::{
    apply_corsair_void_led, apply_corsair_void_sidetone, apply_corsair_void_voice_prompts,
    read_corsair_void_battery, CorsairHeadsetTelemetry,
};
use gist_sync::{pull_from_gist, push_to_gist};
use hid_backend::{
    apply_hidpp_button_remap, apply_hidpp_dpi, apply_hidpp_onboard_mode, apply_hidpp_polling_rate,
    apply_hidpp_rgb, default_device_config, enumerate_hid_devices, parse_hex_rgb,
    usb_device_signature, DeviceConfig, DeviceSummary,
};
use linux_backends::{
    apply_easyeffects_preset, apply_ratbag_dpi, apply_ratbag_led, apply_ratbag_rate,
    builtin_audio_presets, get_audio_status, get_ratbag_status, AudioStatus, RatbagStatus,
};
use macro_engine::play_macro_steps;
use monitor::{list_running_apps, read_system_telemetry, SystemTelemetry};
use openlinkhub::{probe_openlinkhub, OpenLinkHubStatus};
use os_mouse::{get_os_mouse_settings, set_os_mouse_settings, OsMouseSettings};
use openrgb::{probe_openrgb, set_openrgb_color, validate_openrgb_target, OpenRgbStatus};
use profiles::{
    load_store, save_store, store_path, AppSettings, AppStore, DeviceOverride, HeadsetConfig,
    MacroRecord, MacroStep, ProfileRecord, TraySettings,
};
use razer_hid::{apply_razer_dpi, apply_razer_polling_rate, apply_razer_rgb};
use steelseries_hid::{
    apply_steelseries_dpi, apply_steelseries_polling_rate, apply_steelseries_rgb,
};
use updater::{check_for_updates, download_and_install_update, open_tactile_url, UpdateInfo};
use serde::Serialize;
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};
use tauri::{
    image::Image,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, PhysicalPosition, State, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};

const MAX_IMPORT_BYTES: usize = 512 * 1024;
const ALLOWED_ACTIONS: &[&str] = &[
    "disabled",
    "left_click",
    "right_click",
    "middle_click",
    "back",
    "forward",
    "dpi_up",
    "dpi_down",
    "dpi_shift",
    "profile_cycle",
    "scroll_left",
    "scroll_right",
];

struct SharedState {
    store: Mutex<AppStore>,
    last_tray_blur: Mutex<Option<Instant>>,
}

impl SharedState {
    fn lock_store(&self) -> MutexGuard<'_, AppStore> {
        self.store.lock().unwrap_or_else(|e| e.into_inner())
    }
}

#[derive(Debug, Serialize)]
struct ActionResult {
    ok: bool,
    message: String,
    hardware_applied: bool,
    config: Option<DeviceConfig>,
}

#[derive(Debug, Serialize)]
struct HeadsetActionResult {
    ok: bool,
    message: String,
    hardware_applied: bool,
    config: HeadsetConfig,
}

#[derive(Debug, Serialize)]
struct SystemBackends {
    os: String,
    hidpp_ready: bool,
    ratbag: RatbagStatus,
    openrgb: OpenRgbStatus,
    audio: AudioStatus,
}

fn parse_pid(device_id: &str) -> Option<u16> {
    device_id
        .strip_prefix("logitech-")
        .and_then(|hex| u16::from_str_radix(hex, 16).ok())
}

fn parse_corsair_pid(device_id: &str) -> Option<u16> {
    device_id
        .strip_prefix("usb-1b1c-")
        .and_then(|hex| u16::from_str_radix(hex, 16).ok())
}

fn parse_razer_pid(device_id: &str) -> Option<u16> {
    device_id
        .strip_prefix("usb-1532-")
        .and_then(|hex| u16::from_str_radix(hex, 16).ok())
}

fn parse_steelseries_pid(device_id: &str) -> Option<u16> {
    device_id
        .strip_prefix("usb-1038-")
        .and_then(|hex| u16::from_str_radix(hex, 16).ok())
}

#[tauri::command]
fn list_devices(state: State<SharedState>) -> Vec<DeviceSummary> {
    let (configs, overrides) = {
        let store = state.lock_store();
        (store.device_configs.clone(), store.device_overrides.clone())
    };
    // Mutex dropped BEFORE blocking USB HID enumeration & live DPI reads
    enumerate_hid_devices(&configs, &overrides)
}

#[tauri::command]
fn save_device_override(
    device_id: String,
    custom_name: Option<String>,
    custom_kind: Option<String>,
    custom_image: Option<String>,
    hidden: bool,
    state: State<SharedState>,
) -> Result<String, String> {
    let id: String = device_id.chars().take(64).collect();
    let mut store = state.lock_store();
    if custom_name.is_none() && custom_kind.is_none() && custom_image.is_none() && !hidden {
        store.device_overrides.remove(&id);
    } else {
        store.device_overrides.insert(
            id,
            DeviceOverride {
                custom_name,
                custom_kind,
                custom_image,
                hidden,
            },
        );
    }
    store.sanitize();
    save_store(&store)?;
    Ok("Device customization saved".into())
}

fn parse_usb_vid_pid(device_id: &str) -> Option<(u16, u16)> {
    let rest = device_id.strip_prefix("usb-")?;
    let (v, p) = rest.split_once('-')?;
    Some((u16::from_str_radix(v, 16).ok()?, u16::from_str_radix(p, 16).ok()?))
}

#[tauri::command]
async fn get_openlinkhub_status_cmd() -> Result<OpenLinkHubStatus, String> {
    tauri::async_runtime::spawn_blocking(|| probe_openlinkhub(27003))
        .await
        .map_err(|e| format!("OpenLinkHub probe failed: {}", e))
}

#[tauri::command]
fn get_supported_catalog_cmd() -> Vec<SupportedDeviceEntry> {
    get_supported_catalog()
}

#[tauri::command]
fn set_sensor_tuning(
    device_id: String,
    lod_mm: u8,
    debounce_ms: u8,
    motion_sync: bool,
    angle_snapping: bool,
    ripple_control: bool,
    state: State<SharedState>,
) -> ActionResult {
    let lod = if lod_mm <= 1 { 1 } else { 2 };
    let db = debounce_ms.min(16);
    let updated = {
        let mut store = state.lock_store();
        let cfg = store
            .device_configs
            .entry(device_id.clone())
            .or_insert_with(|| default_device_config(&device_id, "Mouse"));
        cfg.lod_mm = lod;
        cfg.debounce_ms = db;
        cfg.motion_sync = motion_sync;
        cfg.angle_snapping = angle_snapping;
        cfg.ripple_control = ripple_control;
        let cloned = cfg.clone();
        let _ = save_store(&store);
        cloned
    };

    if let Some((vid, pid)) = parse_usb_vid_pid(&device_id) {
        if vid == GLORIOUS_VID {
            return match apply_glorious_sensor_tuning(pid, lod, db) {
                Ok(msg) => ActionResult {
                    ok: true,
                    message: msg,
                    hardware_applied: true,
                    config: Some(updated),
                },
                Err(err) => ActionResult {
                    ok: true,
                    message: format!("Saved sensor tuning (Glorious note: {})", err),
                    hardware_applied: false,
                    config: Some(updated),
                },
            };
        }
        if COMPX_VIDS.contains(&vid) {
            return match apply_compx_sensor_tuning(
                vid,
                pid,
                lod,
                db,
                motion_sync,
                angle_snapping,
                ripple_control,
            ) {
                Ok(()) => ActionResult {
                    ok: true,
                    message: format!("Applied LOD {}mm · {}ms debounce on hardware", lod, db),
                    hardware_applied: true,
                    config: Some(updated),
                },
                Err(err) => ActionResult {
                    ok: true,
                    message: format!("Saved sensor tuning (hardware note: {})", err),
                    hardware_applied: false,
                    config: Some(updated),
                },
            };
        }
    }

    ActionResult {
        ok: true,
        message: format!("Saved sensor tuning (LOD {}mm · {}ms debounce)", lod, db),
        hardware_applied: false,
        config: Some(updated),
    }
}

#[tauri::command]
fn list_global_hotkeys_cmd() -> Vec<GlobalHotkeyBinding> {
    list_global_hotkeys()
}

#[tauri::command]
async fn sample_screen_ambient_cmd(window: tauri::Window) -> Result<String, String> {
    if window.label() != "main" {
        return Err("Unauthorized window".into());
    }
    tauri::async_runtime::spawn_blocking(sample_screen_ambient_hex)
        .await
        .map_err(|e| format!("Screen sync failed: {}", e))?
}

#[tauri::command]
async fn set_app_audio_volume_cmd(
    window: tauri::Window,
    session_id: String,
    percent: u8,
) -> Result<String, String> {
    if window.label() != "main" {
        return Err("Unauthorized window".into());
    }
    tauri::async_runtime::spawn_blocking(move || set_app_audio_volume(&session_id, percent))
        .await
        .map_err(|e| format!("App volume failed: {}", e))?
}

#[tauri::command]
async fn set_app_audio_mute_cmd(
    window: tauri::Window,
    session_id: String,
    muted: bool,
) -> Result<String, String> {
    if window.label() != "main" {
        return Err("Unauthorized window".into());
    }
    tauri::async_runtime::spawn_blocking(move || set_app_audio_mute(&session_id, muted))
        .await
        .map_err(|e| format!("App mute failed: {}", e))?
}

#[tauri::command]
fn get_os_mouse_settings_cmd() -> OsMouseSettings {
    get_os_mouse_settings()
}

#[tauri::command]
fn set_os_mouse_settings_cmd(
    window: tauri::Window,
    enhance_pointer_precision: bool,
    pointer_speed: u32,
) -> Result<OsMouseSettings, String> {
    if window.label() != "main" {
        return Err("Unauthorized window".into());
    }
    set_os_mouse_settings(enhance_pointer_precision, pointer_speed)
}

#[tauri::command]
async fn list_running_apps_cmd() -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(list_running_apps)
        .await
        .map_err(|e| format!("Process scan failed: {}", e))
}

#[tauri::command]
fn reset_device_config(
    state: State<'_, SharedState>,
    device_id: String,
    name: String,
) -> Result<ActionResult, String> {
    let clean_id: String = device_id.trim().chars().take(64).collect();
    if clean_id.is_empty() {
        return Err("Invalid device ID".into());
    }
    let clean = default_device_config(&clean_id, &name);
    {
        let mut store = state.lock_store();
        store.device_configs.insert(clean_id.clone(), clean.clone());
        store.sanitize();
        let _ = save_store(&store);
    }

    let mut hw = false;
    if let Some(pid) = clean_id
        .strip_prefix("logitech-")
        .and_then(|hex| u16::from_str_radix(hex, 16).ok())
    {
        let dpi_ok = apply_hidpp_dpi(pid, 800).is_ok();
        let rate_ok = apply_hidpp_polling_rate(pid, 1000).is_ok();
        hw = dpi_ok || rate_ok;
    }

    Ok(ActionResult {
        ok: true,
        message: if hw {
            format!(
                "Reset {} to factory defaults (800 DPI / 1000 Hz) on hardware",
                name
            )
        } else {
            format!("Reset {} profile to factory defaults", name)
        },
        hardware_applied: hw,
        config: Some(clean),
    })
}

#[tauri::command]
async fn get_system_telemetry() -> Result<SystemTelemetry, String> {
    tauri::async_runtime::spawn_blocking(read_system_telemetry)
        .await
        .map_err(|e| format!("Telemetry error: {}", e))
}

#[tauri::command]
fn play_macro(window: tauri::Window, steps: Vec<MacroStep>) -> Result<String, String> {
    if window.label() != "main" {
        return Err("Unauthorized window".into());
    }
    play_macro_steps(steps)
}

#[tauri::command]
async fn get_audio_mixer_cmd() -> Result<AudioMixerState, String> {
    tauri::async_runtime::spawn_blocking(get_audio_mixer)
        .await
        .map_err(|e| format!("Audio mixer error: {}", e))
}

#[tauri::command]
async fn set_system_volume_cmd(window: tauri::Window, percent: u8) -> Result<String, String> {
    if window.label() != "main" {
        return Err("Unauthorized window".into());
    }
    tauri::async_runtime::spawn_blocking(move || set_system_volume(percent))
        .await
        .map_err(|e| format!("Volume update failed: {}", e))?
}

#[tauri::command]
async fn toggle_system_mute_cmd(window: tauri::Window) -> Result<String, String> {
    if window.label() != "main" {
        return Err("Unauthorized window".into());
    }
    tauri::async_runtime::spawn_blocking(toggle_system_mute)
        .await
        .map_err(|e| format!("Mute toggle failed: {}", e))?
}

#[tauri::command]
async fn set_default_audio_endpoint_cmd(
    window: tauri::Window,
    endpoint_id: String,
) -> Result<String, String> {
    if window.label() != "main" {
        return Err("Unauthorized window".into());
    }
    tauri::async_runtime::spawn_blocking(move || set_default_audio_endpoint(&endpoint_id))
        .await
        .map_err(|e| format!("Endpoint switch failed: {}", e))?
}

#[derive(Debug, serde::Serialize, serde::Deserialize)]
#[serde(tag = "kind")]
enum SharePayload {
    #[serde(rename = "profile")]
    Profile { data: ProfileRecord },
    #[serde(rename = "macro")]
    Macro { data: MacroRecord },
}

#[tauri::command]
fn encode_share_code(kind: String, id: String, state: State<SharedState>) -> Result<String, String> {
    let store = state.lock_store();
    let payload = match kind.as_str() {
        "profile" => {
            let p = store
                .profiles
                .iter()
                .find(|p| p.id == id)
                .cloned()
                .ok_or_else(|| "Profile not found".to_string())?;
            SharePayload::Profile { data: p }
        }
        "macro" => {
            let m = store
                .macros
                .iter()
                .find(|m| m.id == id)
                .cloned()
                .ok_or_else(|| "Macro not found".to_string())?;
            SharePayload::Macro { data: m }
        }
        _ => return Err("Unsupported share kind".into()),
    };
    let raw = serde_json::to_vec(&payload).map_err(|e| format!("Encode failed: {}", e))?;
    Ok(format!("TACTILE1:{}", URL_SAFE_NO_PAD.encode(raw)))
}

#[tauri::command]
fn import_share_code(code: String, state: State<SharedState>) -> Result<String, String> {
    let trimmed = code.trim();
    if trimmed.len() > 32 * 1024 {
        return Err("Share code exceeds 32 KB limit".into());
    }
    let b64 = trimmed
        .strip_prefix("TACTILE1:")
        .ok_or_else(|| "Invalid share code (must start with TACTILE1:)".to_string())?;
    let bytes = URL_SAFE_NO_PAD
        .decode(b64)
        .map_err(|_| "Corrupted base64 share code".to_string())?;
    let payload: SharePayload =
        serde_json::from_slice(&bytes).map_err(|_| "Invalid Tactile share payload".to_string())?;

    let mut store = state.lock_store();
    let msg = match payload {
        SharePayload::Profile { mut data } => {
            let name = data.name.clone();
            data.id = format!(
                "{}-{}",
                data.id.chars().take(24).collect::<String>(),
                std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .map(|d| d.as_secs() % 10000)
                    .unwrap_or(1)
            );
            if store.profiles.len() < 64 {
                store.profiles.push(data);
            } else {
                return Err("Maximum of 64 profiles reached".into());
            }
            format!("Imported profile: {}", name)
        }
        SharePayload::Macro { mut data } => {
            let name = data.name.clone();
            data.id = format!(
                "{}-{}",
                data.id.chars().take(24).collect::<String>(),
                std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .map(|d| d.as_secs() % 10000)
                    .unwrap_or(1)
            );
            if store.macros.len() < 64 {
                store.macros.push(data);
            } else {
                return Err("Maximum of 64 macros reached".into());
            }
            format!("Imported macro: {}", name)
        }
    };
    store.sanitize();
    save_store(&store)?;
    Ok(msg)
}

#[tauri::command]
fn list_os_cameras() -> Vec<String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let system_root = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
        let ps = std::path::PathBuf::from(system_root)
            .join("System32")
            .join("WindowsPowerShell")
            .join("v1.0")
            .join("powershell.exe");
        if let Ok(out) = std::process::Command::new(ps)
            .args([
                "-NoProfile",
                "-Command",
                "Get-CimInstance Win32_PnPEntity | Where-Object { $_.PNPClass -in @('Camera','Image') -and $_.Status -eq 'OK' } | Select-Object -ExpandProperty Name",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            if out.status.success() {
                return String::from_utf8_lossy(&out.stdout)
                    .lines()
                    .map(|l| l.trim().to_string())
                    .filter(|l| !l.is_empty())
                    .collect();
            }
        }
        Vec::new()
    }
    #[cfg(target_os = "linux")]
    {
        let mut names = Vec::new();
        if let Ok(entries) = std::fs::read_dir("/sys/class/video4linux") {
            for e in entries.flatten() {
                if let Ok(n) = std::fs::read_to_string(e.path().join("name")) {
                    let clean = n.trim().to_string();
                    if !clean.is_empty() && !names.contains(&clean) {
                        names.push(clean);
                    }
                }
            }
        }
        names
    }
    #[cfg(not(any(target_os = "windows", target_os = "linux")))]
    {
        Vec::new()
    }
}

#[tauri::command]
fn get_device_config(device_id: String, name: String, state: State<SharedState>) -> DeviceConfig {
    let clean_name: String = name.trim().chars().take(64).collect();
    let mut store = state.lock_store();
    store
        .device_configs
        .entry(device_id.clone())
        .or_insert_with(|| default_device_config(&device_id, &clean_name))
        .clone()
}

#[tauri::command]
fn apply_dpi_config(
    device_id: String,
    dpi_stages: Vec<u16>,
    active_stage: usize,
    state: State<SharedState>,
) -> ActionResult {
    let mut stages: Vec<u16> = if dpi_stages.is_empty() {
        vec![800]
    } else {
        dpi_stages.into_iter().take(5).map(|d| d.clamp(100, 25600)).collect()
    };
    if stages.is_empty() {
        stages.push(800);
    }
    let idx = active_stage.min(stages.len() - 1);
    let target_dpi = stages[idx];

    let updated = {
        let mut store = state.lock_store();
        let cfg = store
            .device_configs
            .entry(device_id.clone())
            .or_insert_with(|| default_device_config(&device_id, "Logitech Device"));
        cfg.dpi_stages = stages;
        cfg.active_stage = idx;
        let cloned = cfg.clone();
        let _ = save_store(&store);
        cloned
    };

    // Perform native USB HID write after dropping mutex (Logitech -> Razer -> SteelSeries -> Linux libratbag)
    if let Some(pid) = parse_pid(&device_id) {
        match apply_hidpp_dpi(pid, target_dpi) {
            Ok(msg) => ActionResult {
                ok: true,
                message: msg,
                hardware_applied: true,
                config: Some(updated),
            },
            Err(err) => ActionResult {
                ok: true,
                message: format!("Saved {} DPI (hardware note: {})", target_dpi, err),
                hardware_applied: false,
                config: Some(updated),
            },
        }
    } else if let Some(pid) = parse_razer_pid(&device_id) {
        let res = apply_razer_dpi(pid, target_dpi).or_else(|e| {
            apply_ratbag_dpi(&updated.name, target_dpi).map_err(|_| e)
        });
        match res {
            Ok(msg) => ActionResult {
                ok: true,
                message: msg,
                hardware_applied: true,
                config: Some(updated),
            },
            Err(err) => ActionResult {
                ok: true,
                message: format!("Saved {} DPI (Razer note: {})", target_dpi, err),
                hardware_applied: false,
                config: Some(updated),
            },
        }
    } else if let Some(pid) = parse_steelseries_pid(&device_id) {
        let res = apply_steelseries_dpi(pid, target_dpi).or_else(|e| {
            apply_ratbag_dpi(&updated.name, target_dpi).map_err(|_| e)
        });
        match res {
            Ok(msg) => ActionResult {
                ok: true,
                message: msg,
                hardware_applied: true,
                config: Some(updated),
            },
            Err(err) => ActionResult {
                ok: true,
                message: format!("Saved {} DPI (SteelSeries note: {})", target_dpi, err),
                hardware_applied: false,
                config: Some(updated),
            },
        }
    } else if let Some((vid, pid)) = parse_usb_vid_pid(&device_id) {
        if COMPX_VIDS.contains(&vid) {
            match apply_compx_dpi(vid, pid, target_dpi) {
                Ok(()) => ActionResult {
                    ok: true,
                    message: format!("Applied {} DPI over Compx HID", target_dpi),
                    hardware_applied: true,
                    config: Some(updated),
                },
                Err(err) => ActionResult {
                    ok: true,
                    message: format!("Saved {} DPI (Compx note: {})", target_dpi, err),
                    hardware_applied: false,
                    config: Some(updated),
                },
            }
        } else if vid == GLORIOUS_VID {
            match apply_glorious_dpi(pid, target_dpi) {
                Ok(msg) => ActionResult {
                    ok: true,
                    message: msg,
                    hardware_applied: true,
                    config: Some(updated),
                },
                Err(err) => ActionResult {
                    ok: true,
                    message: format!("Saved {} DPI (Glorious note: {})", target_dpi, err),
                    hardware_applied: false,
                    config: Some(updated),
                },
            }
        } else if vid == CORSAIR_VID {
            match apply_corsair_mouse_dpi(pid, target_dpi) {
                Ok(()) => ActionResult {
                    ok: true,
                    message: format!("Applied {} DPI over Corsair HID", target_dpi),
                    hardware_applied: true,
                    config: Some(updated),
                },
                Err(err) => ActionResult {
                    ok: true,
                    message: format!("Saved {} DPI (Corsair note: {})", target_dpi, err),
                    hardware_applied: false,
                    config: Some(updated),
                },
            }
        } else if let Ok(msg) = apply_ratbag_dpi(&updated.name, target_dpi) {
            ActionResult {
                ok: true,
                message: msg,
                hardware_applied: true,
                config: Some(updated),
            }
        } else {
            ActionResult {
                ok: true,
                message: format!("Saved {} DPI in profile", target_dpi),
                hardware_applied: false,
                config: Some(updated),
            }
        }
    } else if let Ok(msg) = apply_ratbag_dpi(&updated.name, target_dpi) {
        ActionResult {
            ok: true,
            message: msg,
            hardware_applied: true,
            config: Some(updated),
        }
    } else {
        ActionResult {
            ok: true,
            message: format!("Saved {} DPI in profile", target_dpi),
            hardware_applied: false,
            config: Some(updated),
        }
    }
}

#[tauri::command]
fn set_polling_rate(device_id: String, polling_rate: u16, state: State<SharedState>) -> ActionResult {
    if !matches!(polling_rate, 125 | 250 | 500 | 1000 | 2000 | 4000 | 8000) {
        return ActionResult {
            ok: false,
            message: format!("Invalid polling rate: {} Hz", polling_rate),
            hardware_applied: false,
            config: None,
        };
    }

    let updated = {
        let mut store = state.lock_store();
        let cfg = store
            .device_configs
            .entry(device_id.clone())
            .or_insert_with(|| default_device_config(&device_id, "Logitech Device"));
        cfg.polling_rate = polling_rate;
        let cloned = cfg.clone();
        let _ = save_store(&store);
        cloned
    };

    if let Some(pid) = parse_pid(&device_id) {
        match apply_hidpp_polling_rate(pid, polling_rate) {
            Ok(msg) => ActionResult {
                ok: true,
                message: msg,
                hardware_applied: true,
                config: Some(updated),
            },
            Err(err) => ActionResult {
                ok: true,
                message: format!("Saved {} Hz (hardware note: {})", polling_rate, err),
                hardware_applied: false,
                config: Some(updated),
            },
        }
    } else if let Some(pid) = parse_razer_pid(&device_id) {
        let res = apply_razer_polling_rate(pid, polling_rate).or_else(|e| {
            apply_ratbag_rate(&updated.name, polling_rate).map_err(|_| e)
        });
        match res {
            Ok(msg) => ActionResult {
                ok: true,
                message: msg,
                hardware_applied: true,
                config: Some(updated),
            },
            Err(err) => ActionResult {
                ok: true,
                message: format!("Saved {} Hz (Razer note: {})", polling_rate, err),
                hardware_applied: false,
                config: Some(updated),
            },
        }
    } else if let Some(pid) = parse_steelseries_pid(&device_id) {
        let res = apply_steelseries_polling_rate(pid, polling_rate).or_else(|e| {
            apply_ratbag_rate(&updated.name, polling_rate).map_err(|_| e)
        });
        match res {
            Ok(msg) => ActionResult {
                ok: true,
                message: msg,
                hardware_applied: true,
                config: Some(updated),
            },
            Err(err) => ActionResult {
                ok: true,
                message: format!("Saved {} Hz (SteelSeries note: {})", polling_rate, err),
                hardware_applied: false,
                config: Some(updated),
            },
        }
    } else if let Some((vid, pid)) = parse_usb_vid_pid(&device_id) {
        if COMPX_VIDS.contains(&vid) {
            match apply_compx_polling_rate(vid, pid, polling_rate) {
                Ok(()) => ActionResult {
                    ok: true,
                    message: format!("Applied {} Hz over Compx HID", polling_rate),
                    hardware_applied: true,
                    config: Some(updated),
                },
                Err(err) => ActionResult {
                    ok: true,
                    message: format!("Saved {} Hz (Compx note: {})", polling_rate, err),
                    hardware_applied: false,
                    config: Some(updated),
                },
            }
        } else if vid == GLORIOUS_VID {
            match apply_glorious_polling_rate(pid, polling_rate) {
                Ok(msg) => ActionResult {
                    ok: true,
                    message: msg,
                    hardware_applied: true,
                    config: Some(updated),
                },
                Err(err) => ActionResult {
                    ok: true,
                    message: format!("Saved {} Hz (Glorious note: {})", polling_rate, err),
                    hardware_applied: false,
                    config: Some(updated),
                },
            }
        } else if vid == CORSAIR_VID {
            match apply_corsair_mouse_polling_rate(pid, polling_rate) {
                Ok(()) => ActionResult {
                    ok: true,
                    message: format!("Applied {} Hz over Corsair HID", polling_rate),
                    hardware_applied: true,
                    config: Some(updated),
                },
                Err(err) => ActionResult {
                    ok: true,
                    message: format!("Saved {} Hz (Corsair note: {})", polling_rate, err),
                    hardware_applied: false,
                    config: Some(updated),
                },
            }
        } else if let Ok(msg) = apply_ratbag_rate(&updated.name, polling_rate) {
            ActionResult {
                ok: true,
                message: msg,
                hardware_applied: true,
                config: Some(updated),
            }
        } else {
            ActionResult {
                ok: true,
                message: format!("Saved {} Hz polling rate", polling_rate),
                hardware_applied: false,
                config: Some(updated),
            }
        }
    } else if let Ok(msg) = apply_ratbag_rate(&updated.name, polling_rate) {
        ActionResult {
            ok: true,
            message: msg,
            hardware_applied: true,
            config: Some(updated),
        }
    } else {
        ActionResult {
            ok: true,
            message: format!("Saved {} Hz polling rate", polling_rate),
            hardware_applied: false,
            config: Some(updated),
        }
    }
}

#[tauri::command]
fn set_button_mapping(
    device_id: String,
    button_id: u8,
    action: String,
    state: State<SharedState>,
) -> ActionResult {
    let is_valid_macro = action
        .strip_prefix("macro:")
        .map(|mid| {
            !mid.is_empty()
                && mid.len() <= 48
                && mid
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
        })
        .unwrap_or(false);

    if !ALLOWED_ACTIONS.contains(&action.as_str()) && !is_valid_macro {
        return ActionResult {
            ok: false,
            message: format!("Unsupported button action: {}", action),
            hardware_applied: false,
            config: None,
        };
    }

    let (updated, target_cid) = {
        let mut store = state.lock_store();
        let cfg = store
            .device_configs
            .entry(device_id.clone())
            .or_insert_with(|| default_device_config(&device_id, "Logitech Device"));

        let mut cid = None;
        for btn in &mut cfg.buttons {
            if btn.id == button_id {
                btn.action = action.clone();
                cid = Some(btn.cid);
                break;
            }
        }
        let cloned = cfg.clone();
        let _ = save_store(&store);
        (cloned, cid)
    };

    if let (Some(pid), Some(cid)) = (parse_pid(&device_id), target_cid) {
        match apply_hidpp_button_remap(pid, cid, &action) {
            Ok(msg) => ActionResult {
                ok: true,
                message: msg,
                hardware_applied: true,
                config: Some(updated),
            },
            Err(err) => ActionResult {
                ok: true,
                message: format!("Saved button remap '{}' (hardware note: {})", action, err),
                hardware_applied: false,
                config: Some(updated),
            },
        }
    } else {
        ActionResult {
            ok: true,
            message: format!("Updated button mapping -> {}", action),
            hardware_applied: false,
            config: Some(updated),
        }
    }
}

#[tauri::command]
fn set_onboard_mode(
    device_id: String,
    enabled: bool,
    slot: u8,
    state: State<SharedState>,
) -> ActionResult {
    let clamped_slot = slot.clamp(1, 5);
    let updated = {
        let mut store = state.lock_store();
        let cfg = store
            .device_configs
            .entry(device_id.clone())
            .or_insert_with(|| default_device_config(&device_id, "Logitech Device"));
        cfg.onboard_mode = enabled;
        cfg.onboard_slot = clamped_slot;
        let cloned = cfg.clone();
        let _ = save_store(&store);
        cloned
    };

    if let Some(pid) = parse_pid(&device_id) {
        match apply_hidpp_onboard_mode(pid, enabled, clamped_slot) {
            Ok(msg) => ActionResult {
                ok: true,
                message: msg,
                hardware_applied: true,
                config: Some(updated),
            },
            Err(err) => ActionResult {
                ok: true,
                message: format!("Saved onboard state (hardware note: {})", err),
                hardware_applied: false,
                config: Some(updated),
            },
        }
    } else {
        ActionResult {
            ok: true,
            message: if enabled {
                format!("Onboard Memory Mode enabled (Slot {})", clamped_slot)
            } else {
                "Software Profile Mode enabled".into()
            },
            hardware_applied: false,
            config: Some(updated),
        }
    }
}

#[tauri::command]
fn set_rgb_config(
    device_id: String,
    enabled: bool,
    mode: String,
    color: String,
    brightness: u8,
    state: State<SharedState>,
) -> ActionResult {
    if parse_hex_rgb(&color).is_err() {
        return ActionResult {
            ok: false,
            message: "Invalid hex color".into(),
            hardware_applied: false,
            config: None,
        };
    }
    let clean_mode = match mode.as_str() {
        "fixed" | "breathing" | "cycle" | "off" => mode,
        _ => "fixed".into(),
    };

    let updated = {
        let mut store = state.lock_store();
        let cfg = store
            .device_configs
            .entry(device_id.clone())
            .or_insert_with(|| default_device_config(&device_id, "Logitech Device"));
        cfg.rgb_enabled = enabled;
        cfg.rgb_mode = clean_mode;
        cfg.rgb_color = color.clone();
        cfg.rgb_brightness = brightness.min(100);
        let cloned = cfg.clone();
        let _ = save_store(&store);
        cloned
    };

    if let Some(pid) = parse_pid(&device_id) {
        match apply_hidpp_rgb(pid, enabled, &color) {
            Ok(msg) => ActionResult {
                ok: true,
                message: msg,
                hardware_applied: true,
                config: Some(updated),
            },
            Err(err) => ActionResult {
                ok: true,
                message: format!("Saved RGB {} (hardware note: {})", color, err),
                hardware_applied: false,
                config: Some(updated),
            },
        }
    } else if let Some(pid) = parse_razer_pid(&device_id) {
        let res = apply_razer_rgb(pid, enabled, &color).or_else(|e| {
            apply_ratbag_led(&updated.name, enabled, &color).map_err(|_| e)
        });
        match res {
            Ok(msg) => ActionResult {
                ok: true,
                message: msg,
                hardware_applied: true,
                config: Some(updated),
            },
            Err(err) => ActionResult {
                ok: true,
                message: format!("Saved RGB {} (Razer note: {})", color, err),
                hardware_applied: false,
                config: Some(updated),
            },
        }
    } else if let Some(pid) = parse_steelseries_pid(&device_id) {
        let res = apply_steelseries_rgb(pid, enabled, &color).or_else(|e| {
            apply_ratbag_led(&updated.name, enabled, &color).map_err(|_| e)
        });
        match res {
            Ok(msg) => ActionResult {
                ok: true,
                message: msg,
                hardware_applied: true,
                config: Some(updated),
            },
            Err(err) => ActionResult {
                ok: true,
                message: format!("Saved RGB {} (SteelSeries note: {})", color, err),
                hardware_applied: false,
                config: Some(updated),
            },
        }
    } else if let Ok(msg) = apply_ratbag_led(&updated.name, enabled, &color) {
        ActionResult {
            ok: true,
            message: msg,
            hardware_applied: true,
            config: Some(updated),
        }
    } else {
        ActionResult {
            ok: true,
            message: format!("Updated RGB {}", color),
            hardware_applied: false,
            config: Some(updated),
        }
    }
}

#[tauri::command]
fn get_profiles(state: State<SharedState>) -> (String, Vec<ProfileRecord>) {
    let store = state.lock_store();
    (store.active_profile_id.clone(), store.profiles.clone())
}

#[tauri::command]
fn select_profile(profile_id: String, state: State<SharedState>) -> Result<String, String> {
    let selected = {
        let mut store = state.lock_store();
        let Some(prof) = store.profiles.iter().find(|p| p.id == profile_id).cloned() else {
            return Err("Profile not found".into());
        };
        store.active_profile_id = profile_id.clone();
        // Sync active profile defaults into known device configs
        for cfg in store.device_configs.values_mut() {
            if let Some(dpi) = prof.locked_dpi {
                cfg.dpi_stages = vec![dpi.clamp(100, 25600)];
                cfg.active_stage = 0;
            }
            cfg.polling_rate = prof.polling_rate;
            if prof.disable_dpi_buttons {
                for btn in &mut cfg.buttons {
                    if btn.id == 5 || btn.id == 6 || btn.id == 7 {
                        btn.action = "disabled".into();
                    }
                }
            }
        }
        save_store(&store)?;
        prof
    };

    // Apply live to connected Logitech mice (after dropping mutex)
    let (configs, overrides) = {
        let store = state.lock_store();
        (store.device_configs.clone(), store.device_overrides.clone())
    };
    for dev in enumerate_hid_devices(&configs, &overrides) {
        if let Some(pid) = parse_pid(&dev.id) {
            if let Some(dpi) = selected.locked_dpi {
                let _ = apply_hidpp_dpi(pid, dpi);
            }
            let _ = apply_hidpp_polling_rate(pid, selected.polling_rate);
        }
    }
    Ok(profile_id)
}

#[tauri::command]
fn save_profile(profile: ProfileRecord, state: State<SharedState>) -> Result<Vec<ProfileRecord>, String> {
    let mut store = state.lock_store();
    if let Some(existing) = store.profiles.iter_mut().find(|p| p.id == profile.id) {
        *existing = profile;
    } else if store.profiles.len() < 64 {
        store.profiles.push(profile);
    } else {
        return Err("Maximum of 64 profiles reached".into());
    }
    store.sanitize();
    save_store(&store)?;
    Ok(store.profiles.clone())
}

#[tauri::command]
fn get_system_backends(state: State<SharedState>) -> SystemBackends {
    let (active_in, active_out, host, port) = {
        let store = state.lock_store();
        (
            store.active_input_preset.clone(),
            store.active_output_preset.clone(),
            store.settings.openrgb_host.clone(),
            store.settings.openrgb_port,
        )
    };
    // Lock dropped BEFORE blocking subprocess / TCP I/O
    let audio = get_audio_status(active_in, active_out);
    SystemBackends {
        os: std::env::consts::OS.to_string(),
        hidpp_ready: true,
        ratbag: get_ratbag_status(),
        openrgb: probe_openrgb(&host, port),
        audio,
    }
}

fn apply_os_autostart(enabled: bool) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| format!("exe path error: {}", e))?;
    let exe_str = exe.to_string_lossy().to_string();
    if exe_str.chars().any(|c| c.is_control() || c == '"') {
        return Err("Unsupported characters in executable path".into());
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let system_root = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
        let reg_exe = std::path::PathBuf::from(system_root)
            .join("System32")
            .join("reg.exe");
        let mut cmd = std::process::Command::new(reg_exe);
        cmd.creation_flags(CREATE_NO_WINDOW);
        if enabled {
            cmd.args([
                "add",
                r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
                "/v",
                "Tactile",
                "/t",
                "REG_SZ",
                "/d",
                &format!("\"{}\"", exe_str),
                "/f",
            ]);
        } else {
            cmd.args([
                "delete",
                r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
                "/v",
                "Tactile",
                "/f",
            ]);
        }
        let _ = cmd.output();
    }

    #[cfg(target_os = "linux")]
    {
        if let Some(cfg_dir) = dirs::config_dir() {
            let desktop_path = cfg_dir.join("autostart").join("tactile.desktop");
            if enabled {
                let escaped = exe_str
                    .replace('\\', "\\\\")
                    .replace('`', "\\`")
                    .replace('$', "\\$")
                    .replace('%', "%%");
                if let Some(parent) = desktop_path.parent() {
                    std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
                }
                let content = format!(
                    "[Desktop Entry]\nType=Application\nName=Tactile\nExec=\"{}\"\nX-GNOME-Autostart-enabled=true\n",
                    escaped
                );
                std::fs::write(&desktop_path, content).map_err(|e| e.to_string())?;
            } else {
                let _ = std::fs::remove_file(&desktop_path);
            }
        }
    }

    #[cfg(target_os = "macos")]
    {
        if let Some(home) = dirs::home_dir() {
            let plist_path = home
                .join("Library")
                .join("LaunchAgents")
                .join("dev.tactile.app.plist");
            if enabled {
                let xml_escaped = exe_str
                    .replace('&', "&amp;")
                    .replace('<', "&lt;")
                    .replace('>', "&gt;")
                    .replace('\'', "&apos;");
                if let Some(parent) = plist_path.parent() {
                    std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
                }
                let plist = format!(
                    "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n<plist version=\"1.0\"><dict><key>Label</key><string>dev.tactile.app</string><key>ProgramArguments</key><array><string>{}</string></array><key>RunAtLoad</key><true/></dict></plist>\n",
                    xml_escaped
                );
                std::fs::write(&plist_path, plist).map_err(|e| e.to_string())?;
            } else {
                let _ = std::fs::remove_file(&plist_path);
            }
        }
    }

    Ok(())
}

#[tauri::command]
fn get_app_settings(state: State<SharedState>) -> AppSettings {
    state.lock_store().settings.clone()
}

#[tauri::command]
fn set_app_settings(
    mut settings: AppSettings,
    window: tauri::WebviewWindow,
    state: State<SharedState>,
) -> Result<AppSettings, String> {
    if window.label() != "main" {
        return Err("Unauthorized window caller".into());
    }
    if validate_openrgb_target(&settings.openrgb_host, settings.openrgb_port).is_err() {
        settings.openrgb_host = "127.0.0.1".into();
        settings.openrgb_port = 6742;
    }
    let (prev_autostart, saved) = {
        let mut store = state.lock_store();
        let prev = store.settings.launch_at_login;
        store.settings = settings;
        store.sanitize();
        save_store(&store)?;
        (prev, store.settings.clone())
    };
    if prev_autostart != saved.launch_at_login {
        let _ = apply_os_autostart(saved.launch_at_login);
    }
    Ok(saved)
}

#[tauri::command]
fn delete_profile(profile_id: String, state: State<SharedState>) -> Result<(String, Vec<ProfileRecord>), String> {
    let mut store = state.lock_store();
    if store.profiles.len() <= 1 {
        return Err("Cannot delete the last remaining profile".into());
    }
    store.profiles.retain(|p| p.id != profile_id);
    store.sanitize();
    save_store(&store)?;
    Ok((store.active_profile_id.clone(), store.profiles.clone()))
}

#[tauri::command]
fn export_store_json(
    window: tauri::WebviewWindow,
    state: State<SharedState>,
) -> Result<String, String> {
    if window.label() != "main" {
        return Err("Unauthorized window caller".into());
    }
    // Strip local-only secret Gist ID so exported profiles never leak unlisted cloud URLs
    let mut portable = state.lock_store().clone();
    portable.gist_id = None;
    serde_json::to_string_pretty(&portable).map_err(|e| format!("Export failed: {}", e))
}

#[tauri::command]
fn import_store_json(
    raw_json: String,
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    state: State<SharedState>,
) -> Result<String, String> {
    if window.label() != "main" {
        return Err("Unauthorized window caller".into());
    }
    if raw_json.len() > MAX_IMPORT_BYTES {
        return Err("Config file exceeds 512 KB limit".into());
    }
    let mut parsed: AppStore =
        serde_json::from_str(&raw_json).map_err(|e| format!("Invalid Tactile JSON: {}", e))?;
    parsed.sanitize();
    let show_tray = {
        let mut store = state.lock_store();
        // Preserve local host-security settings on untrusted JSON import
        parsed.gist_id = store.gist_id.clone();
        parsed.settings.launch_at_login = store.settings.launch_at_login;
        parsed.settings.auto_install_updates = store.settings.auto_install_updates;
        parsed.settings.openrgb_host = store.settings.openrgb_host.clone();
        parsed.settings.openrgb_port = store.settings.openrgb_port;
        *store = parsed;
        save_store(&store)?;
        store.tray.show_tray_icon
    };
    if let Some(tray) = app.tray_by_id("tactile-tray") {
        let _ = tray.set_visible(show_tray);
    }
    Ok("Imported configuration successfully".into())
}

#[tauri::command]
fn get_config_dir_path() -> String {
    store_path()
        .parent()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|| "AppData/tactile".into())
}

#[tauri::command]
fn open_config_folder(window: tauri::WebviewWindow) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Unauthorized window caller".into());
    }
    let dir = store_path()
        .parent()
        .map(|p| p.to_path_buf())
        .ok_or_else(|| "Config directory not found".to_string())?;
    let _ = std::fs::create_dir_all(&dir);
    #[cfg(target_os = "windows")]
    {
        let system_root = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
        let explorer = std::path::PathBuf::from(system_root).join("explorer.exe");
        std::process::Command::new(explorer)
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("Failed to open Explorer: {}", e))?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("Failed to open folder: {}", e))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("Failed to open Finder: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
fn get_tray_settings(state: State<SharedState>) -> TraySettings {
    state.lock_store().tray.clone()
}

#[tauri::command]
fn set_tray_settings(
    settings: TraySettings,
    app: tauri::AppHandle,
    state: State<SharedState>,
) -> Result<TraySettings, String> {
    let saved = {
        let mut store = state.lock_store();
        store.tray = settings;
        store.sanitize();
        save_store(&store)?;
        store.tray.clone()
    };
    if let Some(tray) = app.tray_by_id("tactile-tray") {
        let _ = tray.set_visible(saved.show_tray_icon);
    }
    Ok(saved)
}

#[tauri::command]
fn open_main_tab(tab: String, app: tauri::AppHandle) {
    if let Some(popup) = app.get_webview_window("tray-popup") {
        let _ = popup.hide();
    }
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
        let _ = win.emit("navigate-tab", tab);
    }
}

#[tauri::command]
fn get_corsair_telemetry(device_id: String) -> Result<CorsairHeadsetTelemetry, String> {
    let pid = parse_corsair_pid(&device_id)
        .ok_or_else(|| "Not a supported Corsair USB headset".to_string())?;
    read_corsair_void_battery(pid)
}

#[tauri::command]
fn get_headset_config(device_id: String, state: State<SharedState>) -> HeadsetConfig {
    let id: String = device_id.chars().take(64).collect();
    let mut store = state.lock_store();
    store.headset_configs.entry(id).or_default().clone()
}

#[tauri::command]
fn set_headset_config(
    device_id: String,
    mut config: HeadsetConfig,
    state: State<SharedState>,
) -> Result<HeadsetActionResult, String> {
    config.sanitize();
    let id: String = device_id.chars().take(64).collect();
    let prev = {
        let mut store = state.lock_store();
        let old = store.headset_configs.get(&id).cloned();
        store.headset_configs.insert(id.clone(), config.clone());
        save_store(&store)?;
        old
    };

    if let Some(pid) = parse_corsair_pid(&id) {
        let mut applied_parts: Vec<String> = Vec::new();
        let sidetone_changed = prev.as_ref().map(|p| p.sidetone != config.sidetone).unwrap_or(true);
        let led_on = config.lighting_mode != "off";
        let prev_led_on = prev.as_ref().map(|p| p.lighting_mode != "off").unwrap_or(!led_on);
        let voice_changed = prev
            .as_ref()
            .map(|p| p.voice_prompts != config.voice_prompts)
            .unwrap_or(true);

        if sidetone_changed {
            if let Ok(m) = apply_corsair_void_sidetone(pid, config.sidetone) {
                applied_parts.push(m);
            }
        }
        if led_on != prev_led_on {
            if let Ok(m) = apply_corsair_void_led(pid, led_on) {
                applied_parts.push(m);
            }
        }
        if voice_changed {
            if let Ok(m) = apply_corsair_void_voice_prompts(pid, config.voice_prompts) {
                applied_parts.push(m);
            }
        }

        if !applied_parts.is_empty() {
            return Ok(HeadsetActionResult {
                ok: true,
                message: applied_parts.join(" · "),
                hardware_applied: true,
                config,
            });
        }
    } else if let Some((vid, pid)) = parse_usb_vid_pid(&id) {
        if vid == HS_STEELSERIES_VID {
            let sidetone_changed = prev
                .as_ref()
                .map(|p| p.sidetone != config.sidetone)
                .unwrap_or(true);
            if sidetone_changed {
                if let Ok(msg) = apply_steelseries_sidetone(pid, config.sidetone) {
                    return Ok(HeadsetActionResult {
                        ok: true,
                        message: msg,
                        hardware_applied: true,
                        config,
                    });
                }
            }
        }
    }

    Ok(HeadsetActionResult {
        ok: true,
        message: "Headset profile saved".into(),
        hardware_applied: false,
        config,
    })
}

#[tauri::command]
fn set_openrgb_color_cmd(
    target_index: Option<u32>,
    color: String,
    state: State<SharedState>,
) -> Result<String, String> {
    let (host, port) = {
        let store = state.lock_store();
        (store.settings.openrgb_host.clone(), store.settings.openrgb_port)
    };
    set_openrgb_color(&host, port, target_index, &color)
}

#[tauri::command]
fn get_macros(state: State<SharedState>) -> Vec<MacroRecord> {
    state.lock_store().macros.clone()
}

#[tauri::command]
fn save_macro(
    macro_record: MacroRecord,
    state: State<SharedState>,
) -> Result<Vec<MacroRecord>, String> {
    let mut store = state.lock_store();
    if let Some(existing) = store.macros.iter_mut().find(|m| m.id == macro_record.id) {
        *existing = macro_record;
    } else if store.macros.len() < 64 {
        store.macros.push(macro_record);
    } else {
        return Err("Maximum of 64 macros reached".into());
    }
    store.sanitize();
    save_store(&store)?;
    Ok(store.macros.clone())
}

#[tauri::command]
fn delete_macro(macro_id: String, state: State<SharedState>) -> Result<Vec<MacroRecord>, String> {
    let mut store = state.lock_store();
    store.macros.retain(|m| m.id != macro_id);
    // Clear any button mappings pointing at the deleted macro
    let tag = format!("macro:{}", macro_id);
    for cfg in store.device_configs.values_mut() {
        for btn in &mut cfg.buttons {
            if btn.action == tag {
                btn.action = "disabled".into();
            }
        }
    }
    save_store(&store)?;
    Ok(store.macros.clone())
}

#[tauri::command]
fn get_cloud_gist_id(state: State<SharedState>) -> Option<String> {
    state.lock_store().gist_id.clone()
}

#[tauri::command]
fn push_cloud_gist(
    token: String,
    gist_id: Option<String>,
    window: tauri::WebviewWindow,
    state: State<SharedState>,
) -> Result<String, String> {
    if window.label() != "main" {
        return Err("Unauthorized window caller".into());
    }
    let (payload, existing_gid) = {
        let mut portable = state.lock_store().clone();
        let gid = gist_id.or_else(|| portable.gist_id.clone());
        portable.gist_id = None;
        let json = serde_json::to_string_pretty(&portable)
            .map_err(|e| format!("Failed serializing config: {}", e))?;
        (json, gid)
    };
    let saved_id = push_to_gist(&token, existing_gid.as_deref(), &payload)?;
    {
        let mut store = state.lock_store();
        store.gist_id = Some(saved_id.clone());
        let _ = save_store(&store);
    }
    Ok(saved_id)
}

#[tauri::command]
fn pull_cloud_gist(
    token: String,
    gist_id: String,
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    state: State<SharedState>,
) -> Result<String, String> {
    if window.label() != "main" {
        return Err("Unauthorized window caller".into());
    }
    let raw = pull_from_gist(&token, &gist_id)?;
    let mut parsed: AppStore =
        serde_json::from_str(&raw).map_err(|e| format!("Invalid remote Tactile JSON: {}", e))?;
    parsed.gist_id = Some(gist_id.trim().to_string());
    parsed.sanitize();
    let show_tray = {
        let mut store = state.lock_store();
        // Preserve local security-sensitive settings when pulling remote Gist
        parsed.settings.launch_at_login = store.settings.launch_at_login;
        parsed.settings.auto_install_updates = store.settings.auto_install_updates;
        parsed.settings.openrgb_host = store.settings.openrgb_host.clone();
        parsed.settings.openrgb_port = store.settings.openrgb_port;
        *store = parsed;
        save_store(&store)?;
        store.tray.show_tray_icon
    };
    if let Some(tray) = app.tray_by_id("tactile-tray") {
        let _ = tray.set_visible(show_tray);
    }
    Ok("Pulled configuration from GitHub Gist".into())
}

#[tauri::command]
fn check_updates() -> UpdateInfo {
    check_for_updates()
}

#[tauri::command]
fn open_release_url(url: String, window: tauri::WebviewWindow) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Unauthorized window caller".into());
    }
    open_tactile_url(&url)
}

#[tauri::command]
async fn install_update(
    url: String,
    asset_name: String,
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
) -> Result<String, String> {
    if window.label() != "main" {
        return Err("Unauthorized window caller".into());
    }
    tauri::async_runtime::spawn_blocking(move || download_and_install_update(&app, &url, &asset_name))
        .await
        .map_err(|e| format!("Update worker error: {}", e))?
}

#[tauri::command]
fn quit_app(app: tauri::AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn select_audio_preset(
    preset_id: String,
    _category: String,
    _easyeffects_name: String,
    state: State<SharedState>,
) -> Result<String, String> {
    // Allowlist strictly against built-in presets (prevents CLI flag injection)
    let Some(matched) = builtin_audio_presets().into_iter().find(|p| p.id == preset_id) else {
        return Err(format!("Unknown audio preset '{}'", preset_id));
    };
    {
        let mut store = state.lock_store();
        if matched.category == "input" {
            store.active_input_preset = Some(matched.id.clone());
        } else {
            store.active_output_preset = Some(matched.id.clone());
        }
        let _ = save_store(&store);
    }
    apply_easyeffects_preset(&matched.easyeffects_name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_store = load_store();
    let start_minimized = initial_store.tray.start_minimized && initial_store.tray.show_tray_icon;
    let show_tray = initial_store.tray.show_tray_icon;

    tauri::Builder::default()
        .manage(SharedState {
            store: Mutex::new(initial_store),
            last_tray_blur: Mutex::new(None),
        })
        .setup(move |app| {
            let _popup = WebviewWindowBuilder::new(
                app,
                "tray-popup",
                WebviewUrl::App("index.html?view=tray".into()),
            )
            .title("Tactile Tray")
            .inner_size(296.0, 384.0)
            .resizable(false)
            .decorations(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .visible(false)
            .build()?;

            let icon = Image::from_bytes(include_bytes!("../icons/icon.png"))
                .or_else(|_| {
                    app.default_window_icon()
                        .cloned()
                        .ok_or_else(|| tauri::Error::AssetNotFound("tray icon".into()))
                })?;

            let tray = TrayIconBuilder::with_id("tactile-tray")
                .icon(icon)
                .tooltip("Tactile")
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left | MouseButton::Right,
                        button_state: MouseButtonState::Up,
                        position,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        let st = app.state::<SharedState>();
                        // Suppress immediate re-open if tray click just blurred/hid the popup
                        if let Some(last_blur) = *st.last_tray_blur.lock().unwrap_or_else(|e| e.into_inner()) {
                            if last_blur.elapsed() < Duration::from_millis(250) {
                                return;
                            }
                        }

                        if let Some(popup) = app.get_webview_window("tray-popup") {
                            if popup.is_visible().unwrap_or(false) {
                                let _ = popup.hide();
                                return;
                            }

                            // Resolve the monitor that actually contains the tray click position
                            let target_mon = popup
                                .available_monitors()
                                .ok()
                                .and_then(|mons| {
                                    mons.into_iter().find(|m| {
                                        let p = m.position();
                                        let s = m.size();
                                        let cx = position.x as i32;
                                        let cy = position.y as i32;
                                        cx >= p.x
                                            && cx < p.x + s.width as i32
                                            && cy >= p.y
                                            && cy < p.y + s.height as i32
                                    })
                                })
                                .or_else(|| popup.current_monitor().ok().flatten());

                            let scale = target_mon
                                .as_ref()
                                .map(|m| m.scale_factor())
                                .unwrap_or_else(|| popup.scale_factor().unwrap_or(1.0));
                            let pop_w = (296.0 * scale) as i32;
                            let pop_h = (384.0 * scale) as i32;
                            let margin = (12.0 * scale) as i32;
                            let taskbar_pad = (52.0 * scale) as i32;

                            let mut x = position.x as i32 - pop_w / 2;
                            let mut y = position.y as i32 - pop_h - margin;

                            if let Some(mon) = target_mon {
                                let mon_pos = mon.position();
                                let mon_size = mon.size();
                                let min_x = mon_pos.x + margin;
                                let max_x = mon_pos.x + mon_size.width as i32 - pop_w - margin;
                                let min_y = mon_pos.y + margin;
                                let max_y = mon_pos.y + mon_size.height as i32 - pop_h - taskbar_pad;
                                x = x.clamp(min_x, max_x.max(min_x));
                                y = y.clamp(min_y, max_y.max(min_y));
                            }

                            let _ = popup.set_position(PhysicalPosition::new(x, y));
                            let _ = popup.set_always_on_top(true);
                            let _ = popup.show();
                            let _ = popup.set_focus();
                            let _ = popup.emit("tray-opened", ());
                        }
                    }
                })
                .build(app)?;

            let _ = tray.set_visible(show_tray);

            if start_minimized {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.hide();
                }
            }

            // Lightweight foreground-window watcher for automatic game/app profile switching
            let watch_handle = app.handle().clone();
            std::thread::spawn(move || {
                let mut last_proc = String::new();
                loop {
                    std::thread::sleep(Duration::from_millis(2500));
                    let st = watch_handle.state::<SharedState>();
                    if !st.lock_store().settings.auto_switch_profiles {
                        last_proc.clear();
                        continue;
                    }
                    let Some(proc_name) = window_watcher::get_active_process_name() else {
                        continue;
                    };
                    if proc_name == last_proc {
                        continue;
                    }
                    last_proc = proc_name.clone();

                    let matched_profile = {
                        let store = st.lock_store();
                        store
                            .profiles
                            .iter()
                            .find(|p| {
                                p.app_match
                                    .as_deref()
                                    .map(|m| {
                                        let target = m.trim().to_lowercase();
                                        !target.is_empty()
                                            && (proc_name == target
                                                || proc_name.contains(&target))
                                    })
                                    .unwrap_or(false)
                            })
                            .filter(|p| p.id != store.active_profile_id)
                            .cloned()
                    };

                    if let Some(prof) = matched_profile {
                        let (configs, overrides) = {
                            let mut store = st.lock_store();
                            store.active_profile_id = prof.id.clone();
                            for cfg in store.device_configs.values_mut() {
                                if let Some(dpi) = prof.locked_dpi {
                                    cfg.dpi_stages = vec![dpi.clamp(100, 25600)];
                                    cfg.active_stage = 0;
                                }
                                cfg.polling_rate = prof.polling_rate;
                                if prof.disable_dpi_buttons {
                                    for btn in &mut cfg.buttons {
                                        if btn.id == 5 || btn.id == 6 || btn.id == 7 {
                                            btn.action = "disabled".into();
                                        }
                                    }
                                }
                            }
                            let _ = save_store(&store);
                            (store.device_configs.clone(), store.device_overrides.clone())
                        };
                        for dev in enumerate_hid_devices(&configs, &overrides) {
                            if let Some(pid) = parse_pid(&dev.id) {
                                if let Some(dpi) = prof.locked_dpi {
                                    let _ = apply_hidpp_dpi(pid, dpi);
                                }
                                let _ = apply_hidpp_polling_rate(pid, prof.polling_rate);
                            } else if let Some(pid) = parse_razer_pid(&dev.id) {
                                if let Some(dpi) = prof.locked_dpi {
                                    let _ = apply_razer_dpi(pid, dpi);
                                }
                                let _ = apply_razer_polling_rate(pid, prof.polling_rate);
                            } else if let Some(pid) = parse_steelseries_pid(&dev.id) {
                                if let Some(dpi) = prof.locked_dpi {
                                    let _ = apply_steelseries_dpi(pid, dpi);
                                }
                                let _ = apply_steelseries_polling_rate(pid, prof.polling_rate);
                            } else if dev.kind == "mouse" {
                                if let Some(dpi) = prof.locked_dpi {
                                    let _ = apply_ratbag_dpi(&dev.name, dpi);
                                }
                                let _ = apply_ratbag_rate(&dev.name, prof.polling_rate);
                            }
                        }
                        if let Some(win) = watch_handle.get_webview_window("main") {
                            let _ = win.emit("profile-auto-switched", &prof.id);
                        }
                    }
                }
            });

            // System-wide global hotkeys (works inside fullscreen games on Windows)
            let hk_handle = app.handle().clone();
            spawn_global_hotkey_listener(move |hk_id| {
                match hk_id {
                    1 => {
                        let msg = toggle_system_mute().unwrap_or_else(|e| e);
                        if let Some(win) = hk_handle.get_webview_window("main") {
                            let _ = win.emit("global-hotkey-triggered", msg);
                        }
                    }
                    2 => {
                        let shared = hk_handle.state::<SharedState>();
                        let next_name = {
                            let mut store = shared.lock_store();
                            if store.profiles.is_empty() {
                                None
                            } else {
                                let cur_idx = store
                                    .profiles
                                    .iter()
                                    .position(|p| p.id == store.active_profile_id)
                                    .unwrap_or(0);
                                let next = store.profiles[(cur_idx + 1) % store.profiles.len()].clone();
                                store.active_profile_id = next.id.clone();
                                let _ = save_store(&store);
                                Some(next)
                            }
                        };
                        if let Some(prof) = next_name {
                            if let Some(win) = hk_handle.get_webview_window("main") {
                                let _ = win.emit("profile-auto-switched", &prof.id);
                            }
                        }
                    }
                    3 => {
                        let shared = hk_handle.state::<SharedState>();
                        let (configs, overrides) = {
                            let store = shared.lock_store();
                            (store.device_configs.clone(), store.device_overrides.clone())
                        };
                        for dev in enumerate_hid_devices(&configs, &overrides) {
                            if let Some(pid) = parse_pid(&dev.id) {
                                let _ = apply_hidpp_dpi(pid, 800);
                            }
                        }
                        if let Some(win) = hk_handle.get_webview_window("main") {
                            let _ = win.emit("global-hotkey-triggered", "Locked 800 DPI (Global Hotkey)");
                        }
                    }
                    _ => {}
                }
            });

            // Lightweight USB hotplug watcher (notifies main & tray when gear is plugged/unplugged)
            let hotplug_handle = app.handle().clone();
            std::thread::spawn(move || {
                let mut prev = usb_device_signature();
                loop {
                    std::thread::sleep(Duration::from_millis(2500));
                    let next = usb_device_signature();
                    if next != prev {
                        prev = next;
                        if let Some(win) = hotplug_handle.get_webview_window("main") {
                            let _ = win.emit("usb-devices-changed", ());
                        }
                        if let Some(pop) = hotplug_handle.get_webview_window("tray-popup") {
                            let _ = pop.emit("tray-opened", ());
                        }
                    }
                }
            });

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "tray-popup" {
                if let WindowEvent::Focused(false) = event {
                    let st = window.app_handle().state::<SharedState>();
                    *st.last_tray_blur.lock().unwrap_or_else(|e| e.into_inner()) = Some(Instant::now());
                    let _ = window.hide();
                }
                return;
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                let st = window.app_handle().state::<SharedState>();
                let tray = st.lock_store().tray.clone();
                if tray.close_to_tray && tray.show_tray_icon {
                    api.prevent_close();
                    let _ = window.hide();
                } else {
                    window.app_handle().exit(0);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            list_devices,
            save_device_override,
            list_os_cameras,
            get_system_telemetry,
            get_os_mouse_settings_cmd,
            set_os_mouse_settings_cmd,
            list_running_apps_cmd,
            reset_device_config,
            list_global_hotkeys_cmd,
            get_openlinkhub_status_cmd,
            get_supported_catalog_cmd,
            set_sensor_tuning,
            sample_screen_ambient_cmd,
            set_app_audio_volume_cmd,
            set_app_audio_mute_cmd,
            play_macro,
            get_audio_mixer_cmd,
            set_system_volume_cmd,
            toggle_system_mute_cmd,
            set_default_audio_endpoint_cmd,
            encode_share_code,
            import_share_code,
            get_device_config,
            apply_dpi_config,
            set_polling_rate,
            set_button_mapping,
            set_onboard_mode,
            set_rgb_config,
            get_profiles,
            select_profile,
            save_profile,
            get_system_backends,
            select_audio_preset,
            get_tray_settings,
            set_tray_settings,
            get_app_settings,
            set_app_settings,
            delete_profile,
            export_store_json,
            import_store_json,
            get_config_dir_path,
            open_config_folder,
            open_main_tab,
            quit_app,
            check_updates,
            open_release_url,
            install_update,
            get_headset_config,
            set_headset_config,
            get_corsair_telemetry,
            set_openrgb_color_cmd,
            get_macros,
            save_macro,
            delete_macro,
            get_cloud_gist_id,
            push_cloud_gist,
            pull_cloud_gist,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Tactile");
}

#[cfg(test)]
mod unit_tests {
    use super::*;

    #[test]
    fn test_parse_hex_rgb() {
        assert_eq!(parse_hex_rgb("#E61919"), Ok((0xE6, 0x19, 0x19)));
        assert_eq!(parse_hex_rgb("00b8fc"), Ok((0x00, 0xB8, 0xFC)));
        assert!(parse_hex_rgb("#FFF").is_err());
        assert!(parse_hex_rgb("not-hex").is_err());
    }

    #[test]
    fn test_known_usb_devices() {
        assert_eq!(
            hid_backend::known_usb_device(0x1B1C, 0x0A50).map(|t| t.0),
            Some("Corsair Void Elite Wireless")
        );
        assert_eq!(
            hid_backend::known_usb_device(0x0C45, 0x8006).map(|t| t.0),
            Some("Tecware Phantom Low Profile")
        );
        assert_eq!(
            hid_backend::known_usb_device(0x054C, 0x0CE6).map(|t| t.2),
            Some("gamepad")
        );
    }

    #[test]
    fn test_openrgb_ssrf_and_dns_guard() {
        assert!(validate_openrgb_target("127.0.0.1", 6742).is_ok());
        assert!(validate_openrgb_target("localhost", 6742).is_ok());
        assert!(validate_openrgb_target("192.168.1.50", 6742).is_ok());
        assert!(validate_openrgb_target("8.8.8.8", 6742).is_err());
        assert!(validate_openrgb_target("evil.example.com", 6742).is_err());
        assert!(validate_openrgb_target("127.0.0.1", 80).is_err());
    }

    #[test]
    fn test_store_sanitize_bounds_and_tray_lockout() {
        let mut store = AppStore::default();
        store.tray.show_tray_icon = false;
        store.tray.close_to_tray = true;
        store.tray.start_minimized = true;
        for i in 0..80 {
            store.device_overrides.insert(
                format!("dev-{}", i),
                DeviceOverride {
                    custom_name: Some("X".repeat(120)),
                    custom_kind: Some("invalid-kind".into()),
                    custom_image: None,
                    hidden: false,
                },
            );
        }
        store.sanitize();
        assert!(!store.tray.close_to_tray);
        assert!(!store.tray.start_minimized);
        assert!(store.device_overrides.len() <= 64);
        for ov in store.device_overrides.values() {
            assert!(ov.custom_name.as_deref().unwrap_or("").len() <= 64);
            assert!(ov.custom_kind.is_none());
        }
    }

    #[test]
    fn test_updater_url_traversal_blocked() {
        assert!(open_tactile_url("https://github.com/aboveproof/Tactile/../../evil/repo").is_err());
        assert!(open_tactile_url("https://github.com/aboveproof/Tactile/%2e%2e/evil").is_err());
        assert!(open_tactile_url("https://evil.example.com/Tactile").is_err());
    }

    #[test]
    fn test_glorious_sinowealth_encoders() {
        assert_eq!(glorious_hid::encode_glorious_polling_code(125), 0x01);
        assert_eq!(glorious_hid::encode_glorious_polling_code(500), 0x03);
        assert_eq!(glorious_hid::encode_glorious_polling_code(1000), 0x04);
        assert_eq!(glorious_hid::encode_glorious_dpi_step(800), 7);
        assert_eq!(glorious_hid::encode_glorious_dpi_step(1600), 15);
    }

    #[test]
    fn test_headset_arctis_battery_parser() {
        assert_eq!(headset_hid::parse_arctis_battery(&[0x06, 0x18, 85, 0x00], false), Some(85));
        assert_eq!(headset_hid::parse_arctis_battery(&[0x06, 0x18, 3, 0x00], false), Some(3));
        assert_eq!(headset_hid::parse_arctis_battery(&[0x00, 0xB0, 4, 0x00], true), Some(100));
        assert_eq!(headset_hid::parse_arctis_battery(&[0x06, 0x18, 0, 0x00], false), None);
    }

    #[test]
    fn test_compx_high_dpi_encoding() {
        assert_eq!(compx_hid::encode_compx_dpi(800), (15, 0));
        assert_eq!(compx_hid::encode_compx_dpi(12800), (255, 0));
        assert_eq!(compx_hid::encode_compx_dpi(12850), (0, 1));
        assert_eq!(compx_hid::encode_compx_dpi(26000), (7, 2));
    }

    #[test]
    fn test_supported_catalog_has_multi_brand_coverage() {
        let cat = device_catalog::get_supported_catalog();
        assert!(cat.len() >= 60);
        assert!(cat.iter().any(|d| d.brand == "Logitech"));
        assert!(cat.iter().any(|d| d.brand == "Razer"));
        assert!(cat.iter().any(|d| d.brand == "Corsair"));
        assert!(cat.iter().any(|d| d.brand == "Pulsar"));
        assert!(cat.iter().any(|d| d.brand == "Lamzu"));
        assert!(cat.iter().any(|d| d.brand == "Glorious"));
    }

    #[test]
    fn test_steelseries_sidetone_export_symbol() {
        let _ = HS_STEELSERIES_VID;
        let _ = apply_steelseries_sidetone;
    }
}
