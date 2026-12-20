mod hid_backend;
mod linux_backends;
mod openrgb;
mod profiles;
mod updater;

use hid_backend::{
    apply_hidpp_button_remap, apply_hidpp_dpi, apply_hidpp_onboard_mode, apply_hidpp_polling_rate,
    apply_hidpp_rgb, default_device_config, enumerate_hid_devices, parse_hex_rgb, DeviceConfig,
    DeviceSummary,
};
use linux_backends::{
    apply_easyeffects_preset, builtin_audio_presets, get_audio_status, get_ratbag_status,
    AudioStatus, RatbagStatus,
};
use openrgb::{probe_openrgb, validate_openrgb_target, OpenRgbStatus};
use profiles::{
    load_store, save_store, AppSettings, AppStore, HeadsetConfig, ProfileRecord, TraySettings,
};
use updater::{check_for_updates, open_tactile_url, UpdateInfo};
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

#[tauri::command]
fn list_devices(state: State<SharedState>) -> Vec<DeviceSummary> {
    let configs = state.lock_store().device_configs.clone();
    // Mutex dropped BEFORE blocking USB HID enumeration & live DPI reads
    enumerate_hid_devices(&configs)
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

    // Perform HID++ USB write after dropping mutex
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
    if !matches!(polling_rate, 125 | 250 | 500 | 1000) {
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
    if !ALLOWED_ACTIONS.contains(&action.as_str()) {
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
    let configs = state.lock_store().device_configs.clone();
    for dev in enumerate_hid_devices(&configs) {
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
    state: State<SharedState>,
) -> Result<AppSettings, String> {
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
fn export_store_json(state: State<SharedState>) -> Result<String, String> {
    let store = state.lock_store();
    serde_json::to_string_pretty(&*store).map_err(|e| format!("Export failed: {}", e))
}

#[tauri::command]
fn import_store_json(raw_json: String, state: State<SharedState>) -> Result<String, String> {
    if raw_json.len() > MAX_IMPORT_BYTES {
        return Err("Config file exceeds 512 KB limit".into());
    }
    let mut parsed: AppStore =
        serde_json::from_str(&raw_json).map_err(|e| format!("Invalid Tactile JSON: {}", e))?;
    parsed.sanitize();
    if validate_openrgb_target(&parsed.settings.openrgb_host, parsed.settings.openrgb_port).is_err() {
        parsed.settings.openrgb_host = "127.0.0.1".into();
        parsed.settings.openrgb_port = 6742;
    }
    let mut store = state.lock_store();
    *store = parsed;
    save_store(&store)?;
    Ok("Imported configuration successfully".into())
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
) -> Result<HeadsetConfig, String> {
    config.sanitize();
    let id: String = device_id.chars().take(64).collect();
    let mut store = state.lock_store();
    store.headset_configs.insert(id, config.clone());
    save_store(&store)?;
    Ok(config)
}

#[tauri::command]
fn check_updates() -> UpdateInfo {
    check_for_updates()
}

#[tauri::command]
fn open_release_url(url: String) -> Result<(), String> {
    open_tactile_url(&url)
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
                .unwrap_or_else(|_| app.default_window_icon().unwrap().clone());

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
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            list_devices,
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
            open_main_tab,
            quit_app,
            check_updates,
            open_release_url,
            get_headset_config,
            set_headset_config,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Tactile");
}
