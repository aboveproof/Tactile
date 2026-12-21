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
  GlobalHotkeyBinding,
  HeadsetActionResult,
  HeadsetConfig,
  MacroRecord,
  MacroStep,
  OpenLinkHubStatus,
  OsMouseSettings,
  ProfileRecord,
  SupportedDeviceEntry,
  SystemBackends,
  SystemTelemetry,
  TraySettings,
  UpdateInfo,
} from "./types";

function assertDesktopRuntime(): void {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) {
    throw new Error("Tactile desktop runtime is required for live hardware access.");
  }
}

async function callBackend<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  assertDesktopRuntime();
  return invoke<T>(cmd, args);
}

export async function listDevices(): Promise<DeviceSummary[]> {
  return callBackend<DeviceSummary[]>("list_devices");
}

export async function saveDeviceOverride(
  deviceId: string,
  customName: string | null,
  customKind: string | null,
  customImage: string | null,
  hidden: boolean
): Promise<string> {
  return callBackend<string>("save_device_override", {
    deviceId,
    customName,
    customKind,
    customImage,
    hidden,
  });
}

export async function getSystemTelemetry(): Promise<SystemTelemetry> {
  return callBackend<SystemTelemetry>("get_system_telemetry");
}

export async function getOsMouseSettings(): Promise<OsMouseSettings> {
  return callBackend<OsMouseSettings>("get_os_mouse_settings_cmd");
}

export async function setOsMouseSettings(
  enhancePointerPrecision: boolean,
  pointerSpeed: number
): Promise<OsMouseSettings> {
  return callBackend<OsMouseSettings>("set_os_mouse_settings_cmd", {
    enhancePointerPrecision,
    pointerSpeed,
  });
}

export async function listRunningApps(): Promise<string[]> {
  return callBackend<string[]>("list_running_apps_cmd");
}

export async function resetDeviceConfig(deviceId: string, name: string): Promise<ActionResult> {
  return callBackend<ActionResult>("reset_device_config", { deviceId, name });
}

export async function playMacro(steps: MacroStep[]): Promise<string> {
  return callBackend<string>("play_macro", { steps });
}

export async function getAudioMixer(): Promise<AudioMixerState> {
  return callBackend<AudioMixerState>("get_audio_mixer_cmd");
}

export async function setSystemVolume(percent: number): Promise<string> {
  return callBackend<string>("set_system_volume_cmd", { percent });
}

export async function toggleSystemMute(): Promise<string> {
  return callBackend<string>("toggle_system_mute_cmd");
}

export async function setDefaultAudioEndpoint(endpointId: string): Promise<string> {
  return callBackend<string>("set_default_audio_endpoint_cmd", { endpointId });
}

export async function setAppAudioVolume(sessionId: string, percent: number): Promise<string> {
  return callBackend<string>("set_app_audio_volume_cmd", { sessionId, percent });
}

export async function setAppAudioMute(sessionId: string, muted: boolean): Promise<string> {
  return callBackend<string>("set_app_audio_mute_cmd", { sessionId, muted });
}

export async function sampleScreenAmbient(): Promise<string> {
  return callBackend<string>("sample_screen_ambient_cmd");
}

export async function listGlobalHotkeys(): Promise<GlobalHotkeyBinding[]> {
  return callBackend<GlobalHotkeyBinding[]>("list_global_hotkeys_cmd");
}

export async function getSupportedCatalog(): Promise<SupportedDeviceEntry[]> {
  return callBackend<SupportedDeviceEntry[]>("get_supported_catalog_cmd");
}

export async function getOpenLinkHubStatus(): Promise<OpenLinkHubStatus> {
  return callBackend<OpenLinkHubStatus>("get_openlinkhub_status_cmd");
}

export async function setSensorTuning(
  deviceId: string,
  lodMm: number,
  debounceMs: number,
  motionSync: boolean,
  angleSnapping: boolean,
  rippleControl: boolean
): Promise<ActionResult> {
  return callBackend<ActionResult>("set_sensor_tuning", {
    deviceId,
    lodMm,
    debounceMs,
    motionSync,
    angleSnapping,
    rippleControl,
  });
}

export async function encodeShareCode(kind: "profile" | "macro", id: string): Promise<string> {
  return callBackend<string>("encode_share_code", { kind, id });
}

export async function importShareCode(code: string): Promise<string> {
  return callBackend<string>("import_share_code", { code });
}

export async function listOsCameras(): Promise<string[]> {
  return callBackend<string[]>("list_os_cameras");
}

export async function getDeviceConfig(deviceId: string, name: string): Promise<DeviceConfig> {
  return callBackend<DeviceConfig>("get_device_config", { deviceId, name });
}

export async function applyDpiConfig(
  deviceId: string,
  dpiStages: number[],
  activeStage: number
): Promise<ActionResult> {
  return callBackend<ActionResult>("apply_dpi_config", {
    deviceId,
    dpiStages,
    activeStage,
  });
}

export async function setPollingRate(deviceId: string, pollingRate: number): Promise<ActionResult> {
  return callBackend<ActionResult>("set_polling_rate", { deviceId, pollingRate });
}

export async function setButtonMapping(
  deviceId: string,
  buttonId: number,
  action: string
): Promise<ActionResult> {
  return callBackend<ActionResult>("set_button_mapping", { deviceId, buttonId, action });
}

export async function setOnboardMode(
  deviceId: string,
  enabled: boolean,
  slot: number
): Promise<ActionResult> {
  return callBackend<ActionResult>("set_onboard_mode", { deviceId, enabled, slot });
}

export async function setRgbConfig(
  deviceId: string,
  enabled: boolean,
  mode: string,
  color: string,
  brightness: number
): Promise<ActionResult> {
  return callBackend<ActionResult>("set_rgb_config", { deviceId, enabled, mode, color, brightness });
}

export async function getProfiles(): Promise<[string, ProfileRecord[]]> {
  return callBackend<[string, ProfileRecord[]]>("get_profiles");
}

export async function selectProfile(profileId: string): Promise<string> {
  return callBackend<string>("select_profile", { profileId });
}

export async function saveProfile(profile: ProfileRecord): Promise<ProfileRecord[]> {
  return callBackend<ProfileRecord[]>("save_profile", { profile });
}

export async function getSystemBackends(): Promise<SystemBackends> {
  return callBackend<SystemBackends>("get_system_backends");
}

export async function getTraySettings(): Promise<TraySettings> {
  return callBackend<TraySettings>("get_tray_settings");
}

export async function setTraySettings(settings: TraySettings): Promise<TraySettings> {
  return callBackend<TraySettings>("set_tray_settings", { settings });
}

export async function windowMinimize(): Promise<void> {
  assertDesktopRuntime();
  await getCurrentWindow().minimize();
}

export async function windowToggleMaximize(): Promise<void> {
  assertDesktopRuntime();
  await getCurrentWindow().toggleMaximize();
}

export async function windowIsMaximized(): Promise<boolean> {
  assertDesktopRuntime();
  return getCurrentWindow().isMaximized();
}

export async function windowStartDragging(): Promise<void> {
  assertDesktopRuntime();
  await getCurrentWindow().startDragging();
}

export async function windowSetAlwaysOnTop(alwaysOnTop: boolean): Promise<void> {
  assertDesktopRuntime();
  await getCurrentWindow().setAlwaysOnTop(alwaysOnTop);
}

export async function windowClose(): Promise<void> {
  assertDesktopRuntime();
  await getCurrentWindow().close();
}

export async function getAppSettings(): Promise<AppSettings> {
  return callBackend<AppSettings>("get_app_settings");
}

export async function setAppSettings(settings: AppSettings): Promise<AppSettings> {
  return callBackend<AppSettings>("set_app_settings", { settings });
}

export async function deleteProfile(profileId: string): Promise<[string, ProfileRecord[]]> {
  return callBackend<[string, ProfileRecord[]]>("delete_profile", { profileId });
}

export async function exportStoreJson(): Promise<string> {
  return callBackend<string>("export_store_json");
}

export async function importStoreJson(rawJson: string): Promise<string> {
  return callBackend<string>("import_store_json", { rawJson });
}

export async function getAppVersion(): Promise<string> {
  assertDesktopRuntime();
  return getVersion();
}

export async function getConfigDirPath(): Promise<string> {
  return callBackend<string>("get_config_dir_path");
}

export async function openConfigFolder(): Promise<void> {
  await callBackend<void>("open_config_folder");
}

export async function openMainTab(tab: string): Promise<void> {
  await callBackend<void>("open_main_tab", { tab });
}

export async function quitApp(): Promise<void> {
  await callBackend<void>("quit_app");
}

export async function getHeadsetConfig(deviceId: string): Promise<HeadsetConfig> {
  return callBackend<HeadsetConfig>("get_headset_config", { deviceId });
}

export async function setHeadsetConfig(
  deviceId: string,
  config: HeadsetConfig
): Promise<HeadsetActionResult> {
  return callBackend<HeadsetActionResult>("set_headset_config", { deviceId, config });
}

export async function getCorsairTelemetry(deviceId: string): Promise<CorsairHeadsetTelemetry> {
  return callBackend<CorsairHeadsetTelemetry>("get_corsair_telemetry", { deviceId });
}

export async function setOpenRgbColor(
  targetIndex: number | null,
  color: string
): Promise<string> {
  return callBackend<string>("set_openrgb_color_cmd", { targetIndex, color });
}

export async function getMacros(): Promise<MacroRecord[]> {
  return callBackend<MacroRecord[]>("get_macros");
}

export async function saveMacro(macroRecord: MacroRecord): Promise<MacroRecord[]> {
  return callBackend<MacroRecord[]>("save_macro", { macroRecord });
}

export async function deleteMacro(macroId: string): Promise<MacroRecord[]> {
  return callBackend<MacroRecord[]>("delete_macro", { macroId });
}

export async function getCloudGistId(): Promise<string | null> {
  return callBackend<string | null>("get_cloud_gist_id");
}

export async function pushCloudGist(token: string, gistId: string | null): Promise<string> {
  return callBackend<string>("push_cloud_gist", { token, gistId });
}

export async function pullCloudGist(token: string, gistId: string): Promise<string> {
  return callBackend<string>("pull_cloud_gist", { token, gistId });
}

export async function checkUpdates(): Promise<UpdateInfo> {
  return callBackend<UpdateInfo>("check_updates");
}

export async function openReleaseUrl(url: string): Promise<void> {
  await callBackend<void>("open_release_url", { url });
}

export async function installUpdate(url: string, assetName: string): Promise<string> {
  return callBackend<string>("install_update", { url, assetName });
}

export async function selectAudioPreset(
  presetId: string,
  category: string,
  easyeffectsName: string
): Promise<string> {
  return callBackend<string>("select_audio_preset", { presetId, category, easyeffectsName });
}
