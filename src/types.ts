export interface DeviceSummary {
  id: string;
  name: string;
  vendor: string;
  product_id: number;
  vendor_id: number;
  kind: "mouse" | "keyboard" | "headset" | string;
  backend: "hid++" | "corsair-hid" | "openrazer-hid" | "rivalcfg-hid" | "ratbagd" | "usb-hid" | "uvc" | "gamepad-api" | string;
  connected: boolean;
  wireless: boolean;
  recognized: boolean;
  custom_image?: string | null;
  battery_percent: number | null;
  onboard_mode: boolean;
  active_dpi: number;
  polling_rate: number;
  rgb_enabled: boolean;
  rgb_color: string;
}

export interface ButtonMapping {
  id: number;
  cid: number;
  label: string;
  action: string;
}

export interface DeviceConfig {
  device_id: string;
  name: string;
  dpi_stages: number[];
  active_stage: number;
  polling_rate: number;
  onboard_mode: boolean;
  onboard_slot: number;
  rgb_enabled: boolean;
  rgb_mode: "fixed" | "breathing" | "cycle" | "off" | string;
  rgb_color: string;
  rgb_brightness: number;
  lod_mm?: number;
  debounce_ms?: number;
  motion_sync?: boolean;
  angle_snapping?: boolean;
  ripple_control?: boolean;
  buttons: ButtonMapping[];
}

export interface SupportedDeviceEntry {
  vid: string;
  pid: string;
  brand: string;
  name: string;
  kind: string;
  protocol: string;
  max_hz: number;
  wireless: boolean;
  capabilities: string[];
}

export interface OpenLinkHubChannel {
  name: string;
  rpm: number | null;
  temp_celsius: number | null;
}

export interface OpenLinkHubDevice {
  id: string;
  product: string;
  device_type: string;
  channels: OpenLinkHubChannel[];
}

export interface OpenLinkHubStatus {
  connected: boolean;
  endpoint: string;
  device_count: number;
  devices: OpenLinkHubDevice[];
  message: string;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  hardware_applied: boolean;
  config: DeviceConfig | null;
}

export interface ProfileRecord {
  id: string;
  name: string;
  app_match: string | null;
  locked_dpi: number | null;
  disable_dpi_buttons: boolean;
  polling_rate: number;
  rgb_color: string;
}

export interface AudioPreset {
  id: string;
  name: string;
  category: "input" | "output" | string;
  description: string;
  easyeffects_name: string;
}

export interface AudioStatus {
  os: string;
  pipewire_available: boolean;
  easyeffects_available: boolean;
  active_input_preset: string | null;
  active_output_preset: string | null;
  default_sink: string | null;
  default_source: string | null;
  presets: AudioPreset[];
}

export interface TraySettings {
  close_to_tray: boolean;
  start_minimized: boolean;
  show_tray_icon: boolean;
}

export interface AppSettings {
  auto_switch_profiles: boolean;
  launch_at_login: boolean;
  prefer_onboard_memory: boolean;
  dpi_step: number;
  default_polling_rate: number;
  low_battery_threshold: number;
  openrgb_host: string;
  openrgb_port: number;
  auto_check_updates: boolean;
  auto_install_updates: boolean;
}

export interface HeadsetConfig {
  eq_preset: string;
  eq_bands: number[];
  sidetone: number;
  mic_gain: number;
  mic_mute: boolean;
  noise_gate: boolean;
  surround: boolean;
  lighting_mode: string;
  lighting_color: string;
  auto_off_minutes: number;
  voice_prompts: boolean;
}

export interface HeadsetActionResult {
  ok: boolean;
  message: string;
  hardware_applied: boolean;
  config: HeadsetConfig;
}

export interface CorsairHeadsetTelemetry {
  connected: boolean;
  battery_percent: number | null;
  charging: boolean;
  mic_up: boolean;
  raw_status: string;
}

export interface MacroStep {
  kind: "key_down" | "key_up" | "delay" | string;
  key: string;
  delay_ms: number;
}

export interface MacroRecord {
  id: string;
  name: string;
  mode: "once" | "repeat" | "toggle" | string;
  steps: MacroStep[];
}

export interface OpenRgbController {
  index: number;
  name: string;
  device_type: string;
  led_count: number;
}

export interface UpdateInfo {
  current_version: string;
  latest_version: string;
  update_available: boolean;
  release_url: string;
  download_url: string | null;
  asset_name: string | null;
  release_notes: string;
  error: string | null;
}

export interface UpdateProgress {
  stage: "connecting" | "downloading" | "installing" | string;
  downloaded: number;
  total: number;
  percent: number;
}

export interface TempSensor {
  label: string;
  celsius: number;
}

export interface ProcessMetric {
  pid: number;
  name: string;
  cpu_percent: number;
  memory_mb: number;
}

export interface GpuTelemetry {
  name: string;
  utilization_percent: number | null;
  vram_used_mb: number | null;
  vram_total_mb: number | null;
  temp_celsius: number | null;
  fan_percent: number | null;
  power_watts: number | null;
  backend: string;
}

export interface SystemTelemetry {
  cpu_brand: string;
  cpu_usage: number;
  core_usages: number[];
  ram_used_gb: number;
  ram_total_gb: number;
  ram_percent: number;
  uptime_seconds: number;
  os_label: string;
  sensors: TempSensor[];
  top_processes: ProcessMetric[];
  gpu: GpuTelemetry | null;
}

export interface GlobalHotkeyBinding {
  id: number;
  shortcut: string;
  action: string;
  description: string;
  active: boolean;
}

export interface OsMouseSettings {
  enhance_pointer_precision: boolean;
  pointer_speed: number;
  supported: boolean;
  backend: string;
}

export interface AudioEndpoint {
  id: string;
  name: string;
  is_default: boolean;
}

export interface AppAudioSession {
  id: string;
  pid: number;
  name: string;
  volume_percent: number;
  muted: boolean;
}

export interface AudioMixerState {
  volume_percent: number | null;
  muted: boolean;
  endpoints: AudioEndpoint[];
  app_sessions: AppAudioSession[];
  backend: string;
}

export interface SystemBackends {
  os: string;
  hidpp_ready: boolean;
  ratbag: { available: boolean; devices: string[] };
  openrgb: {
    connected: boolean;
    endpoint: string;
    controller_count: number;
    controllers: OpenRgbController[];
    message: string;
  };
  audio: AudioStatus;
}
