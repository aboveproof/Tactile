import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type {
  ActionResult,
  AppSettings,
  AudioMixerState,
  CorsairHeadsetTelemetry,
  DeviceConfig,
  DeviceSummary,
  HeadsetActionResult,
  HeadsetConfig,
  MacroRecord,
  MacroStep,
  ProfileRecord,
  SystemBackends,
  SystemTelemetry,
  TraySettings,
  UpdateInfo,
} from "./types";

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

let mockConfig: DeviceConfig = {
  device_id: "demo-g502-hero",
  name: "G502 HERO",
  dpi_stages: [800],
  active_stage: 0,
  polling_rate: 1000,
  onboard_mode: true,
  onboard_slot: 1,
  rgb_enabled: true,
  rgb_mode: "fixed",
  rgb_color: "#00b8fc",
  rgb_brightness: 80,
  buttons: [
    { id: 0, cid: 0x0050, label: "Left Click", action: "left_click" },
    { id: 1, cid: 0x0051, label: "Right Click", action: "right_click" },
    { id: 2, cid: 0x0052, label: "Middle Click", action: "middle_click" },
    { id: 3, cid: 0x0053, label: "Back (G4)", action: "back" },
    { id: 4, cid: 0x0056, label: "Forward (G5)", action: "forward" },
    { id: 5, cid: 0x00d0, label: "DPI Shift (Sniper)", action: "disabled" },
    { id: 6, cid: 0x005b, label: "DPI Down (G7)", action: "disabled" },
    { id: 7, cid: 0x005d, label: "DPI Up (G8)", action: "disabled" },
    { id: 8, cid: 0x005e, label: "Profile Cycle (G9)", action: "profile_cycle" },
    { id: 9, cid: 0x005a, label: "Scroll Left", action: "scroll_left" },
    { id: 10, cid: 0x005c, label: "Scroll Right", action: "scroll_right" },
  ],
};

let mockProfiles: ProfileRecord[] = [
  {
    id: "desktop-default",
    name: "Desktop: 800 DPI Locked",
    app_match: null,
    locked_dpi: 800,
    disable_dpi_buttons: true,
    polling_rate: 1000,
    rgb_color: "#00b8fc",
  },
  {
    id: "fps-competitive",
    name: "FPS Competitive",
    app_match: "cs2.exe",
    locked_dpi: 800,
    disable_dpi_buttons: true,
    polling_rate: 1000,
    rgb_color: "#ff3b5c",
  },
];
let mockActiveProfile = "desktop-default";

export async function listDevices(): Promise<DeviceSummary[]> {
  if (isTauri) return invoke<DeviceSummary[]>("list_devices");
  return [
    {
      id: mockConfig.device_id,
      name: mockConfig.name,
      vendor: "Logitech",
      product_id: 0xc08b,
      vendor_id: 0x046d,
      kind: "mouse",
      backend: "demo",
      connected: false,
      wireless: false,
      recognized: true,
      battery_percent: null,
      onboard_mode: mockConfig.onboard_mode,
      active_dpi: mockConfig.dpi_stages[mockConfig.active_stage] ?? 800,
      polling_rate: mockConfig.polling_rate,
      rgb_enabled: mockConfig.rgb_enabled,
      rgb_color: mockConfig.rgb_color,
    },
  ];
}

export async function saveDeviceOverride(
  deviceId: string,
  customName: string | null,
  customKind: string | null,
  customImage: string | null,
  hidden: boolean
): Promise<string> {
  if (isTauri) {
    return invoke<string>("save_device_override", {
      deviceId,
      customName,
      customKind,
      customImage,
      hidden,
    });
  }
  return "Saved customization (preview)";
}

export async function getSystemTelemetry(): Promise<SystemTelemetry> {
  if (isTauri) return invoke<SystemTelemetry>("get_system_telemetry");
  return {
    cpu_brand: "Preview CPU",
    cpu_usage: 14.2,
    core_usages: [12, 18, 9, 21, 15, 11, 16, 12],
    ram_used_gb: 8.4,
    ram_total_gb: 32.0,
    ram_percent: 26.3,
    uptime_seconds: 14200,
    os_label: "Web Preview",
    sensors: [
      { label: "CPU Package", celsius: 46.5 },
      { label: "NVMe SSD", celsius: 38.0 },
    ],
  };
}

export async function playMacro(steps: MacroStep[]): Promise<string> {
  if (isTauri) return invoke<string>("play_macro", { steps });
  return `Simulated ${steps.length} macro steps (preview)`;
}

export async function getAudioMixer(): Promise<AudioMixerState> {
  if (isTauri) return invoke<AudioMixerState>("get_audio_mixer_cmd");
  return {
    volume_percent: 75,
    muted: false,
    endpoints: [{ id: "preview-0", name: "Default Output Device", is_default: true }],
    backend: "preview",
  };
}

export async function setSystemVolume(percent: number): Promise<string> {
  if (isTauri) return invoke<string>("set_system_volume_cmd", { percent });
  return `Set volume ${percent}% (preview)`;
}

export async function toggleSystemMute(): Promise<string> {
  if (isTauri) return invoke<string>("toggle_system_mute_cmd");
  return "Toggled mute (preview)";
}

export async function setDefaultAudioEndpoint(endpointId: string): Promise<string> {
  if (isTauri) return invoke<string>("set_default_audio_endpoint_cmd", { endpointId });
  return `Switched output to ${endpointId} (preview)`;
}

export async function encodeShareCode(kind: "profile" | "macro", id: string): Promise<string> {
  if (isTauri) return invoke<string>("encode_share_code", { kind, id });
  return `TACTILE1:PREVIEW_${kind}_${id}`;
}

export async function importShareCode(code: string): Promise<string> {
  if (isTauri) return invoke<string>("import_share_code", { code });
  return "Imported share code (preview)";
}

export async function listOsCameras(): Promise<string[]> {
  if (isTauri) return invoke<string[]>("list_os_cameras");
  return [];
}

export async function getDeviceConfig(deviceId: string, name: string): Promise<DeviceConfig> {
  if (isTauri) return invoke<DeviceConfig>("get_device_config", { deviceId, name });
  return { ...mockConfig };
}

export async function applyDpiConfig(
  deviceId: string,
  dpiStages: number[],
  activeStage: number
): Promise<ActionResult> {
  if (isTauri) {
    return invoke<ActionResult>("apply_dpi_config", {
      deviceId,
      dpiStages,
      activeStage,
    });
  }
  mockConfig = { ...mockConfig, dpi_stages: dpiStages, active_stage: activeStage };
  return {
    ok: true,
    message: `Applied ${dpiStages[activeStage]} DPI (preview)`,
    hardware_applied: false,
    config: mockConfig,
  };
}

export async function setPollingRate(deviceId: string, pollingRate: number): Promise<ActionResult> {
  if (isTauri) return invoke<ActionResult>("set_polling_rate", { deviceId, pollingRate });
  mockConfig = { ...mockConfig, polling_rate: pollingRate };
  return { ok: true, message: `Set ${pollingRate} Hz`, hardware_applied: false, config: mockConfig };
}

export async function setButtonMapping(
  deviceId: string,
  buttonId: number,
  action: string
): Promise<ActionResult> {
  if (isTauri) {
    return invoke<ActionResult>("set_button_mapping", { deviceId, buttonId, action });
  }
  mockConfig = {
    ...mockConfig,
    buttons: mockConfig.buttons.map((b) => (b.id === buttonId ? { ...b, action } : b)),
  };
  return { ok: true, message: `Button mapped to ${action}`, hardware_applied: false, config: mockConfig };
}

export async function setOnboardMode(
  deviceId: string,
  enabled: boolean,
  slot: number
): Promise<ActionResult> {
  if (isTauri) return invoke<ActionResult>("set_onboard_mode", { deviceId, enabled, slot });
  mockConfig = { ...mockConfig, onboard_mode: enabled, onboard_slot: slot };
  return {
    ok: true,
    message: enabled ? `Onboard Memory Slot ${slot} enabled` : "Software Mode enabled",
    hardware_applied: false,
    config: mockConfig,
  };
}

export async function setRgbConfig(
  deviceId: string,
  enabled: boolean,
  mode: string,
  color: string,
  brightness: number
): Promise<ActionResult> {
  if (isTauri) {
    return invoke<ActionResult>("set_rgb_config", { deviceId, enabled, mode, color, brightness });
  }
  mockConfig = {
    ...mockConfig,
    rgb_enabled: enabled,
    rgb_mode: mode,
    rgb_color: color,
    rgb_brightness: brightness,
  };
  return { ok: true, message: `RGB updated (${color})`, hardware_applied: false, config: mockConfig };
}

export async function getProfiles(): Promise<[string, ProfileRecord[]]> {
  if (isTauri) return invoke<[string, ProfileRecord[]]>("get_profiles");
  return [mockActiveProfile, mockProfiles];
}

export async function selectProfile(profileId: string): Promise<string> {
  if (isTauri) return invoke<string>("select_profile", { profileId });
  mockActiveProfile = profileId;
  return profileId;
}

export async function saveProfile(profile: ProfileRecord): Promise<ProfileRecord[]> {
  if (isTauri) return invoke<ProfileRecord[]>("save_profile", { profile });
  const idx = mockProfiles.findIndex((p) => p.id === profile.id);
  if (idx >= 0) mockProfiles[idx] = profile;
  else mockProfiles = [...mockProfiles, profile];
  return mockProfiles;
}

export async function getSystemBackends(): Promise<SystemBackends> {
  if (isTauri) return invoke<SystemBackends>("get_system_backends");
  return {
    os: "web-preview",
    hidpp_ready: true,
    ratbag: { available: false, devices: [] },
    openrgb: {
      connected: false,
      endpoint: "127.0.0.1:6742",
      controller_count: 0,
      controllers: [],
      message: "Run in Tauri desktop app to probe OpenRGB",
    },
    audio: {
      os: "web-preview",
      pipewire_available: false,
      easyeffects_available: false,
      active_input_preset: "blue-voice-broadcast",
      active_output_preset: "flat-bypass",
      default_sink: null,
      default_source: null,
      presets: [],
    },
  };
}

let mockTraySettings: TraySettings = {
  close_to_tray: true,
  start_minimized: false,
  show_tray_icon: true,
};

export async function getTraySettings(): Promise<TraySettings> {
  if (isTauri) return invoke<TraySettings>("get_tray_settings");
  return { ...mockTraySettings };
}

export async function setTraySettings(settings: TraySettings): Promise<TraySettings> {
  if (isTauri) return invoke<TraySettings>("set_tray_settings", { settings });
  mockTraySettings = { ...settings };
  return { ...mockTraySettings };
}

export async function windowMinimize(): Promise<void> {
  if (isTauri) await getCurrentWindow().minimize();
}

export async function windowToggleMaximize(): Promise<void> {
  if (isTauri) await getCurrentWindow().toggleMaximize();
}

export async function windowClose(): Promise<void> {
  if (isTauri) await getCurrentWindow().close();
}

let mockAppSettings: AppSettings = {
  auto_switch_profiles: true,
  launch_at_login: false,
  prefer_onboard_memory: true,
  dpi_step: 50,
  default_polling_rate: 1000,
  low_battery_threshold: 15,
  openrgb_host: "127.0.0.1",
  openrgb_port: 6742,
  auto_check_updates: true,
  auto_install_updates: true,
};

export async function getAppSettings(): Promise<AppSettings> {
  if (isTauri) return invoke<AppSettings>("get_app_settings");
  return { ...mockAppSettings };
}

export async function setAppSettings(settings: AppSettings): Promise<AppSettings> {
  if (isTauri) return invoke<AppSettings>("set_app_settings", { settings });
  mockAppSettings = { ...settings };
  return { ...mockAppSettings };
}

export async function deleteProfile(profileId: string): Promise<[string, ProfileRecord[]]> {
  if (isTauri) return invoke<[string, ProfileRecord[]]>("delete_profile", { profileId });
  mockProfiles = mockProfiles.filter((p) => p.id !== profileId);
  if (mockActiveProfile === profileId && mockProfiles[0]) {
    mockActiveProfile = mockProfiles[0].id;
  }
  return [mockActiveProfile, mockProfiles];
}

export async function exportStoreJson(): Promise<string> {
  if (isTauri) return invoke<string>("export_store_json");
  return JSON.stringify({ profiles: mockProfiles, settings: mockAppSettings }, null, 2);
}

export async function importStoreJson(rawJson: string): Promise<string> {
  if (isTauri) return invoke<string>("import_store_json", { rawJson });
  return "Imported configuration (preview)";
}

export async function getAppVersion(): Promise<string> {
  if (isTauri) {
    try {
      return await getVersion();
    } catch {
      return "0.3.1";
    }
  }
  return "0.3.1";
}

export async function getConfigDirPath(): Promise<string> {
  if (isTauri) return invoke<string>("get_config_dir_path");
  return "%APPDATA%\\tactile";
}

export async function openConfigFolder(): Promise<void> {
  if (isTauri) await invoke("open_config_folder");
}

export async function openMainTab(tab: string): Promise<void> {
  if (isTauri) await invoke("open_main_tab", { tab });
}

export async function quitApp(): Promise<void> {
  if (isTauri) await invoke("quit_app");
}

export async function getHeadsetConfig(deviceId: string): Promise<HeadsetConfig> {
  if (isTauri) return invoke<HeadsetConfig>("get_headset_config", { deviceId });
  return { ...mockHeadset };
}

export async function setHeadsetConfig(
  deviceId: string,
  config: HeadsetConfig
): Promise<HeadsetActionResult> {
  if (isTauri) return invoke<HeadsetActionResult>("set_headset_config", { deviceId, config });
  mockHeadset = { ...config };
  return {
    ok: true,
    message: "Headset profile saved",
    hardware_applied: false,
    config: { ...mockHeadset },
  };
}

export async function getCorsairTelemetry(deviceId: string): Promise<CorsairHeadsetTelemetry> {
  if (isTauri) return invoke<CorsairHeadsetTelemetry>("get_corsair_telemetry", { deviceId });
  return {
    connected: false,
    battery_percent: null,
    charging: false,
    mic_up: false,
    raw_status: "Preview mode",
  };
}

export async function setOpenRgbColor(
  targetIndex: number | null,
  color: string
): Promise<string> {
  if (isTauri) {
    return invoke<string>("set_openrgb_color_cmd", { targetIndex, color });
  }
  return `Set OpenRGB color ${color} (preview)`;
}

let mockMacros: MacroRecord[] = [];
let mockGistId: string | null = null;

export async function getMacros(): Promise<MacroRecord[]> {
  if (isTauri) return invoke<MacroRecord[]>("get_macros");
  return [...mockMacros];
}

export async function saveMacro(macroRecord: MacroRecord): Promise<MacroRecord[]> {
  if (isTauri) return invoke<MacroRecord[]>("save_macro", { macroRecord });
  const idx = mockMacros.findIndex((m) => m.id === macroRecord.id);
  if (idx >= 0) mockMacros[idx] = macroRecord;
  else mockMacros = [...mockMacros, macroRecord];
  return [...mockMacros];
}

export async function deleteMacro(macroId: string): Promise<MacroRecord[]> {
  if (isTauri) return invoke<MacroRecord[]>("delete_macro", { macroId });
  mockMacros = mockMacros.filter((m) => m.id !== macroId);
  return [...mockMacros];
}

export async function getCloudGistId(): Promise<string | null> {
  if (isTauri) return invoke<string | null>("get_cloud_gist_id");
  return mockGistId;
}

export async function pushCloudGist(token: string, gistId: string | null): Promise<string> {
  if (isTauri) return invoke<string>("push_cloud_gist", { token, gistId });
  mockGistId = gistId || "preview-gist-id";
  return mockGistId;
}

export async function pullCloudGist(token: string, gistId: string): Promise<string> {
  if (isTauri) return invoke<string>("pull_cloud_gist", { token, gistId });
  return "Pulled configuration from GitHub Gist (preview)";
}

let mockHeadset: HeadsetConfig = {
  eq_preset: "flat",
  eq_bands: [0, 0, 0, 0, 0],
  sidetone: 0,
  mic_gain: 70,
  mic_mute: false,
  noise_gate: true,
  surround: false,
  lighting_mode: "fixed",
  lighting_color: "#E61919",
  auto_off_minutes: 30,
  voice_prompts: true,
};

export async function checkUpdates(): Promise<UpdateInfo> {
  if (isTauri) return invoke<UpdateInfo>("check_updates");
  return {
    current_version: "0.3.1",
    latest_version: "0.3.1",
    update_available: false,
    release_url: "https://github.com/aboveproof/Tactile/releases/latest",
    download_url: null,
    asset_name: null,
    release_notes: "",
    error: null,
  };
}

export async function openReleaseUrl(url: string): Promise<void> {
  if (isTauri) {
    await invoke("open_release_url", { url });
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

export async function installUpdate(url: string, assetName: string): Promise<string> {
  if (isTauri) {
    return invoke<string>("install_update", { url, assetName });
  }
  window.open(url, "_blank", "noopener,noreferrer");
  return `Opened ${assetName} in browser`;
}

export async function selectAudioPreset(
  presetId: string,
  category: string,
  easyeffectsName: string
): Promise<string> {
  if (isTauri) {
    return invoke<string>("select_audio_preset", { presetId, category, easyeffectsName });
  }
  return `Saved preset ${easyeffectsName}`;
}
