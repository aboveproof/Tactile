mod hid_backend;
mod linux_backends;
mod openrgb;
mod profiles;

use hid_backend::{
    apply_hidpp_button_remap, apply_hidpp_dpi, apply_hidpp_onboard_mode, apply_hidpp_polling_rate,
    apply_hidpp_rgb, default_device_config, enumerate_hid_devices, DeviceConfig, DeviceSummary,
};
use linux_backends::{
    apply_easyeffects_preset, get_audio_status, get_ratbag_status, AudioStatus, RatbagStatus,
};
use openrgb::{probe_openrgb, OpenRgbStatus};
use profiles::{load_store, save_store, AppSettings, AppStore, ProfileRecord, TraySettings};
use serde::Serialize;
use std::sync::Mutex;
use tauri::{
    image::Image,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, PhysicalPosition, State, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};

struct SharedState {
    store: Mutex<AppStore>,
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
    let store = state.store.lock().unwrap();
    enumerate_hid_devices(&store.device_configs)
}

#[tauri::command]
fn get_device_config(device_id: String, name: String, state: State<SharedState>) -> DeviceConfig {
    let mut store = state.store.lock().unwrap();
    store
        .device_configs
        .entry(device_id.clone())
        .or_insert_with(|| default_device_config(&device_id, &name))
        .clone()
}

#[tauri::command]
fn apply_dpi_config(
    device_id: String,
    dpi_stages: Vec<u16>,
    active_stage: usize,
    state: State<SharedState>,
) -> ActionResult {
    let stages: Vec<u16> = if dpi_stages.is_empty() {
        vec![800]
    } else {
        dpi_stages.into_iter().map(|d| d.clamp(100, 25600)).collect()
    };
    let idx = active_stage.min(stages.len() - 1);
    let target_dpi = stages[idx];

    let mut store = state.store.lock().unwrap();
    let cfg = store
        .device_configs
        .entry(device_id.clone())
        .or_insert_with(|| default_device_config(&device_id, "Logitech Device"));
    cfg.dpi_stages = stages;
    cfg.active_stage = idx;
    let updated = cfg.clone();
    let _ = save_store(&store);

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
    let mut store = state.store.lock().unwrap();
    let cfg = store
        .device_configs
        .entry(device_id.clone())
        .or_insert_with(|| default_device_config(&device_id, "Logitech Device"));
    cfg.polling_rate = polling_rate;
    let updated = cfg.clone();
    let _ = save_store(&store);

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
    let mut store = state.store.lock().unwrap();
    let cfg = store
        .device_configs
        .entry(device_id.clone())
        .or_insert_with(|| default_device_config(&device_id, "Logitech Device"));

    let mut target_cid = None;
    for btn in &mut cfg.buttons {
        if btn.id == button_id {
            btn.action = action.clone();
            target_cid = Some(btn.cid);
            break;
        }
    }
    let updated = cfg.clone();
    let _ = save_store(&store);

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
    let mut store = state.store.lock().unwrap();
    let cfg = store
        .device_configs
        .entry(device_id.clone())
        .or_insert_with(|| default_device_config(&device_id, "Logitech Device"));
    cfg.onboard_mode = enabled;
    cfg.onboard_slot = slot.clamp(1, 5);
    let updated = cfg.clone();
    let _ = save_store(&store);

    if let Some(pid) = parse_pid(&device_id) {
        match apply_hidpp_onboard_mode(pid, enabled, slot) {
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
                format!("Onboard Memory Mode enabled (Slot {})", slot.clamp(1, 5))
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
    let mut store = state.store.lock().unwrap();
    let cfg = store
        .device_configs
        .entry(device_id.clone())
        .or_insert_with(|| default_device_config(&device_id, "Logitech Device"));
    cfg.rgb_enabled = enabled;
    cfg.rgb_mode = mode;
    cfg.rgb_color = color.clone();
    cfg.rgb_brightness = brightness.min(100);
    let updated = cfg.clone();
    let _ = save_store(&store);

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
    let store = state.store.lock().unwrap();
    (store.active_profile_id.clone(), store.profiles.clone())
}

#[tauri::command]
fn select_profile(profile_id: String, state: State<SharedState>) -> Result<String, String> {
    let mut store = state.store.lock().unwrap();
    if !store.profiles.iter().any(|p| p.id == profile_id) {
        return Err("Profile not found".into());
    }
    store.active_profile_id = profile_id.clone();
    save_store(&store)?;
    Ok(profile_id)
}

#[tauri::command]
fn save_profile(profile: ProfileRecord, state: State<SharedState>) -> Result<Vec<ProfileRecord>, String> {
    let mut store = state.store.lock().unwrap();
    if let Some(existing) = store.profiles.iter_mut().find(|p| p.id == profile.id) {
        *existing = profile;
    } else {
        store.profiles.push(profile);
    }
    save_store(&store)?;
    Ok(store.profiles.clone())
}

#[tauri::command]
fn get_system_backends(state: State<SharedState>) -> SystemBackends {
    let store = state.store.lock().unwrap();
    let audio = get_audio_status(
        store.active_input_preset.clone(),
        store.active_output_preset.clone(),
    );
    let host = store.settings.openrgb_host.clone();
    let port = store.settings.openrgb_port;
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

    #[cfg(target_os = "windows")]
    {
        let mut cmd = std::process::Command::new("reg");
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
                let _ = std::fs::create_dir_all(desktop_path.parent().unwrap());
                let content = format!(
                    "[Desktop Entry]\nType=Application\nName=Tactile\nExec=\"{}\"\nX-GNOME-Autostart-enabled=true\n",
                    exe_str
                );
                let _ = std::fs::write(&desktop_path, content);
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
                let _ = std::fs::create_dir_all(plist_path.parent().unwrap());
                let plist = format!(
                    "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n<plist version=\"1.0\"><dict><key>Label</key><string>dev.tactile.app</string><key>ProgramArguments</key><array><string>{}</string></array><key>RunAtLoad</key><true/></dict></plist>\n",
                    exe_str
                );
                let _ = std::fs::write(&plist_path, plist);
            } else {
                let _ = std::fs::remove_file(&plist_path);
            }
        }
    }

    Ok(())
}

#[tauri::command]
fn get_app_settings(state: State<SharedState>) -> AppSettings {
    state.store.lock().unwrap().settings.clone()
}

#[tauri::command]
fn set_app_settings(
    settings: AppSettings,
    state: State<SharedState>,
) -> Result<AppSettings, String> {
    let mut store = state.store.lock().unwrap();
    let prev_autostart = store.settings.launch_at_login;
    store.settings = settings.clone();
    save_store(&store)?;
    if prev_autostart != settings.launch_at_login {
        let _ = apply_os_autostart(settings.launch_at_login);
    }
    Ok(settings)
}

#[tauri::command]
fn delete_profile(profile_id: String, state: State<SharedState>) -> Result<Vec<ProfileRecord>, String> {
    let mut store = state.store.lock().unwrap();
    if store.profiles.len() <= 1 {
        return Err("Cannot delete the last remaining profile".into());
    }
    store.profiles.retain(|p| p.id != profile_id);
    if store.active_profile_id == profile_id {
        store.active_profile_id = store.profiles[0].id.clone();
    }
    save_store(&store)?;
    Ok(store.profiles.clone())
}

#[tauri::command]
fn export_store_json(state: State<SharedState>) -> Result<String, String> {
    let store = state.store.lock().unwrap();
    serde_json::to_string_pretty(&*store).map_err(|e| format!("Export failed: {}", e))
}

#[tauri::command]
fn import_store_json(raw_json: String, state: State<SharedState>) -> Result<String, String> {
    let parsed: AppStore =
        serde_json::from_str(&raw_json).map_err(|e| format!("Invalid Tactile JSON: {}", e))?;
    let mut store = state.store.lock().unwrap();
    *store = parsed;
    save_store(&store)?;
    Ok("Imported configuration successfully".into())
}

#[tauri::command]
fn get_tray_settings(state: State<SharedState>) -> TraySettings {
    state.store.lock().unwrap().tray.clone()
}

#[tauri::command]
fn set_tray_settings(
    settings: TraySettings,
    app: tauri::AppHandle,
    state: State<SharedState>,
) -> Result<TraySettings, String> {
    let mut store = state.store.lock().unwrap();
    store.tray = settings.clone();
    save_store(&store)?;
    if let Some(tray) = app.tray_by_id("tactile-tray") {
        let _ = tray.set_visible(settings.show_tray_icon);
    }
    Ok(settings)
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
fn quit_app(app: tauri::AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn select_audio_preset(
    preset_id: String,
    category: String,
    easyeffects_name: String,
    state: State<SharedState>,
) -> Result<String, String> {
    let mut store = state.store.lock().unwrap();
    if category == "input" {
        store.active_input_preset = Some(preset_id);
    } else {
        store.active_output_preset = Some(preset_id);
    }
    let _ = save_store(&store);
    apply_easyeffects_preset(&easyeffects_name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_store = load_store();
    let start_minimized = initial_store.tray.start_minimized;
    let show_tray = initial_store.tray.show_tray_icon;

    tauri::Builder::default()
        .manage(SharedState {
            store: Mutex::new(initial_store),
        })
        .setup(move |app| {
            // Pre-create hidden custom tray flyout window (always on top, skips taskbar)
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
                        if let Some(popup) = app.get_webview_window("tray-popup") {
                            if popup.is_visible().unwrap_or(false) {
                                let _ = popup.hide();
                                return;
                            }
                            let scale = popup.scale_factor().unwrap_or(1.0);
                            let pop_w = (296.0 * scale) as i32;
                            let pop_h = (384.0 * scale) as i32;
                            let margin = (12.0 * scale) as i32;
                            let taskbar_pad = (52.0 * scale) as i32;

                            // Anchor cleanly above the bottom-right tray / cursor and clamp inside monitor bounds
                            let mut x = position.x as i32 - pop_w / 2;
                            let mut y = position.y as i32 - pop_h - margin;

                            if let Ok(Some(mon)) = popup.current_monitor() {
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
                    let _ = window.hide();
                }
                return;
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                let st = window.app_handle().state::<SharedState>();
                let close_to_tray = st.store.lock().unwrap().tray.close_to_tray;
                if close_to_tray {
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
        ])
        .run(tauri::generate_context!())
        .expect("error while running Tactile");
}
