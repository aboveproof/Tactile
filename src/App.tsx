import React, { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  applyDpiConfig,
  checkUpdates,
  deleteMacro,
  deleteProfile,
  encodeShareCode,
  exportStoreJson,
  getAppSettings,
  getAppVersion,
  getAudioMixer,
  getCloudGistId,
  getConfigDirPath,
  getDeviceConfig,
  getMacros,
  getOsMouseSettings,
  getProfiles,
  getSystemBackends,
  getSystemTelemetry,
  getTraySettings,
  importShareCode,
  importStoreJson,
  installUpdate,
  listDevices,
  listGlobalHotkeys,
  listOsCameras,
  listRunningApps,
  openConfigFolder,
  openReleaseUrl,
  pullCloudGist,
  pushCloudGist,
  resetDeviceConfig,
  sampleScreenAmbient,
  saveMacro,
  saveProfile,
  selectAudioPreset,
  selectProfile,
  setAppAudioMute,
  setAppAudioVolume,
  setAppSettings,
  setButtonMapping,
  setDefaultAudioEndpoint,
  setOnboardMode,
  setOpenRgbColor,
  setOsMouseSettings,
  setPollingRate,
  setRgbConfig,
  setSensorTuning,
  setSystemVolume,
  setTraySettings,
  toggleSystemMute,
  windowClose,
  windowIsMaximized,
  windowMinimize,
  windowSetAlwaysOnTop,
  windowStartDragging,
  windowToggleMaximize,
} from "./api";
import { CameraView } from "./components/CameraView";
import { CommandPalette, type PaletteCommand } from "./components/CommandPalette";
import { ControllerView } from "./components/ControllerView";
import { CustomSelect } from "./components/CustomSelect";
import { DeviceCustomizeModal } from "./components/DeviceCustomizeModal";
import { HardwareStage } from "./components/HardwareStage";
import { HeadsetView } from "./components/HeadsetView";
import { KeyboardView } from "./components/KeyboardView";
import { MacrosView } from "./components/MacrosView";
import { MonitorView } from "./components/MonitorView";
import { NumberStepper } from "./components/NumberStepper";
import { SupportedView } from "./components/SupportedView";
import { ToolsView } from "./components/ToolsView";
import {
  IconArrowLeft,
  IconBan,
  IconCheck,
  IconClone,
  IconCrosshair,
  IconKeyboard,
  IconLed,
  IconLock,
  IconOnboardChip,
  IconPin,
  IconPlus,
  IconRefresh,
  IconReset,
  IconScan,
  IconShare,
  IconTactileMark,
  IconTrash,
  IconUndo,
  IconWaveform,
  IconWinClose,
  IconWinMaximize,
  IconWinMinimize,
  IconWinRestore,
} from "./components/Icons";
import type {
  AppSettings,
  AudioMixerState,
  DeviceConfig,
  DeviceSummary,
  GlobalHotkeyBinding,
  MacroRecord,
  OsMouseSettings,
  ProfileRecord,
  SystemBackends,
  TraySettings,
  UpdateInfo,
  UpdateProgress,
} from "./types";

type NavTab = "devices" | "profiles" | "macros" | "tools" | "monitor" | "audio" | "rgb" | "supported" | "system";
type DeviceSubTab = "assignments" | "sensitivity" | "lighting";

const ACTION_OPTIONS: { value: string; label: string }[] = [
  { value: "disabled", label: "DISABLED" },
  { value: "left_click", label: "LEFT CLICK" },
  { value: "right_click", label: "RIGHT CLICK" },
  { value: "middle_click", label: "MIDDLE CLICK" },
  { value: "back", label: "MOUSE 4 / BACK" },
  { value: "forward", label: "MOUSE 5 / FWD" },
  { value: "dpi_up", label: "DPI UP" },
  { value: "dpi_down", label: "DPI DOWN" },
  { value: "dpi_shift", label: "DPI SHIFT" },
  { value: "profile_cycle", label: "CYCLE PROFILE" },
  { value: "scroll_left", label: "SCROLL LEFT" },
  { value: "scroll_right", label: "SCROLL RIGHT" },
];

const POLLING_RATES = [125, 250, 500, 1000];
const PRO_POLLING_RATES = [125, 250, 500, 1000, 2000, 4000, 8000];
const HARDWARE_SWATCHES = ["#FFFFFF", "#E61919", "#F59E0B", "#10B981", "#3B82F6", "#0B0B0C"];

export default function App() {
  const [nav, setNav] = useState<NavTab>("devices");
  const [devices, setDevices] = useState<DeviceSummary[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<DeviceSummary | null>(null);
  const [deviceSubTab, setDeviceSubTab] = useState<DeviceSubTab>("assignments");
  const [config, setConfig] = useState<DeviceConfig | null>(null);
  const [selectedButtonId, setSelectedButtonId] = useState<number>(7);
  const [profiles, setProfiles] = useState<ProfileRecord[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string>("desktop-default");
  const [macros, setMacros] = useState<MacroRecord[]>([]);
  const [gistToken, setGistToken] = useState<string>("");
  const [gistId, setGistId] = useState<string>("");
  const [syncingGist, setSyncingGist] = useState(false);
  const [openRgbColor, setOpenRgbColorState] = useState<string>("#E61919");
  const [backends, setBackends] = useState<SystemBackends | null>(null);
  const [audioMixer, setAudioMixer] = useState<AudioMixerState | null>(null);
  const [profileShareInput, setProfileShareInput] = useState<string>("");
  const [configDirPath, setConfigDirPath] = useState<string>("");
  const [liveVersion, setLiveVersion] = useState<string>("");
  const [traySettings, setTrayState] = useState<TraySettings>({
    close_to_tray: true,
    start_minimized: false,
    show_tray_icon: true,
  });
  const [appSettings, setAppState] = useState<AppSettings>({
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
  });
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<UpdateProgress | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<DeviceSummary | null>(null);
  const [deviceFilter, setDeviceFilter] = useState<string>("all");
  const [statusLine, setStatusLine] = useState<string>("READY");
  const [newProfileName, setNewProfileName] = useState("");
  const [newProfileApp, setNewProfileApp] = useState("");
  const [newProfileDpi, setNewProfileDpi] = useState<number>(800);
  const [newProfileRate, setNewProfileRate] = useState<number>(1000);
  const [newProfileDisableDpiKeys, setNewProfileDisableDpiKeys] = useState<boolean>(true);
  const [isMaximized, setIsMaximized] = useState(false);
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const [osMouse, setOsMouse] = useState<OsMouseSettings | null>(null);
  const [runningApps, setRunningApps] = useState<string[]>([]);
  const [scanningApps, setScanningApps] = useState(false);
  const [undoStack, setUndoStack] = useState<DeviceConfig[]>([]);
  const [rgbEffectMode, setRgbEffectMode] = useState<"static" | "screen-sync" | "cpu-reactive" | "rainbow">("static");
  const [globalHotkeys, setGlobalHotkeys] = useState<GlobalHotkeyBinding[]>([]);
  const [sniperDpi, setSniperDpi] = useState<number>(400);
  const [sniperActive, setSniperActive] = useState<boolean>(false);
  const [curvePreset, setCurvePreset] = useState<"linear" | "micro" | "flick">("linear");
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const openReqRef = useRef(0);
  const rgbTimersRef = useRef<Map<string, number>>(new Map());
  const toastIdRef = useRef(1);
  const undoHandlerRef = useRef<() => Promise<void>>(async () => {});

  const notify = (msg: string) => {
    setStatusLine(msg.toUpperCase());
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-2), { id, text: msg }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  };

  const pushUndoSnapshot = (snapshot: DeviceConfig | null) => {
    if (!snapshot) return;
    setUndoStack((prev) => [...prev.slice(-14), JSON.parse(JSON.stringify(snapshot)) as DeviceConfig]);
  };

  const handleToggleMaximize = async () => {
    try {
      await windowToggleMaximize();
      setIsMaximized(await windowIsMaximized());
    } catch {
      // Ignore outside desktop runtime
    }
  };

  const handleToggleAlwaysOnTop = async () => {
    const next = !alwaysOnTop;
    try {
      await windowSetAlwaysOnTop(next);
      setAlwaysOnTop(next);
      notify(next ? "Window pinned Always on Top" : "Window unpinned");
    } catch (err) {
      notify(String(err));
    }
  };

  const handleTitlebarMouseDown = (e: React.MouseEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, select, textarea, a, [role="listbox"], [data-no-drag="true"]')) {
      return;
    }
    void windowStartDragging();
  };

  const handleTitlebarDoubleClick = (e: React.MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, select, textarea, a, [role="listbox"], [data-no-drag="true"]')) {
      return;
    }
    void handleToggleMaximize();
  };

  const handleUndoConfig = async () => {
    if (undoStack.length === 0 || !selectedDevice || selectedDevice.kind !== "mouse") return;
    const prev = undoStack[undoStack.length - 1];
    if (prev.device_id !== selectedDevice.id) return;
    setUndoStack((s) => s.slice(0, -1));
    try {
      const res = await applyDpiConfig(prev.device_id, prev.dpi_stages, prev.active_stage);
      await setPollingRate(prev.device_id, prev.polling_rate);
      await setRgbConfig(prev.device_id, prev.rgb_enabled, prev.rgb_mode, prev.rgb_color, prev.rgb_brightness);
      setConfig({
        ...(res.config ?? prev),
        polling_rate: prev.polling_rate,
        rgb_color: prev.rgb_color,
        rgb_enabled: prev.rgb_enabled,
      });
      await refreshAll();
      notify("Reverted previous hardware change");
    } catch (err) {
      notify(`Undo failed: ${String(err)}`);
    }
  };
  undoHandlerRef.current = handleUndoConfig;

  const handleFactoryResetDevice = async () => {
    if (!selectedDevice || selectedDevice.kind !== "mouse") return;
    pushUndoSnapshot(config);
    try {
      const res = await resetDeviceConfig(selectedDevice.id, selectedDevice.name);
      if (res.config) setConfig(res.config);
      await refreshAll();
      notify(res.message);
    } catch (err) {
      notify(`Factory reset failed: ${String(err)}`);
    }
  };

  const handleScanRunningApps = async () => {
    setScanningApps(true);
    try {
      const apps = await listRunningApps();
      setRunningApps(apps);
      notify(`Found ${apps.length} running apps`);
    } catch (err) {
      notify(String(err));
    } finally {
      setScanningApps(false);
    }
  };

  const handleUpdateOsMouse = async (accel: boolean, speed: number) => {
    try {
      const updated = await setOsMouseSettings(accel, speed);
      setOsMouse(updated);
      notify(
        accel
          ? `OS pointer acceleration enabled (speed ${updated.pointer_speed}/20)`
          : `OS pointer acceleration disabled · raw 1:1 (speed ${updated.pointer_speed}/20)`
      );
    } catch (err) {
      notify(String(err));
    }
  };

  useEffect(() => {
    if (rgbEffectMode === "static" || !backends?.openrgb.connected) return;
    let alive = true;
    const rainbowPalette = ["#E61919", "#F59E0B", "#10B981", "#06B6D4", "#3B82F6", "#A855F7"];
    let step = 0;

    const tick = async () => {
      if (!alive) return;
      try {
        let hex = "#3B82F6";
        if (rgbEffectMode === "screen-sync") {
          hex = await sampleScreenAmbient();
        } else if (rgbEffectMode === "cpu-reactive") {
          const t = await getSystemTelemetry();
          if (t.cpu_usage >= 75) hex = "#E61919";
          else if (t.cpu_usage >= 50) hex = "#F59E0B";
          else if (t.cpu_usage >= 25) hex = "#10B981";
          else hex = "#3B82F6";
        } else {
          hex = rainbowPalette[step % rainbowPalette.length];
          step++;
        }
        setOpenRgbColorState(hex);
        await setOpenRgbColor(null, hex);
      } catch {
        // Ignore transient OpenRGB or capture errors
      }
    };

    void tick();
    const delay =
      rgbEffectMode === "screen-sync"
        ? 550
        : rgbEffectMode === "cpu-reactive"
        ? 2500
        : 1200;
    const timer = window.setInterval(() => void tick(), delay);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [rgbEffectMode, backends?.openrgb.connected]);

  const refreshAll = async () => {
    const [devs, [actId, profs], sys, tray, settings, macs, gid, osCams, mixer, cfgDir, ver, mouseOs, hks] = await Promise.all([
      listDevices(),
      getProfiles(),
      getSystemBackends(),
      getTraySettings(),
      getAppSettings(),
      getMacros(),
      getCloudGistId(),
      listOsCameras().catch(() => [] as string[]),
      getAudioMixer().catch(() => null),
      getConfigDirPath().catch(() => ""),
      getAppVersion().catch(() => ""),
      getOsMouseSettings().catch(() => null),
      listGlobalHotkeys().catch(() => [] as GlobalHotkeyBinding[]),
    ]);
    if (mouseOs) setOsMouse(mouseOs);
    setGlobalHotkeys(hks);
    windowIsMaximized().then(setIsMaximized).catch(() => {});
    const mergedDevices: DeviceSummary[] = [...devs];

    // Discover connected UVC webcams / capture devices with real OS friendly names (1.2s timeout guard)
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.enumerateDevices) {
      try {
        const mediaList = await Promise.race([
          navigator.mediaDevices.enumerateDevices(),
          new Promise<MediaDeviceInfo[]>((resolve) => window.setTimeout(() => resolve([]), 1200)),
        ]);
        const cams = mediaList.filter((d) => d.kind === "videoinput");
        cams.forEach((cam, idx) => {
          const label = cam.label?.trim() || osCams[idx] || `USB Camera ${idx + 1}`;
          const lower = label.toLowerCase();
          const recognizedCam =
            lower.includes("brio") ||
            lower.includes("c920") ||
            lower.includes("streamcam") ||
            lower.includes("facecam");
          if (!mergedDevices.some((d) => d.kind === "camera" && d.name.toLowerCase() === label.toLowerCase())) {
            mergedDevices.push({
              id: `camera-${cam.deviceId || idx}`,
              name: label,
              vendor: "UVC",
              product_id: 0,
              vendor_id: 0,
              kind: "camera",
              backend: "uvc",
              connected: true,
              wireless: false,
              recognized: recognizedCam,
              battery_percent: null,
              onboard_mode: false,
              active_dpi: 0,
              polling_rate: 0,
              rgb_enabled: false,
              rgb_color: "#FFFFFF",
            });
          }
        });
      } catch {
        // Ignore if WebView denies media enumeration
      }
    }

    // Discover connected Gamepads / Controllers (Xbox, DualSense, Switch Pro, 8BitDo, generic)
    if (typeof navigator !== "undefined" && typeof navigator.getGamepads === "function") {
      try {
        const pads = navigator.getGamepads();
        for (const pad of pads) {
          if (!pad || !pad.connected) continue;
          if (!mergedDevices.some((d) => d.kind === "gamepad" && d.name === pad.id)) {
            mergedDevices.push({
              id: `gamepad-${pad.index}`,
              name: pad.id || `Controller ${pad.index + 1}`,
              vendor: "HID Gamepad",
              product_id: 0,
              vendor_id: 0,
              kind: "gamepad",
              backend: "gamepad-api",
              connected: true,
              wireless: pad.id.toLowerCase().includes("wireless") || pad.id.toLowerCase().includes("bluetooth"),
              recognized: false,
              battery_percent: null,
              onboard_mode: false,
              active_dpi: 0,
              polling_rate: 0,
              rgb_enabled: false,
              rgb_color: "#FFFFFF",
            });
          }
        }
      } catch {
        // Ignore gamepad enumeration error
      }
    }

    setDevices(mergedDevices);
    setActiveProfileId(actId);
    setProfiles(profs);
    setBackends(sys);
    setAudioMixer(mixer);
    setConfigDirPath(cfgDir);
    setLiveVersion(ver);
    setTrayState(tray);
    setAppState(settings);
    setMacros(macs);
    if (gid) setGistId(gid);
  };

  const updateTraySetting = async (patch: Partial<TraySettings>) => {
    const next = { ...traySettings, ...patch };
    setTrayState(next);
    try {
      const saved = await setTraySettings(next);
      setTrayState(saved);
      notify("Tray settings updated");
    } catch (err) {
      notify(`Tray settings failed: ${String(err)}`);
    }
  };

  const updateAppSetting = async (patch: Partial<AppSettings>) => {
    const next = { ...appSettings, ...patch };
    setAppState(next);
    try {
      const saved = await setAppSettings(next);
      setAppState(saved);
      notify("Settings saved");
      if (patch.openrgb_host !== undefined || patch.openrgb_port !== undefined) {
        await refreshAll();
      }
    } catch (err) {
      notify(`Settings save failed: ${String(err)}`);
    }
  };

  const handleExportConfig = async () => {
    const raw = await exportStoreJson();
    const blob = new Blob([raw], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "tactile-config.json";
    a.click();
    URL.revokeObjectURL(url);
    notify("Exported tactile-config.json");
  };

  const handleCheckUpdates = async (silent = false, autoInstall = false) => {
    setCheckingUpdate(true);
    try {
      const info = await checkUpdates();
      setUpdateInfo(info);
      if (info.update_available && autoInstall && info.download_url && info.asset_name) {
        notify(`Updating to v${info.latest_version}...`);
        void handleInstallUpdate(info);
        return;
      }
      if (!silent) {
        if (info.error) notify(info.error);
        else if (info.update_available) notify(`Update v${info.latest_version} available`);
        else notify(`Up to date (v${info.current_version})`);
      }
    } catch (err) {
      if (!silent) notify(`Update check failed: ${String(err)}`);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleInstallUpdate = async (overrideInfo?: UpdateInfo) => {
    const info = overrideInfo ?? updateInfo;
    if (!info?.download_url || !info.asset_name) {
      if (info?.release_url) {
        void openReleaseUrl(info.release_url);
      }
      return;
    }
    setInstallingUpdate(true);
    setUpdateProgress({ stage: "connecting", downloaded: 0, total: 0, percent: 0 });
    try {
      const msg = await installUpdate(info.download_url, info.asset_name);
      notify(msg);
    } catch (err) {
      notify(`Auto-update failed: ${String(err)}`);
      setUpdateProgress(null);
    } finally {
      setInstallingUpdate(false);
    }
  };

  const handleCopyDiagnostics = async () => {
    const devLines = devices
      .map(
        (d) =>
          `- ${d.name} (${d.vendor_id.toString(16).padStart(4, "0")}:${d.product_id
            .toString(16)
            .padStart(4, "0")}, ${d.kind}, ${d.backend})`
      )
      .join("\n");
    const block = [
      "### Tactile Diagnostics",
      `- Version: v${updateInfo?.current_version || liveVersion || "unknown"}`,
      `- OS: ${backends?.os ?? "unknown"}`,
      `- libratbag: ${backends?.ratbag.available ? "online" : "unavailable"}`,
      `- PipeWire: ${backends?.audio.pipewire_available ? "online" : "unavailable"}`,
      `- OpenRGB: ${backends?.openrgb.connected ? backends.openrgb.endpoint : "offline"}`,
      "- Devices:",
      devLines || "  - none",
    ].join("\n");
    try {
      await navigator.clipboard.writeText(block);
      notify("Copied diagnostics to clipboard");
    } catch {
      notify("Clipboard unavailable");
    }
  };

  const handleImportConfig = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const msg = await importStoreJson(text);
      await refreshAll();
      notify(msg);
    } catch (err) {
      notify(`Import failed: ${String(err)}`);
    } finally {
      e.target.value = "";
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const qTab = params.get("tab") as NavTab | null;
    if (
      qTab &&
      ["devices", "profiles", "macros", "tools", "monitor", "audio", "rgb", "system"].includes(qTab)
    ) {
      setNav(qTab);
    }
    const autoOpenFirst = params.get("open") === "first";
    void refreshAll().then(async () => {
      if (autoOpenFirst) {
        const devs = await listDevices();
        if (devs[0]) await openDevice(devs[0]);
      }
      const settings = await getAppSettings();
      if (settings.auto_check_updates) {
        void handleCheckUpdates(true, settings.auto_install_updates);
      }
    });
    const onContextMenu = (e: MouseEvent) => {
      const target = e.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      e.preventDefault();
    };
    const onGlobalKey = (e: KeyboardEvent) => {
      const inField = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      const key = e.key.toLowerCase();

      // Block browser reload / inspect / print / find / view-source shortcuts
      if (
        e.key === "F5" ||
        e.key === "F12" ||
        ((e.ctrlKey || e.metaKey) && ["r", "p", "f", "u", "s"].includes(key)) ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ["i", "j", "c", "r"].includes(key))
      ) {
        e.preventDefault();
        return;
      }

      // Block copy / select-all outside text inputs
      if (!inField && (e.ctrlKey || e.metaKey) && ["a", "c"].includes(key)) {
        e.preventDefault();
        return;
      }

      if (inField) return;
      if (e.ctrlKey || e.metaKey) {
        const map: Record<string, NavTab> = {
          "1": "devices",
          "2": "profiles",
          "3": "macros",
          "4": "tools",
          "5": "monitor",
          "6": "audio",
          "7": "rgb",
          "8": "supported",
          "9": "system",
        };
        if (map[e.key]) {
          e.preventDefault();
          setNav(map[e.key]);
          if (map[e.key] !== "devices") setSelectedDevice(null);
        } else if (key === "k") {
          e.preventDefault();
          setPaletteOpen((open) => !open);
        } else if (key === "z") {
          e.preventDefault();
          void undoHandlerRef.current();
        }
      } else if (e.key === "?" && !e.defaultPrevented) {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
      } else if (e.key === "Escape" && !e.defaultPrevented) {
        if (shortcutsOpen) setShortcutsOpen(false);
        else if (paletteOpen) setPaletteOpen(false);
        else if (editingDevice) setEditingDevice(null);
        else setSelectedDevice(null);
      }
    };
    window.addEventListener("contextmenu", onContextMenu);
    window.addEventListener("keydown", onGlobalKey);
    const onRejection = (e: PromiseRejectionEvent) => {
      e.preventDefault();
      notify(`Error: ${e.reason instanceof Error ? e.reason.message : String(e.reason)}`);
    };
    window.addEventListener("unhandledrejection", onRejection);
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    let unlistenProfile: (() => void) | undefined;
    let unlistenUpdate: (() => void) | undefined;
    let unlistenHotplug: (() => void) | undefined;
    if ("__TAURI_INTERNALS__" in window) {
      listen<string>("navigate-tab", (e) => {
        const tab = e.payload as NavTab;
        if (
          ["devices", "profiles", "macros", "tools", "monitor", "audio", "rgb", "system"].includes(
            tab
          )
        ) {
          setNav(tab);
          if (tab !== "devices") setSelectedDevice(null);
        }
        void refreshAll();
      }).then((fn) => {
        if (cancelled) fn();
        else unlisten = fn;
      });
      listen<string>("profile-auto-switched", (e) => {
        setActiveProfileId(e.payload);
        notify(`Auto-switched profile: ${e.payload}`);
        void refreshAll();
      }).then((fn) => {
        if (cancelled) fn();
        else unlistenProfile = fn;
      });
      listen<UpdateProgress>("update-download-progress", (e) => {
        setUpdateProgress(e.payload);
      }).then((fn) => {
        if (cancelled) fn();
        else unlistenUpdate = fn;
      });
      let unlistenHotkey: (() => void) | undefined;
      listen<string>("global-hotkey-triggered", (e) => {
        notify(e.payload);
        void refreshAll();
      }).then((fn) => {
        if (cancelled) fn();
        else unlistenHotkey = fn;
      });
      listen("usb-devices-changed", () => {
        void refreshAll();
        notify("USB hardware updated");
      }).then((fn) => {
        if (cancelled) fn();
        else unlistenHotplug = fn;
      });
      void unlistenHotkey;
    }
    return () => {
      cancelled = true;
      window.removeEventListener("contextmenu", onContextMenu);
      window.removeEventListener("keydown", onGlobalKey);
      window.removeEventListener("unhandledrejection", onRejection);
      if (unlisten) unlisten();
      if (unlistenProfile) unlistenProfile();
      if (unlistenUpdate) unlistenUpdate();
      if (unlistenHotplug) unlistenHotplug();
      rgbTimersRef.current.forEach((t) => window.clearTimeout(t));
      rgbTimersRef.current.clear();
    };
  }, []);

  const openDevice = async (dev: DeviceSummary) => {
    const reqId = ++openReqRef.current;
    setConfig(null);
    setSelectedDevice(dev);
    try {
      const cfg = await getDeviceConfig(dev.id, dev.name);
      if (openReqRef.current !== reqId) return;
      setConfig(cfg);
      setSelectedButtonId(7);
      notify(`${dev.name} loaded`);
    } catch (err) {
      notify(`Failed loading ${dev.name}: ${String(err)}`);
    }
  };

  const handleLock800Dpi = async () => {
    if (!config) return;
    const res = await applyDpiConfig(config.device_id, [800], 0);
    if (res.config) setConfig(res.config);
    notify(res.message);
    await refreshAll();
  };

  const handleDisableDpiButtons = async () => {
    if (!config) return;
    let latest = config;
    for (const btn of config.buttons) {
      if (btn.id === 5 || btn.id === 6 || btn.id === 7) {
        const res = await setButtonMapping(config.device_id, btn.id, "disabled");
        if (res.config) latest = res.config;
      }
    }
    setConfig(latest);
    notify("DPI UP / DOWN / SHIFT DISABLED");
    await refreshAll();
  };

  const handleDpiPreview = (stageIndex: number, value: number) => {
    if (!config) return;
    const stages = [...config.dpi_stages];
    stages[stageIndex] = value;
    setConfig({ ...config, dpi_stages: stages, active_stage: stageIndex });
  };

  const handleDpiCommit = async (stageIndex: number, value: number) => {
    if (!config) return;
    pushUndoSnapshot(config);
    const stages = [...config.dpi_stages];
    stages[stageIndex] = value;
    const res = await applyDpiConfig(config.device_id, stages, stageIndex);
    if (res.config) setConfig(res.config);
    setDevices((prev) =>
      prev.map((d) => (d.id === config.device_id ? { ...d, active_dpi: value } : d))
    );
    notify(res.message);
  };

  const handleAddStage = async () => {
    if (!config || config.dpi_stages.length >= 5) return;
    const next = Math.min(25600, (config.dpi_stages[config.dpi_stages.length - 1] || 800) + 400);
    const stages = [...config.dpi_stages, next];
    const res = await applyDpiConfig(config.device_id, stages, stages.length - 1);
    if (res.config) setConfig(res.config);
  };

  const handleRemoveStage = async (idx: number) => {
    if (!config || config.dpi_stages.length <= 1) return;
    const stages = config.dpi_stages.filter((_, i) => i !== idx);
    const active = Math.min(config.active_stage, stages.length - 1);
    const res = await applyDpiConfig(config.device_id, stages, active);
    if (res.config) setConfig(res.config);
  };

  const handlePollingRate = async (rate: number) => {
    if (!config) return;
    pushUndoSnapshot(config);
    const res = await setPollingRate(config.device_id, rate);
    if (res.config) setConfig(res.config);
    notify(res.message);
    await refreshAll();
  };

  const handleSensorTuning = async (patch: {
    lod_mm?: number;
    debounce_ms?: number;
    motion_sync?: boolean;
    angle_snapping?: boolean;
    ripple_control?: boolean;
  }) => {
    if (!config) return;
    const lod = patch.lod_mm ?? config.lod_mm ?? 1;
    const db = patch.debounce_ms ?? config.debounce_ms ?? 4;
    const ms = patch.motion_sync ?? config.motion_sync ?? false;
    const asnap = patch.angle_snapping ?? config.angle_snapping ?? false;
    const rip = patch.ripple_control ?? config.ripple_control ?? false;
    setConfig({
      ...config,
      lod_mm: lod,
      debounce_ms: db,
      motion_sync: ms,
      angle_snapping: asnap,
      ripple_control: rip,
    });
    const res = await setSensorTuning(config.device_id, lod, db, ms, asnap, rip);
    if (res.config) setConfig(res.config);
    notify(res.message);
  };

  const handleButtonAction = async (buttonId: number, action: string) => {
    if (!config) return;
    const res = await setButtonMapping(config.device_id, buttonId, action);
    if (res.config) setConfig(res.config);
    notify(res.message);
  };

  const handleOnboardToggle = async (devId: string, enabled: boolean, slot: number) => {
    const res = await setOnboardMode(devId, enabled, slot);
    if (res.config && config?.device_id === devId) setConfig(res.config);
    notify(res.message);
    await refreshAll();
  };

  const handleRgbUpdate = async (
    devId: string,
    enabled: boolean,
    mode: string,
    color: string,
    brightness: number
  ) => {
    setConfig((prev) =>
      prev?.device_id === devId
        ? { ...prev, rgb_enabled: enabled, rgb_mode: mode, rgb_color: color, rgb_brightness: brightness }
        : prev
    );
    setDevices((prev) =>
      prev.map((d) => (d.id === devId ? { ...d, rgb_enabled: enabled, rgb_color: color } : d))
    );
    const existingTimer = rgbTimersRef.current.get(devId);
    if (existingTimer) window.clearTimeout(existingTimer);
    const timer = window.setTimeout(async () => {
      rgbTimersRef.current.delete(devId);
      try {
        const res = await setRgbConfig(devId, enabled, mode, color, brightness);
        if (res.config) {
          const updatedCfg = res.config;
          setConfig((prev) => (prev?.device_id === devId ? updatedCfg : prev));
        }
        notify(res.message);
      } catch (err) {
        notify(`RGB update failed: ${String(err)}`);
      }
    }, 100);
    rgbTimersRef.current.set(devId, timer);
  };

  const handleCreateProfile = async () => {
    const trimmed = newProfileName.trim();
    if (!trimmed) return;
    const id = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now().toString().slice(-3);
    const updated = await saveProfile({
      id,
      name: trimmed,
      app_match: newProfileApp.trim() || null,
      locked_dpi: Math.max(100, Math.min(25600, newProfileDpi || 800)),
      disable_dpi_buttons: newProfileDisableDpiKeys,
      polling_rate: newProfileRate,
      rgb_color: "#FFFFFF",
    });
    setProfiles(updated);
    setNewProfileName("");
    setNewProfileApp("");
    notify(`PROFILE CREATED: ${trimmed}`);
  };

  const selectedButton = config?.buttons.find((b) => b.id === selectedButtonId) ?? null;

  const lowBatteryDevices = devices.filter(
    (d) => d.battery_percent !== null && d.battery_percent <= appSettings.low_battery_threshold
  );

  const filteredDevices = devices.filter((d) => {
    if (deviceFilter === "all") return true;
    if (deviceFilter === "audio") return d.kind === "headset" || d.kind === "microphone";
    return d.kind === deviceFilter;
  });

  const paletteCommands: PaletteCommand[] = [
    ...devices.map((dev) => ({
      id: `dev-${dev.id}`,
      group: "Device",
      label: dev.name,
      hint: dev.kind.toUpperCase(),
      run: () => {
        setNav("devices");
        void openDevice(dev);
      },
    })),
    ...profiles.map((p) => ({
      id: `prof-${p.id}`,
      group: "Profile",
      label: p.name,
      hint: p.locked_dpi ? `${p.locked_dpi} DPI` : `${p.polling_rate} Hz`,
      run: () => {
        void selectProfile(p.id)
          .then(() => {
            setActiveProfileId(p.id);
            notify(`Active profile: ${p.name}`);
            return refreshAll();
          })
          .catch((err) => notify(`Profile switch failed: ${String(err)}`));
      },
    })),
    {
      id: "act-rescan",
      group: "Action",
      label: "Rescan USB Hardware",
      hint: "USB",
      run: () => {
        void refreshAll();
        notify("Hardware rescanned");
      },
    },
    {
      id: "act-updates",
      group: "Action",
      label: "Check for Updates",
      hint: liveVersion ? `v${updateInfo?.current_version ?? liveVersion}` : "Checking...",
      run: () => void handleCheckUpdates(false),
    },
    ...(
      [
        ["devices", "Devices", "Ctrl+1"],
        ["profiles", "Profiles", "Ctrl+2"],
        ["macros", "Macros", "Ctrl+3"],
        ["tools", "Tools", "Ctrl+4"],
        ["monitor", "Monitor", "Ctrl+5"],
        ["audio", "Audio", "Ctrl+6"],
        ["rgb", "OpenRGB", "Ctrl+7"],
        ["system", "Settings", "Ctrl+8"],
      ] as [NavTab, string, string][]
    ).map(([tab, label, hint]) => ({
      id: `nav-${tab}`,
      group: "Tab",
      label,
      hint,
      run: () => {
        setNav(tab);
        if (tab !== "devices") setSelectedDevice(null);
      },
    })),
  ];

  return (
    <div className="flex flex-col h-screen bg-[#0B0B0C] text-[#ECECEF] border border-[#1E1E23]">
      <CommandPalette
        open={paletteOpen}
        commands={paletteCommands}
        onClose={() => setPaletteOpen(false)}
      />
      <DeviceCustomizeModal
        device={editingDevice}
        osName={backends?.os ?? "unknown"}
        onClose={() => setEditingDevice(null)}
        onSaved={refreshAll}
        notify={notify}
      />
      {/* Integrated Frameless Titlebar + Navigation */}
      <header
        data-tauri-drag-region
        onMouseDown={handleTitlebarMouseDown}
        onDoubleClick={handleTitlebarDoubleClick}
        className="h-12 shrink-0 border-b border-[#222226] bg-[#0E0E10] pl-4 flex items-center justify-between select-none"
      >
        <div className="flex items-center h-full">
          <button
            type="button"
            onClick={() => {
              setNav("devices");
              setSelectedDevice(null);
            }}
            className="flex items-center gap-2.5 pr-5 h-full border-r border-[#222226] active:opacity-80"
          >
            <IconTactileMark className="w-5 h-5 text-[#F2F2F5]" />
            <span className="text-[13px] font-semibold tracking-[0.06em] uppercase text-[#F2F2F5]">
              Tactile
            </span>
          </button>

          <nav className="flex items-center h-full">
            {(
              [
                ["devices", "Devices"],
                ["profiles", "Profiles"],
                ["macros", "Macros"],
                ["tools", "Tools"],
                ["monitor", "Monitor"],
                ["audio", "Audio"],
                ["rgb", "OpenRGB"],
                ["supported", "Supported"],
                ["system", "Settings"],
              ] as [NavTab, string][]
            ).map(([key, label]) => {
              const active = nav === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setNav(key);
                    if (key !== "devices") setSelectedDevice(null);
                  }}
                  className={`relative h-full px-3 text-[13px] font-medium border-r border-[#222226] transition-colors ${
                    active
                      ? "bg-[#161619] text-[#F2F2F5]"
                      : "text-[#9A9AA6] hover:text-[#F2F2F5] hover:bg-[#131316]"
                  }`}
                >
                  {label}
                  {active && (
                    <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#E61919]" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Window Drag Region */}
        <div data-tauri-drag-region className="flex-1 min-w-[32px] h-full" />

        <div className="flex items-center h-full">
          <div data-no-drag="true" className="flex items-center gap-2 pr-3">
            <CustomSelect
              ariaLabel="Active Profile"
              value={activeProfileId}
              options={profiles.map((p) => ({
                value: p.id,
                label: p.name,
                meta: p.locked_dpi ? `${p.locked_dpi} DPI` : undefined,
              }))}
              onChange={async (val) => {
                try {
                  await selectProfile(val);
                  setActiveProfileId(val);
                  await refreshAll();
                  if (selectedDevice && selectedDevice.kind === "mouse") {
                    const fresh = await getDeviceConfig(selectedDevice.id, selectedDevice.name);
                    setConfig(fresh);
                  }
                  notify("ACTIVE PROFILE UPDATED");
                } catch (err) {
                  notify(`Profile switch failed: ${String(err)}`);
                }
              }}
            />

            <button
              type="button"
              onClick={refreshAll}
              title="Rescan USB hardware"
              className="h-9 w-9 rounded-lg flex items-center justify-center border border-[#26262C] bg-[#111113] text-[#8C8C96] hover:text-[#F2F2F5] hover:border-[#3E3E48] active:scale-95 transition-transform"
            >
              <IconRefresh className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Custom Frameless Window Controls */}
          <div data-no-drag="true" className="flex items-center h-full border-l border-[#222226]">
            <button
              type="button"
              onClick={() => void handleToggleAlwaysOnTop()}
              title={alwaysOnTop ? "Unpin from top" : "Pin window Always on Top"}
              className={`h-full w-10 flex items-center justify-center transition-colors ${
                alwaysOnTop
                  ? "text-[#E61919] bg-[#1A0D0E]"
                  : "text-[#86868F] hover:text-[#ECECEF] hover:bg-[#18181D]"
              }`}
            >
              <IconPin className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void windowMinimize()}
              title="Minimize"
              className="h-full w-11 flex items-center justify-center text-[#86868F] hover:text-[#ECECEF] hover:bg-[#18181D] transition-colors"
            >
              <IconWinMinimize />
            </button>
            <button
              type="button"
              onClick={() => void handleToggleMaximize()}
              title={isMaximized ? "Restore" : "Maximize"}
              className="h-full w-11 flex items-center justify-center text-[#86868F] hover:text-[#ECECEF] hover:bg-[#18181D] transition-colors"
            >
              {isMaximized ? <IconWinRestore /> : <IconWinMaximize />}
            </button>
            <button
              type="button"
              onClick={() => void windowClose()}
              title={traySettings.close_to_tray ? "Hide to System Tray" : "Close"}
              className="h-full w-11 flex items-center justify-center text-[#86868F] hover:text-[#ECECEF] hover:bg-[#E61919] transition-colors"
            >
              <IconWinClose />
            </button>
          </div>
        </div>
      </header>

      {/* Main Viewport */}
      <main className="flex-1 overflow-y-auto flex flex-col">
        {/* DEVICES INDEX */}
        {nav === "devices" && !selectedDevice && (
          <div className="max-w-6xl w-full mx-auto p-8 flex flex-col min-h-full animate-view-in">
            <div className="shrink-0 flex items-end justify-between border-b border-[#222226] pb-4 mb-6">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#8C8C96] mb-1">
                  Hardware Inventory
                </p>
                <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#F2F2F5]">
                  Devices
                </h1>
              </div>
              <dl className="flex items-center gap-6 font-mono text-xs text-[#9A9AA6] tabular">
                <div>
                  <dt className="inline text-[#787884] mr-2">OS</dt>
                  <dd className="inline text-[#F2F2F5] uppercase">{backends?.os ?? "..."}</dd>
                </div>
                <div className="border-l border-[#222226] pl-6">
                  <dt className="inline text-[#787884] mr-2">BUS</dt>
                  <dd className="inline text-[#F2F2F5]">HID++ 2.0</dd>
                </div>
                <div className="border-l border-[#222226] pl-6">
                  <dt className="inline text-[#787884] mr-2">UNITS</dt>
                  <dd className="inline text-[#F2F2F5]">{String(devices.length).padStart(2, "0")}</dd>
                </div>
              </dl>
            </div>

            {devices.length >= 3 && (
              <div className="flex flex-wrap items-center gap-2 mb-6">
                {[
                  ["all", "All"],
                  ["mouse", "Mice"],
                  ["keyboard", "Keyboards"],
                  ["audio", "Audio"],
                  ["camera", "Cameras"],
                  ["gamepad", "Gamepads"],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDeviceFilter(key)}
                    className={`h-8 px-3.5 rounded-lg font-mono text-[11px] border transition-colors ${
                      deviceFilter === key
                        ? "bg-[#F2F2F5] border-[#F2F2F5] text-[#0B0B0C] font-semibold"
                        : "bg-[#111113] border-[#222226] text-[#9A9AA6] hover:text-[#F2F2F5]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {filteredDevices.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-16">
                <div className="bg-[#111113] border border-[#222226] rounded-xl p-8 max-w-md space-y-3">
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
                    No Connected Peripherals
                  </p>
                  <p className="text-xs text-[#9A9AA6] leading-relaxed">
                    Plug in a USB mouse, keyboard, headset, webcam, or controller and refresh to detect live hardware.
                  </p>
                  <button
                    type="button"
                    onClick={() => void refreshAll()}
                    className="mt-2 h-8 px-4 rounded-lg bg-[#F2F2F5] text-[#0B0B0C] font-mono text-[11px] font-semibold hover:bg-white transition-colors"
                  >
                    Scan USB Bus
                  </button>
                </div>
              </div>
            ) : (
            <div
              className={
                filteredDevices.length === 1
                  ? "flex-1 flex items-center justify-center"
                  : filteredDevices.length === 2
                  ? "flex-1 flex items-center justify-center"
                  : ""
              }
            >
              <div
                className={
                  filteredDevices.length === 1
                    ? "w-full max-w-[380px]"
                    : filteredDevices.length === 2
                    ? "grid grid-cols-1 sm:grid-cols-2 gap-6 w-full max-w-[780px]"
                    : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 w-full"
                }
              >
                {filteredDevices.map((dev) => (
                  <div
                    key={dev.id}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        void openDevice(dev);
                      }
                    }}
                    onClick={() => void openDevice(dev)}
                    className="group bg-[#111113] border border-[#222226] hover:border-[#3E3E48] hover:bg-[#141418] rounded-xl transition-all duration-150 hover:-translate-y-0.5 p-6 flex flex-col justify-between cursor-pointer focus:outline-none focus:border-[#F2F2F5]"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-[#222226] pb-3">
                      <div className="min-w-0">
                        <h2 className="text-base font-semibold tracking-[-0.01em] uppercase truncate">
                          {dev.name}
                        </h2>
                        <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#8C8C96] mt-1 tabular">
                          {dev.vendor_id.toString(16).toUpperCase().padStart(4, "0")}:
                          {dev.product_id.toString(16).toUpperCase().padStart(4, "0")} ·{" "}
                          {dev.connected ? "USB Live" : "Offline"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setEditingDevice(dev)}
                          title={
                            dev.recognized
                              ? "Rename or hide device"
                              : "Unrecognized device: rename or submit to GitHub"
                          }
                          className={`h-6 px-2 rounded font-mono text-[10px] border transition-colors ${
                            dev.recognized
                              ? "border-[#26262C] bg-[#0B0B0C] text-[#8C8C96] hover:text-[#F2F2F5] hover:border-[#3E3E48]"
                              : "border-[#E61919]/60 bg-[#1A0D0E] text-[#F2F2F5] hover:bg-[#E61919]"
                          }`}
                        >
                          {dev.recognized ? "Edit" : "Add / Edit"}
                        </button>
                      </div>
                    </div>

                    <div className="py-6">
                      <HardwareStage
                        compact
                        deviceName={dev.name}
                        productId={dev.product_id}
                        vendorId={dev.vendor_id}
                        kind={dev.kind}
                        customImage={dev.custom_image}
                      />
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-[#222226]">
                      <div className="font-mono text-xs text-[#9A9AA6] tabular">
                        {dev.kind === "headset" || dev.kind === "microphone" ? (
                          <span>
                            <span className="text-[#F2F2F5] font-semibold">
                              {dev.battery_percent != null ? `${dev.battery_percent}%` : dev.kind === "microphone" ? "MIC" : "AUDIO"}
                            </span>{" "}
                            · {dev.wireless ? "WIRELESS" : "USB"}
                          </span>
                        ) : dev.kind === "camera" ? (
                          <span>
                            <span className="text-[#F2F2F5] font-semibold">CAMERA</span> · UVC LIVE
                          </span>
                        ) : dev.kind === "gamepad" ? (
                          <span>
                            <span className="text-[#F2F2F5] font-semibold">GAMEPAD</span> ·{" "}
                            {dev.wireless ? "WIRELESS" : "USB"}
                          </span>
                        ) : dev.kind === "keyboard" ? (
                          <span>
                            <span className="text-[#F2F2F5] font-semibold">KEYBOARD</span> ·{" "}
                            {dev.wireless ? "WIRELESS" : "USB"}
                          </span>
                        ) : (
                          <span>
                            <span className="text-[#F2F2F5] font-semibold">{dev.active_dpi}</span> DPI
                            <span className="mx-2 text-[#32323A]">/</span>
                            <span className="text-[#F2F2F5] font-semibold">{dev.polling_rate}</span> HZ
                          </span>
                        )}
                      </div>

                      {dev.kind === "mouse" && (
                        <div
                          className="flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              handleRgbUpdate(dev.id, !dev.rgb_enabled, "fixed", dev.rgb_color, 80)
                            }
                            title={dev.rgb_enabled ? "Lighting: ON" : "Lighting: OFF"}
                            className={`h-8 w-8 rounded-lg flex items-center justify-center border transition-colors active:scale-95 ${
                              dev.rgb_enabled
                                ? "border-[#F2F2F5] bg-[#F2F2F5] text-[#0B0B0C]"
                                : "border-[#26262C] bg-[#0B0B0C] text-[#8C8C96] hover:text-[#F2F2F5]"
                            }`}
                          >
                            <IconLed className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOnboardToggle(dev.id, !dev.onboard_mode, 1)}
                            title={dev.onboard_mode ? "Onboard Memory: ON" : "Onboard Memory: OFF"}
                            className={`h-8 w-8 rounded-lg flex items-center justify-center border transition-colors active:scale-95 ${
                              dev.onboard_mode
                                ? "border-[#E61919] bg-[#E61919] text-[#F2F2F5]"
                                : "border-[#26262C] bg-[#0B0B0C] text-[#8C8C96] hover:text-[#F2F2F5]"
                            }`}
                          >
                            <IconOnboardChip className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            )}
          </div>
        )}

        {/* HEADSET / MICROPHONE EDITOR */}
        {nav === "devices" &&
          selectedDevice &&
          (selectedDevice.kind === "headset" || selectedDevice.kind === "microphone") && (
            <HeadsetView
              device={selectedDevice}
              onBack={() => setSelectedDevice(null)}
              notify={notify}
            />
          )}

        {/* CAMERA STUDIO */}
        {nav === "devices" && selectedDevice && selectedDevice.kind === "camera" && (
          <CameraView
            device={selectedDevice}
            onBack={() => setSelectedDevice(null)}
            notify={notify}
          />
        )}

        {/* KEYBOARD STUDIO */}
        {nav === "devices" && selectedDevice && selectedDevice.kind === "keyboard" && (
          <KeyboardView
            device={selectedDevice}
            onBack={() => setSelectedDevice(null)}
            notify={notify}
          />
        )}

        {/* CONTROLLER / GAMEPAD STUDIO */}
        {nav === "devices" && selectedDevice && selectedDevice.kind === "gamepad" && (
          <ControllerView
            device={selectedDevice}
            onBack={() => setSelectedDevice(null)}
            notify={notify}
          />
        )}

        {/* DEVICE EDITOR (MICE) */}
        {nav === "devices" &&
          selectedDevice &&
          selectedDevice.kind === "mouse" &&
          config &&
          config.device_id === selectedDevice.id && (
          <div className="max-w-6xl w-full mx-auto p-8">
            {/* Device Header Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#222226] pb-4 mb-6">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setSelectedDevice(null)}
                  className="h-9 px-3.5 rounded-lg border border-[#26262C] bg-[#111113] hover:border-[#F2F2F5] font-mono text-[11px] uppercase tracking-[0.08em] inline-flex items-center gap-2 active:scale-95 transition-transform"
                >
                  <IconArrowLeft className="w-3.5 h-3.5" />
                  Index
                </button>
                <div>
                  <h1 className="text-xl font-semibold tracking-[-0.02em] uppercase">
                    {selectedDevice.name}
                  </h1>
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6E6E78] tabular">
                    USB {selectedDevice.vendor_id.toString(16).toUpperCase().padStart(4, "0")}:
                    {selectedDevice.product_id.toString(16).toUpperCase().padStart(4, "0")} /{" "}
                    {config.onboard_mode ? `ONBOARD SLOT 0${config.onboard_slot}` : "HOST MODE"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {undoStack.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleUndoConfig()}
                    title="Undo last hardware change (Ctrl+Z)"
                    className="h-9 px-3 rounded-lg border border-[#26262C] bg-[#111113] text-[#F2F2F5] hover:border-[#F2F2F5] font-mono text-[11px] inline-flex items-center gap-1.5"
                  >
                    <IconUndo className="w-3.5 h-3.5" />
                    Undo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleFactoryResetDevice()}
                  title="Reset DPI, polling rate, and buttons to defaults"
                  className="h-9 px-3 rounded-lg border border-[#26262C] bg-[#111113] text-[#9A9AA6] hover:text-[#E61919] hover:border-[#E61919] font-mono text-[11px] inline-flex items-center gap-1.5"
                >
                  <IconReset className="w-3.5 h-3.5" />
                  Reset
                </button>
                <button
                  type="button"
                  onClick={handleLock800Dpi}
                  className="h-9 px-4 rounded-lg bg-[#F2F2F5] text-[#0B0B0C] hover:bg-white text-xs font-semibold inline-flex items-center gap-2 active:scale-[0.98] transition-transform"
                >
                  <IconLock className="w-3.5 h-3.5" />
                  Lock 800 DPI
                </button>
                <button
                  type="button"
                  onClick={handleDisableDpiButtons}
                  className="h-9 px-4 rounded-lg border border-[#E61919] bg-[#1A0D0E] text-[#F2F2F5] hover:bg-[#E61919] text-xs font-semibold inline-flex items-center gap-2 active:scale-[0.98] transition-colors"
                >
                  <IconBan className="w-3.5 h-3.5" />
                  Disable DPI Buttons
                </button>
              </div>
            </div>

            {/* Sub-Navigation */}
            <div className="flex border-b border-[#222226] mb-6">
              {(
                [
                  ["assignments", "01 / ASSIGNMENTS"],
                  ["sensitivity", "02 / DPI & ONBOARD"],
                  ["lighting", "03 / LIGHTING"],
                ] as [DeviceSubTab, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDeviceSubTab(key)}
                  className={`px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.1em] border-b-2 transition-colors ${
                    deviceSubTab === key
                      ? "border-[#E61919] text-[#ECECEF] font-semibold"
                      : "border-transparent text-[#6E6E78] hover:text-[#ECECEF]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* 01 / ASSIGNMENTS */}
            {deviceSubTab === "assignments" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-px bg-[#222226] border border-[#222226] rounded-xl overflow-hidden">
                <div className="lg:col-span-5 bg-[#111113] p-6">
                  <HardwareStage
                    deviceName={selectedDevice.name}
                    productId={selectedDevice.product_id}
                    vendorId={selectedDevice.vendor_id}
                    kind={selectedDevice.kind}
                    customImage={selectedDevice.custom_image}
                    buttons={config.buttons}
                    selectedButtonId={selectedButtonId}
                    onSelectButton={setSelectedButtonId}
                  />
                </div>

                <div className="lg:col-span-7 bg-[#111113] flex flex-col divide-y divide-[#222226]">
                  {selectedButton && (
                    <div className="p-6">
                      <div className="flex items-baseline justify-between mb-4">
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6E6E78]">
                            CONTROL BINDING
                          </p>
                          <h3 className="text-base font-semibold uppercase tracking-[-0.01em] mt-0.5">
                            {selectedButton.label}
                          </h3>
                        </div>
                        <span className="font-mono text-[11px] text-[#6E6E78] tabular">
                          CID 0x{selectedButton.cid.toString(16).toUpperCase().padStart(4, "0")}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-px bg-[#222226] border border-[#222226]">
                        {[
                          ...ACTION_OPTIONS,
                          ...macros.map((m) => ({
                            value: `macro:${m.id}`,
                            label: `MACRO: ${m.name}`,
                          })),
                        ].map((opt) => {
                          const active = selectedButton.action === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => handleButtonAction(selectedButton.id, opt.value)}
                              className={`px-3 py-2.5 font-mono text-[10px] uppercase tracking-[0.06em] text-left transition-colors active:opacity-80 ${
                                active
                                  ? opt.value === "disabled"
                                    ? "bg-[#E61919] text-[#ECECEF] font-semibold"
                                    : "bg-[#ECECEF] text-[#0B0B0C] font-semibold"
                                  : "bg-[#111113] text-[#A1A1AA] hover:bg-[#19191D] hover:text-[#ECECEF]"
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="p-6 flex-1">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6E6E78] mb-3">
                      ALL HARDWARE CONTROLS ({config.buttons.length})
                    </p>
                    <div className="divide-y divide-[#1C1C20] border-t border-b border-[#1C1C20]">
                      {config.buttons.map((b) => {
                        const isSel = b.id === selectedButtonId;
                        const isOff = b.action === "disabled";
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setSelectedButtonId(b.id)}
                            className={`w-full py-2 px-3 flex items-center justify-between text-xs transition-colors ${
                              isSel ? "bg-[#1A1A1F]" : "hover:bg-[#151519]"
                            }`}
                          >
                            <span className="flex items-center gap-3">
                              <span
                                className={`inline-block w-1.5 h-1.5 ${
                                  isSel ? "bg-[#ECECEF]" : isOff ? "bg-[#E61919]" : "bg-[#3A3A44]"
                                }`}
                              />
                              <span className="font-medium text-[#ECECEF]">{b.label}</span>
                            </span>
                            <span
                              className={`font-mono text-[11px] uppercase tracking-[0.06em] ${
                                isOff ? "text-[#E61919] font-semibold" : "text-[#86868F]"
                              }`}
                            >
                              {b.action}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 02 / DPI & ONBOARD */}
            {deviceSubTab === "sensitivity" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-px bg-[#222226] border border-[#222226] rounded-xl overflow-hidden">
                <div className="bg-[#111113] p-6 space-y-5">
                  <div className="flex items-center justify-between border-b border-[#222226] pb-3">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6E6E78]">
                        SENSOR RESOLUTION
                      </p>
                      <h3 className="text-base font-semibold uppercase mt-0.5">DPI STAGES</h3>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddStage}
                      disabled={config.dpi_stages.length >= 5}
                      className="h-7 px-3 border border-[#222226] bg-[#0B0B0C] hover:border-[#ECECEF] font-mono text-[10px] uppercase tracking-[0.08em] disabled:opacity-30"
                    >
                      + ADD STAGE
                    </button>
                  </div>

                  <div className="space-y-4">
                    {config.dpi_stages.map((dpi, idx) => (
                      <div key={idx} className="p-4 bg-[#0B0B0C] border border-[#222226] space-y-3">
                        <div className="flex items-baseline justify-between">
                          <span className="font-mono text-sm font-semibold tabular">
                            {dpi} <span className="text-[10px] text-[#6E6E78]">DPI</span>
                          </span>
                          <div className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.08em]">
                            {config.active_stage === idx ? (
                              <span className="text-[#E61919] font-semibold">ACTIVE</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleDpiCommit(idx, dpi)}
                                className="text-[#8C8C96] hover:text-[#F2F2F5]"
                              >
                                SELECT
                              </button>
                            )}
                            {config.dpi_stages.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveStage(idx)}
                                className="text-[#6E6E78] hover:text-[#E61919]"
                              >
                                REMOVE
                              </button>
                            )}
                          </div>
                        </div>
                        <input
                          type="range"
                          min={200}
                          max={6400}
                          step={appSettings.dpi_step || 50}
                          value={dpi}
                          onChange={(e) => handleDpiPreview(idx, Number(e.target.value))}
                          onPointerUp={(e) =>
                            void handleDpiCommit(idx, Number((e.target as HTMLInputElement).value))
                          }
                          onKeyUp={(e) =>
                            void handleDpiCommit(idx, Number((e.target as HTMLInputElement).value))
                          }
                          className="hw-slider"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-[#111113] flex flex-col divide-y divide-[#222226]">
                  <div className="p-6">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6E6E78]">
                      USB REPORT RATE
                    </p>
                    <h3 className="text-base font-semibold uppercase mt-0.5 mb-4">POLLING</h3>
                    <div className="grid grid-cols-4 sm:grid-cols-7 gap-px bg-[#222226] border border-[#222226] rounded-lg overflow-hidden">
                      {PRO_POLLING_RATES.map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => handlePollingRate(rate)}
                          className={`py-2.5 font-mono text-[11px] tabular transition-colors ${
                            config.polling_rate === rate
                              ? "bg-[#ECECEF] text-[#0B0B0C] font-semibold"
                              : "bg-[#111113] text-[#86868F] hover:text-[#ECECEF]"
                          }`}
                        >
                          {rate >= 1000 ? `${rate / 1000}K` : rate}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Pro Sensor Tuning (OpenMouse / PAW3395 / PAW3950) */}
                  <div className="p-6 space-y-4">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6E6E78]">
                        OPTICAL SENSOR REGISTERS
                      </p>
                      <h3 className="text-base font-semibold uppercase mt-0.5">
                        LOD, DEBOUNCE &amp; TRACKING
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#8C8C96] block">
                          Lift-Off Distance (LOD)
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {[1, 2].map((mm) => (
                            <button
                              key={mm}
                              type="button"
                              onClick={() => void handleSensorTuning({ lod_mm: mm })}
                              className={`h-8 rounded-lg font-mono text-[11px] border transition-colors ${
                                (config.lod_mm ?? 1) === mm
                                  ? "bg-[#F2F2F5] border-[#F2F2F5] text-[#0B0B0C] font-semibold"
                                  : "bg-[#0B0B0C] border-[#26262C] text-[#9A9AA6] hover:text-[#F2F2F5]"
                              }`}
                            >
                              {mm} mm {mm === 1 ? "(Low)" : "(High)"}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.08em] text-[#8C8C96] tabular">
                          <span>Click Debounce</span>
                          <span className="text-[#F2F2F5] font-semibold">
                            {config.debounce_ms ?? 4} ms
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={16}
                          step={1}
                          value={config.debounce_ms ?? 4}
                          onChange={(e) =>
                            setConfig({ ...config, debounce_ms: Number(e.target.value) })
                          }
                          onPointerUp={(e) =>
                            void handleSensorTuning({
                              debounce_ms: Number((e.target as HTMLInputElement).value),
                            })
                          }
                          className="hw-slider"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          ["motion_sync", "Motion Sync", config.motion_sync ?? false],
                          ["angle_snapping", "Angle Snap", config.angle_snapping ?? false],
                          ["ripple_control", "Ripple Ctrl", config.ripple_control ?? false],
                        ] as const
                      ).map(([field, label, enabled]) => (
                        <button
                          key={field}
                          type="button"
                          onClick={() => void handleSensorTuning({ [field]: !enabled })}
                          className={`h-8 px-2.5 rounded-lg font-mono text-[10px] uppercase tracking-[0.06em] border transition-colors ${
                            enabled
                              ? "bg-[#1A0D0E] border-[#E61919] text-[#F2F2F5] font-semibold"
                              : "bg-[#0B0B0C] border-[#26262C] text-[#8C8C96] hover:text-[#F2F2F5]"
                          }`}
                        >
                          {label}: {enabled ? "ON" : "OFF"}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-6 flex-1">
                    <div className="flex items-start justify-between mb-4">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6E6E78]">
                          NON-VOLATILE FLASH
                        </p>
                        <h3 className="text-base font-semibold uppercase mt-0.5">
                          ONBOARD MEMORY
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleOnboardToggle(
                            config.device_id,
                            !config.onboard_mode,
                            config.onboard_slot
                          )
                        }
                        className={`h-8 px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] border transition-colors ${
                          config.onboard_mode
                            ? "bg-[#E61919] border-[#E61919] text-[#ECECEF]"
                            : "bg-[#0B0B0C] border-[#222226] text-[#86868F] hover:text-[#ECECEF]"
                        }`}
                      >
                        {config.onboard_mode ? "ENABLED" : "DISABLED"}
                      </button>
                    </div>
                    <p className="text-xs text-[#86868F] mb-5 leading-relaxed">
                      Saves DPI, polling rate, and button bindings directly onto the mouse hardware flash so settings persist across Linux, Windows, and macOS without a background daemon.
                    </p>
                    <div className="grid grid-cols-5 gap-px bg-[#222226] border border-[#222226]">
                      {[1, 2, 3, 4, 5].map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => handleOnboardToggle(config.device_id, true, slot)}
                          className={`py-2.5 font-mono text-[11px] tabular transition-colors ${
                            config.onboard_slot === slot && config.onboard_mode
                              ? "bg-[#ECECEF] text-[#0B0B0C] font-semibold"
                              : "bg-[#111113] text-[#86868F] hover:text-[#ECECEF]"
                          }`}
                        >
                          0{slot}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sniper DPI Shift & Sensitivity Curve */}
                  <div className="p-6 space-y-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6E6E78]">
                          PRECISION SHIFT &amp; RESPONSE CURVE
                        </p>
                        <h3 className="text-base font-semibold uppercase mt-0.5">
                          SNIPER DPI &amp; CURVE
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = !sniperActive;
                          setSniperActive(next);
                          const targetDpi = next
                            ? sniperDpi
                            : config.dpi_stages[config.active_stage] ?? 800;
                          const res = await applyDpiConfig(
                            config.device_id,
                            next ? [targetDpi] : config.dpi_stages,
                            next ? 0 : config.active_stage
                          );
                          notify(
                            next
                              ? `Sniper Shift active (${sniperDpi} DPI)`
                              : res.message
                          );
                        }}
                        className={`h-8 px-3.5 rounded-lg font-mono text-[11px] font-semibold uppercase border transition-colors ${
                          sniperActive
                            ? "bg-[#E61919] border-[#E61919] text-[#F2F2F5]"
                            : "bg-[#0B0B0C] border-[#26262C] text-[#F2F2F5] hover:border-[#F2F2F5]"
                        }`}
                      >
                        {sniperActive ? `SNIPER ON (${sniperDpi})` : `TEST ${sniperDpi} DPI`}
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between font-mono text-[11px] text-[#9A9AA6] tabular">
                        <span>SNIPER SHIFT TARGET</span>
                        <span className="text-[#F2F2F5] font-semibold">{sniperDpi} DPI</span>
                      </div>
                      <input
                        type="range"
                        min={200}
                        max={1600}
                        step={50}
                        value={sniperDpi}
                        onChange={(e) => setSniperDpi(Number(e.target.value))}
                        className="hw-slider"
                      />
                    </div>

                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          ["linear", "Raw 1:1 Linear"],
                          ["micro", "Micro-Aim"],
                          ["flick", "Fast Flick"],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setCurvePreset(id);
                            if (id === "linear" && osMouse?.supported) {
                              void handleUpdateOsMouse(false, 10);
                            }
                          }}
                          className={`flex-1 h-7 rounded-md font-mono text-[10px] border transition-colors ${
                            curvePreset === id
                              ? "bg-[#F2F2F5] border-[#F2F2F5] text-[#0B0B0C] font-semibold"
                              : "bg-[#0B0B0C] border-[#26262C] text-[#9A9AA6] hover:text-[#F2F2F5]"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <svg
                      viewBox="0 0 260 72"
                      className="w-full h-18 rounded-lg bg-[#0B0B0C] border border-[#1E1E24] block"
                    >
                      <line x1="0" y1="68" x2="260" y2="6" stroke="#22222A" strokeWidth="1" strokeDasharray="3 3" />
                      <path
                        d={
                          curvePreset === "linear"
                            ? "M 4 68 L 256 6"
                            : curvePreset === "micro"
                            ? "M 4 68 Q 140 62 256 6"
                            : "M 4 68 Q 95 16 256 6"
                        }
                        fill="none"
                        stroke="#E61919"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>

                  {osMouse && osMouse.supported && (
                    <div className="p-6 space-y-4">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6E6E78]">
                            OS RAW INPUT ({osMouse.backend})
                          </p>
                          <h3 className="text-base font-semibold uppercase mt-0.5">
                            POINTER ACCELERATION
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateOsMouse(
                              !osMouse.enhance_pointer_precision,
                              osMouse.pointer_speed
                            )
                          }
                          className={`h-8 px-4 rounded-lg font-mono text-[11px] font-semibold uppercase tracking-[0.08em] border transition-colors ${
                            osMouse.enhance_pointer_precision
                              ? "bg-[#1A0D0E] border-[#E61919] text-[#F2F2F5]"
                              : "bg-[#0B0B0C] border-[#26262C] text-[#10B981]"
                          }`}
                        >
                          {osMouse.enhance_pointer_precision ? "ON (ACCEL)" : "OFF (RAW 1:1)"}
                        </button>
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between font-mono text-[11px] text-[#9A9AA6] tabular">
                          <span>OS POINTER SPEED</span>
                          <span className="text-[#F2F2F5] font-semibold">
                            {osMouse.pointer_speed} / 20 {osMouse.pointer_speed === 10 ? "· 6/11 RAW" : ""}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={20}
                          step={1}
                          value={osMouse.pointer_speed}
                          onChange={(e) =>
                            setOsMouse({ ...osMouse, pointer_speed: Number(e.target.value) })
                          }
                          onPointerUp={(e) =>
                            void handleUpdateOsMouse(
                              osMouse.enhance_pointer_precision,
                              Number((e.target as HTMLInputElement).value)
                            )
                          }
                          className="hw-slider"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 03 / LIGHTING */}
            {deviceSubTab === "lighting" && (
              <div className="max-w-xl w-full bg-[#111113] border border-[#222226] rounded-xl p-6 space-y-6">
                <div className="flex items-center justify-between border-b border-[#222226] pb-4">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6E6E78]">
                      HID++ 0x8071
                    </p>
                    <h3 className="text-base font-semibold uppercase mt-0.5">LED CHANNELS</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleRgbUpdate(
                        config.device_id,
                        !config.rgb_enabled,
                        config.rgb_mode,
                        config.rgb_color,
                        config.rgb_brightness
                      )
                    }
                    className={`h-8 px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] border ${
                      config.rgb_enabled
                        ? "bg-[#ECECEF] border-[#ECECEF] text-[#0B0B0C]"
                        : "bg-[#0B0B0C] border-[#222226] text-[#86868F]"
                    }`}
                  >
                    {config.rgb_enabled ? "ON" : "OFF"}
                  </button>
                </div>

                <div>
                  <label className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6E6E78] block mb-3">
                    FIXED COLOR ({config.rgb_color.toUpperCase()})
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={config.rgb_color}
                      onChange={(e) =>
                        handleRgbUpdate(
                          config.device_id,
                          true,
                          config.rgb_mode,
                          e.target.value,
                          config.rgb_brightness
                        )
                      }
                      className="w-9 h-9 bg-[#0B0B0C] border border-[#222226] cursor-pointer p-0.5"
                    />
                    {HARDWARE_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() =>
                          handleRgbUpdate(config.device_id, true, config.rgb_mode, c, config.rgb_brightness)
                        }
                        style={{ backgroundColor: c }}
                        className="w-9 h-9 border border-[#32323A] active:scale-95 transition-transform"
                        title={c}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* MACROS */}
        {nav === "macros" && (
          <MacrosView
            macros={macros}
            onSave={async (m) => {
              const next = await saveMacro(m);
              setMacros(next);
            }}
            onDelete={async (id) => {
              const next = await deleteMacro(id);
              setMacros(next);
            }}
            onImported={refreshAll}
            notify={notify}
          />
        )}

        {/* MONITOR (CPU, RAM, GPU, THERMALS, BATTERIES) */}
        {nav === "monitor" && <MonitorView devices={devices} />}

        {/* SUPPORTED HARDWARE PROTOCOL MATRIX */}
        {nav === "supported" && <SupportedView />}

        {/* TOOLS (HZ TESTER, SWITCH TESTER, EDPI, CPI, REACTION) */}
        {nav === "tools" && (
          <ToolsView activeDpi={config?.dpi_stages[config.active_stage] ?? devices[0]?.active_dpi ?? 800} />
        )}

        {/* PROFILES */}
        {nav === "profiles" && (
          <div className="max-w-5xl w-full mx-auto p-8 space-y-6 animate-view-in">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#222226] pb-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#8C8C96]">
                  Portable JSON Store
                </p>
                <h1 className="text-2xl font-semibold tracking-[-0.02em] mt-1">Profiles</h1>
              </div>
              <span className="font-mono text-xs text-[#8C8C96] tabular">
                {profiles.length} {profiles.length === 1 ? "PROFILE" : "PROFILES"}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {profiles.map((p) => {
                const active = p.id === activeProfileId;
                return (
                  <div
                    key={p.id}
                    className={`p-5 rounded-xl border transition-colors flex flex-col justify-between gap-4 ${
                      active
                        ? "bg-[#161619] border-[#3E3E48]"
                        : "bg-[#111113] border-[#222226] hover:border-[#32323A]"
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-4">
                        <button
                          type="button"
                          onClick={async () => {
                            await selectProfile(p.id);
                            setActiveProfileId(p.id);
                            await refreshAll();
                            notify(`Profile active: ${p.name}`);
                          }}
                          className="min-w-0 text-sm font-semibold text-[#F2F2F5] hover:underline text-left truncate"
                          title={p.name}
                        >
                          {p.name}
                        </button>
                        {active && (
                          <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1A0D0E] border border-[#E61919]/50 font-mono text-[10px] text-[#E61919] font-semibold tracking-[0.06em]">
                            <IconCheck className="w-2.5 h-2.5" />
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-xs text-[#9A9AA6] tabular">
                        {p.locked_dpi ? `${p.locked_dpi} DPI` : "Multi-stage"} · {p.polling_rate} Hz ·{" "}
                        {p.disable_dpi_buttons ? "DPI keys off" : "DPI keys on"}
                      </p>
                      {p.app_match && (
                        <p className="font-mono text-[11px] text-[#8C8C96] truncate">
                          Target: <span className="text-[#D4D4DC]">{p.app_match}</span>
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#1E1E24] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await selectProfile(p.id);
                          setActiveProfileId(p.id);
                          await refreshAll();
                          notify(`Profile active: ${p.name}`);
                        }}
                        disabled={active}
                        className="h-7 px-3 rounded-md font-mono text-[11px] border border-[#26262C] bg-[#0B0B0C] text-[#F2F2F5] hover:border-[#F2F2F5] disabled:opacity-40"
                      >
                        {active ? "In Use" : "Activate"}
                      </button>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          title="Duplicate profile"
                          onClick={async () => {
                            const copy: ProfileRecord = {
                              ...p,
                              id: `${p.id}-copy-${Date.now().toString(36)}`,
                              name: `${p.name} (Copy)`,
                            };
                            const updated = await saveProfile(copy);
                            setProfiles(updated);
                            notify(`Duplicated ${p.name}`);
                          }}
                          className="h-7 px-2.5 rounded-md border border-[#26262C] bg-[#0B0B0C] hover:border-[#3E3E48] font-mono text-[11px] text-[#9A9AA6] hover:text-[#F2F2F5] inline-flex items-center gap-1.5"
                        >
                          <IconClone className="w-3 h-3" />
                          Clone
                        </button>
                        <button
                          type="button"
                          title="Copy share code"
                          onClick={async () => {
                            try {
                              const code = await encodeShareCode("profile", p.id);
                              await navigator.clipboard.writeText(code);
                              notify(`Copied share code for ${p.name}`);
                            } catch (err) {
                              notify(String(err));
                            }
                          }}
                          className="h-7 px-2.5 rounded-md border border-[#26262C] bg-[#0B0B0C] hover:border-[#3E3E48] font-mono text-[11px] text-[#9A9AA6] hover:text-[#F2F2F5] inline-flex items-center gap-1.5"
                        >
                          <IconShare className="w-3 h-3" />
                          Share
                        </button>
                        {profiles.length > 1 && (
                          <button
                            type="button"
                            title="Delete profile"
                            onClick={async () => {
                              const [newActive, updated] = await deleteProfile(p.id);
                              setActiveProfileId(newActive);
                              setProfiles(updated);
                              notify(`Deleted ${p.name}`);
                            }}
                            className="h-7 w-7 rounded-md border border-[#26262C] bg-[#0B0B0C] hover:border-[#E61919] text-[#8C8C96] hover:text-[#E61919] inline-flex items-center justify-center"
                          >
                            <IconTrash className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="bg-[#111113] border border-[#222226] rounded-xl p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-4">
                  <label className="text-xs text-[#9A9AA6] block mb-1.5">New Profile Name</label>
                  <input
                    value={newProfileName}
                    onChange={(e) => setNewProfileName(e.target.value)}
                    placeholder="Valorant 800 DPI"
                    className="w-full h-9 px-3 rounded-lg bg-[#0B0B0C] border border-[#26262C] font-mono text-xs focus:outline-none focus:border-[#F2F2F5]"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="text-xs text-[#9A9AA6] block mb-1.5">Process Match (optional)</label>
                  <input
                    value={newProfileApp}
                    onChange={(e) => setNewProfileApp(e.target.value)}
                    placeholder="cs2.exe"
                    className="w-full h-9 px-3 rounded-lg bg-[#0B0B0C] border border-[#26262C] font-mono text-xs focus:outline-none focus:border-[#F2F2F5]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-xs text-[#9A9AA6] block mb-1.5">Locked DPI</label>
                  <input
                    type="number"
                    min={100}
                    max={25600}
                    step={50}
                    value={newProfileDpi}
                    onChange={(e) => setNewProfileDpi(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-lg bg-[#0B0B0C] border border-[#26262C] font-mono text-xs tabular focus:outline-none focus:border-[#F2F2F5]"
                  />
                </div>
                <div className="md:col-span-3 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={scanningApps}
                    onClick={() => void handleScanRunningApps()}
                    className="flex-1 h-9 px-3 rounded-lg border border-[#26262C] bg-[#0B0B0C] hover:border-[#F2F2F5] font-mono text-[11px] text-[#F2F2F5] inline-flex items-center justify-center gap-1.5"
                  >
                    <IconScan className="w-3.5 h-3.5" />
                    {scanningApps ? "Scanning..." : "Pick App"}
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateProfile}
                    className="h-9 px-4 rounded-lg bg-[#F2F2F5] text-[#0B0B0C] text-xs font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition-transform"
                  >
                    <IconPlus className="w-3.5 h-3.5" />
                    Save
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#1E1E24]">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#8C8C96]">
                    Polling
                  </span>
                  <div className="flex items-center rounded-lg border border-[#26262C] bg-[#0B0B0C] p-0.5">
                    {POLLING_RATES.map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setNewProfileRate(rate)}
                        className={`h-6 px-2.5 rounded font-mono text-[10px] tabular transition-colors ${
                          newProfileRate === rate
                            ? "bg-[#F2F2F5] text-[#0B0B0C] font-semibold"
                            : "text-[#8C8C96] hover:text-[#F2F2F5]"
                        }`}
                      >
                        {rate} Hz
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setNewProfileDisableDpiKeys((v) => !v)}
                  className={`h-7 px-3 rounded-lg font-mono text-[10px] uppercase tracking-[0.06em] border transition-colors ${
                    newProfileDisableDpiKeys
                      ? "bg-[#1A0D0E] border-[#E61919]/60 text-[#F2F2F5]"
                      : "bg-[#0B0B0C] border-[#26262C] text-[#8C8C96]"
                  }`}
                >
                  {newProfileDisableDpiKeys ? "DPI Buttons: Disabled" : "DPI Buttons: Enabled"}
                </button>
              </div>

              {runningApps.length > 0 && (
                <div className="pt-3 border-t border-[#1E1E24] flex flex-wrap gap-1.5">
                  {runningApps.map((app) => (
                    <button
                      key={app}
                      type="button"
                      onClick={() => {
                        setNewProfileApp(app);
                        if (!newProfileName.trim()) {
                          setNewProfileName(app.replace(/\.exe$/i, ""));
                        }
                      }}
                      className={`h-7 px-2.5 rounded-md font-mono text-[11px] border transition-colors ${
                        newProfileApp === app
                          ? "bg-[#F2F2F5] text-[#0B0B0C] border-[#F2F2F5] font-semibold"
                          : "bg-[#0B0B0C] text-[#9A9AA6] border-[#26262C] hover:text-[#F2F2F5]"
                      }`}
                    >
                      {app}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-[#111113] border border-[#222226] rounded-xl p-4 flex flex-wrap items-center gap-3">
              <input
                value={profileShareInput}
                onChange={(e) => setProfileShareInput(e.target.value)}
                placeholder="Paste TACTILE1:... profile share code"
                className="flex-1 min-w-[240px] h-9 px-3 rounded-lg bg-[#0B0B0C] border border-[#26262C] font-mono text-xs text-[#F2F2F5] focus:outline-none focus:border-[#F2F2F5]"
              />
              <button
                type="button"
                disabled={!profileShareInput.trim()}
                onClick={async () => {
                  try {
                    const msg = await importShareCode(profileShareInput.trim());
                    setProfileShareInput("");
                    await refreshAll();
                    notify(msg);
                  } catch (err) {
                    notify(String(err));
                  }
                }}
                className="h-9 px-4 rounded-lg border border-[#26262C] bg-[#0B0B0C] hover:border-[#F2F2F5] text-xs font-medium text-[#F2F2F5] disabled:opacity-40"
              >
                Import Share Code
              </button>
            </div>
          </div>
        )}

        {/* AUDIO / PIPEWIRE & MIXER */}
        {nav === "audio" && (
          <div className="max-w-5xl w-full mx-auto p-8 space-y-6 animate-view-in">
            <div className="flex items-end justify-between border-b border-[#222226] pb-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#6E6E78]">
                  SYSTEM MIXER · PIPEWIRE + EASYEFFECTS DSP
                </p>
                <h1 className="text-2xl font-semibold uppercase tracking-[-0.02em] mt-1 flex items-center gap-3">
                  <IconWaveform className="w-5 h-5" />
                  AUDIO
                </h1>
              </div>
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#86868F]">
                {backends?.audio.pipewire_available
                  ? "PIPEWIRE ONLINE"
                  : `HOST: ${backends?.os ?? "..."}`}
              </span>
            </div>

            {audioMixer && (
              <div className="bg-[#111113] border border-[#222226] rounded-xl overflow-hidden divide-y divide-[#222226]">
                <div className="px-4 py-2.5 bg-[#0E0E10] flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
                  <span>System Audio Mixer ({audioMixer.backend})</span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const msg = await toggleSystemMute();
                        notify(msg);
                        await refreshAll();
                      } catch (err) {
                        notify(String(err));
                      }
                    }}
                    className={`h-7 px-3 rounded-md font-mono text-[11px] font-semibold border ${
                      audioMixer.muted
                        ? "bg-[#E61919] border-[#E61919] text-[#F2F2F5]"
                        : "bg-[#0B0B0C] border-[#26262C] text-[#F2F2F5] hover:border-[#F2F2F5]"
                    }`}
                  >
                    {audioMixer.muted ? "UNMUTE" : "MUTE MASTER"}
                  </button>
                </div>
                {audioMixer.volume_percent !== null && (
                  <div className="p-4 flex items-center justify-between gap-4">
                    <span className="text-sm text-[#F2F2F5]">Master Output Volume</span>
                    <div className="flex items-center gap-3 w-64">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={audioMixer.volume_percent}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setAudioMixer({ ...audioMixer, volume_percent: v });
                        }}
                        onPointerUp={async (e) => {
                          try {
                            const msg = await setSystemVolume(
                              Number((e.target as HTMLInputElement).value)
                            );
                            notify(msg);
                          } catch (err) {
                            notify(String(err));
                          }
                        }}
                        className="hw-slider flex-1"
                      />
                      <span className="font-mono text-xs text-[#F2F2F5] w-10 text-right tabular">
                        {audioMixer.volume_percent}%
                      </span>
                    </div>
                  </div>
                )}
                {audioMixer.app_sessions && audioMixer.app_sessions.length > 0 && (
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#8C8C96]">
                        Per-App Audio Mixer ({audioMixer.app_sessions.length} Active Apps)
                      </p>
                      <button
                        type="button"
                        onClick={refreshAll}
                        className="font-mono text-[10px] text-[#8C8C96] hover:text-[#F2F2F5]"
                      >
                        Refresh Sessions
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {audioMixer.app_sessions.map((app) => (
                        <div
                          key={app.id}
                          className="p-3 rounded-lg bg-[#0B0B0C] border border-[#222226] space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-[#F2F2F5] truncate">
                              {app.name}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                const nextMute = !app.muted;
                                setAudioMixer({
                                  ...audioMixer,
                                  app_sessions: audioMixer.app_sessions.map((s) =>
                                    s.id === app.id ? { ...s, muted: nextMute } : s
                                  ),
                                });
                                try {
                                  notify(await setAppAudioMute(app.id, nextMute));
                                } catch (err) {
                                  notify(String(err));
                                }
                              }}
                              className={`h-6 px-2 rounded font-mono text-[10px] border ${
                                app.muted
                                  ? "bg-[#E61919] border-[#E61919] text-[#F2F2F5]"
                                  : "bg-[#111113] border-[#26262C] text-[#9A9AA6] hover:text-[#F2F2F5]"
                              }`}
                            >
                              {app.muted ? "MUTED" : "MUTE"}
                            </button>
                          </div>
                          <div className="flex items-center gap-3">
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={app.volume_percent}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                setAudioMixer({
                                  ...audioMixer,
                                  app_sessions: audioMixer.app_sessions.map((s) =>
                                    s.id === app.id ? { ...s, volume_percent: v } : s
                                  ),
                                });
                              }}
                              onPointerUp={async (e) => {
                                try {
                                  notify(
                                    await setAppAudioVolume(
                                      app.id,
                                      Number((e.target as HTMLInputElement).value)
                                    )
                                  );
                                } catch (err) {
                                  notify(String(err));
                                }
                              }}
                              className="hw-slider flex-1"
                            />
                            <span className="font-mono text-[11px] text-[#F2F2F5] w-9 text-right tabular">
                              {app.volume_percent}%
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {audioMixer.endpoints.length > 0 && (
                  <div className="p-4 space-y-2">
                    <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#8C8C96]">
                      Detected Audio Endpoints ({audioMixer.endpoints.length})
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {audioMixer.endpoints.map((ep) => (
                        <button
                          key={ep.id}
                          type="button"
                          onClick={async () => {
                            try {
                              const msg = await setDefaultAudioEndpoint(ep.id);
                              notify(msg);
                              await refreshAll();
                            } catch (err) {
                              notify(String(err));
                            }
                          }}
                          className={`px-3.5 py-2.5 rounded-lg border text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                            ep.is_default
                              ? "bg-[#161619] border-[#E61919]/60 text-[#F2F2F5]"
                              : "bg-[#0B0B0C] border-[#26262C] text-[#9A9AA6] hover:text-[#F2F2F5]"
                          }`}
                        >
                          <span className="truncate">{ep.name}</span>
                          {ep.is_default && (
                            <span className="font-mono text-[10px] text-[#E61919] shrink-0">
                              ACTIVE
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(backends?.audio.presets ?? []).map((preset) => {
                const isActive =
                  preset.id === backends?.audio.active_input_preset ||
                  preset.id === backends?.audio.active_output_preset;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={async () => {
                      const msg = await selectAudioPreset(
                        preset.id,
                        preset.category,
                        preset.easyeffects_name
                      );
                      notify(msg);
                      await refreshAll();
                    }}
                    className={`p-5 rounded-xl border text-left transition-colors ${
                      isActive
                        ? "bg-[#161619] border-[#3E3E48]"
                        : "bg-[#111113] border-[#222226] hover:border-[#32323A]"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-sm font-semibold uppercase">{preset.name}</span>
                      <span
                        className={`font-mono text-[10px] uppercase tracking-[0.1em] ${
                          isActive ? "text-[#E61919] font-semibold" : "text-[#6E6E78]"
                        }`}
                      >
                        {isActive ? "ACTIVE" : preset.category}
                      </span>
                    </div>
                    <p className="text-xs text-[#86868F] leading-relaxed">{preset.description}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* OPENRGB */}
        {nav === "rgb" && (
          <div className="max-w-5xl w-full mx-auto p-8 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#222226] pb-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#8C8C96]">
                  SDK TCP Bridge · {appSettings.openrgb_host}:{appSettings.openrgb_port}
                </p>
                <h1 className="text-2xl font-semibold tracking-[-0.02em] mt-1">OpenRGB</h1>
              </div>
              <button
                type="button"
                onClick={refreshAll}
                className="h-9 px-4 rounded-lg border border-[#26262C] bg-[#111113] hover:border-[#F2F2F5] font-mono text-xs"
              >
                Probe Server
              </button>
            </div>

            <div className="bg-[#111113] border border-[#222226] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-mono text-xs uppercase font-semibold text-[#F2F2F5]">
                  {backends?.openrgb.connected ? "SDK Connected" : "SDK Offline"}
                </p>
                <p className="font-mono text-xs text-[#9A9AA6] mt-1">
                  {backends?.openrgb.message ??
                    `Checking ${appSettings.openrgb_host}:${appSettings.openrgb_port}...`}
                </p>
              </div>
              {backends?.openrgb.connected && (
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Global OpenRGB color"
                    value={openRgbColor}
                    onChange={(e) => setOpenRgbColorState(e.target.value)}
                    className="w-9 h-9 rounded-lg bg-[#0B0B0C] border border-[#26262C] cursor-pointer p-0.5"
                  />
                  {HARDWARE_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={async () => {
                        setOpenRgbColorState(c);
                        try {
                          const msg = await setOpenRgbColor(null, c);
                          notify(msg);
                        } catch (err) {
                          notify(String(err));
                        }
                      }}
                      style={{ backgroundColor: c }}
                      className="w-7 h-7 rounded-full border border-[#32323A] active:scale-95 transition-transform"
                      title={`Sync all to ${c}`}
                    />
                  ))}
                  <div className="flex items-center rounded-lg border border-[#26262C] bg-[#0B0B0C] p-0.5 mr-1">
                    {(
                      [
                        ["static", "Static"],
                        ["screen-sync", "Screen Sync"],
                        ["cpu-reactive", "CPU Reactive"],
                        ["rainbow", "Rainbow"],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setRgbEffectMode(mode);
                          notify(`OpenRGB engine: ${label}`);
                        }}
                        className={`h-7 px-2.5 rounded-md font-mono text-[10px] transition-colors ${
                          rgbEffectMode === mode
                            ? "bg-[#E61919] text-[#F2F2F5] font-semibold"
                            : "text-[#8C8C96] hover:text-[#F2F2F5]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      setRgbEffectMode("static");
                      try {
                        const msg = await setOpenRgbColor(null, openRgbColor);
                        notify(msg);
                      } catch (err) {
                        notify(String(err));
                      }
                    }}
                    className="h-9 px-4 rounded-lg bg-[#F2F2F5] text-[#0B0B0C] text-xs font-semibold hover:bg-white"
                  >
                    Sync All
                  </button>
                </div>
              )}
            </div>

            {backends?.openrgb.connected && (backends.openrgb.controllers?.length ?? 0) > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {backends.openrgb.controllers.map((ctrl) => (
                  <div
                    key={ctrl.index}
                    className="bg-[#111113] border border-[#222226] rounded-xl p-5 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F2F2F5] truncate">{ctrl.name}</p>
                      <p className="font-mono text-[11px] text-[#8C8C96] mt-0.5 tabular">
                        #{ctrl.index} · {ctrl.device_type} · {ctrl.led_count} LEDs
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {["#E61919", "#F2F2F5", "#3B82F6", "#10B981", "#0B0B0C"].map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={async () => {
                            try {
                              const msg = await setOpenRgbColor(ctrl.index, c);
                              notify(msg);
                            } catch (err) {
                              notify(String(err));
                            }
                          }}
                          style={{ backgroundColor: c }}
                          title={`Set ${ctrl.name} to ${c}`}
                          className="w-6 h-6 rounded-full border border-[#32323A] active:scale-95 transition-transform"
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SYSTEM & UNIVERSAL SETTINGS */}
        {nav === "system" && (
          <div className="max-w-4xl w-full mx-auto p-8 space-y-6">
            <div className="flex items-end justify-between border-b border-[#222226] pb-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#8C8C96]">
                  Universal Configuration
                </p>
                <h1 className="text-2xl font-semibold tracking-[-0.02em] mt-1 flex items-center gap-3">
                  <IconCrosshair className="w-5 h-5" />
                  Settings & System
                </h1>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyDiagnostics()}
                  className="h-9 px-3.5 rounded-lg border border-[#26262C] bg-[#111113] hover:border-[#F2F2F5] text-xs font-medium text-[#F2F2F5]"
                >
                  Copy Diagnostics
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportConfig()}
                  className="h-9 px-3.5 rounded-lg border border-[#26262C] bg-[#111113] hover:border-[#F2F2F5] text-xs font-medium text-[#F2F2F5]"
                >
                  Export JSON
                </button>
                <label className="h-9 px-3.5 rounded-lg border border-[#26262C] bg-[#111113] hover:border-[#F2F2F5] text-xs font-medium text-[#F2F2F5] inline-flex items-center cursor-pointer">
                  Import JSON
                  <input type="file" accept=".json" onChange={handleImportConfig} className="hidden" />
                </label>
              </div>
            </div>

            {/* Version & Updater */}
            <div className="bg-[#111113] border border-[#222226] rounded-xl overflow-hidden divide-y divide-[#222226]">
              <div className="px-4 py-2.5 bg-[#0E0E10] font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
                Version &amp; Updates
              </div>
              <div className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-[#F2F2F5]">
                    Tactile v{updateInfo?.current_version || liveVersion}
                    {updateInfo?.update_available && (
                      <span className="ml-2 font-mono text-xs text-[#E61919]">
                        Update v{updateInfo.latest_version} available
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#8C8C96] mt-0.5">
                    {updateInfo?.error
                      ? updateInfo.error
                      : updateInfo?.update_available
                      ? `New release ready (${updateInfo.asset_name ?? "GitHub Releases"}).`
                      : "Checks official GitHub Releases for Windows, Linux, and macOS installers."}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={checkingUpdate}
                    onClick={() => void handleCheckUpdates(false)}
                    className="h-9 px-3.5 rounded-lg border border-[#26262C] bg-[#0B0B0C] hover:border-[#F2F2F5] text-xs font-medium text-[#F2F2F5] disabled:opacity-50"
                  >
                    {checkingUpdate ? "Checking..." : "Check for Updates"}
                  </button>
                  {updateInfo?.update_available && (
                    <button
                      type="button"
                      disabled={installingUpdate}
                      onClick={() => void handleInstallUpdate()}
                      className="h-9 px-4 rounded-lg bg-[#E61919] hover:bg-[#ff2929] text-xs font-semibold text-[#F2F2F5] disabled:opacity-50"
                    >
                      {installingUpdate
                        ? `Installing (${updateProgress?.percent ?? 0}%)...`
                        : `Install v${updateInfo.latest_version}`}
                    </button>
                  )}
                </div>
              </div>
              {updateProgress && (
                <div className="px-4 py-3 bg-[#0E0E10] space-y-2">
                  <div className="flex items-center justify-between font-mono text-[11px] text-[#9A9AA6] tabular">
                    <span className="uppercase">{updateProgress.stage}</span>
                    <span>{updateProgress.percent}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#1C1C22] overflow-hidden">
                    <div
                      className="h-full bg-[#E61919] transition-all duration-150"
                      style={{ width: `${updateProgress.percent}%` }}
                    />
                  </div>
                </div>
              )}
              <div className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[#F2F2F5]">Check for Updates Automatically</p>
                  <p className="text-xs text-[#8C8C96] mt-0.5">
                    Query GitHub Releases once on startup (no telemetry or tracking).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void updateAppSetting({ auto_check_updates: !appSettings.auto_check_updates })
                  }
                  className={`h-7 px-3.5 rounded-md font-mono text-[11px] font-semibold border transition-colors ${
                    appSettings.auto_check_updates
                      ? "bg-[#E61919] border-[#E61919] text-[#F2F2F5]"
                      : "bg-[#0B0B0C] border-[#26262C] text-[#9A9AA6]"
                  }`}
                >
                  {appSettings.auto_check_updates ? "ON" : "OFF"}
                </button>
              </div>
              <div className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[#F2F2F5]">Auto-Install &amp; Relaunch Updates</p>
                  <p className="text-xs text-[#8C8C96] mt-0.5">
                    Download new releases in the background, install silently, and relaunch Tactile.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void updateAppSetting({ auto_install_updates: !appSettings.auto_install_updates })
                  }
                  className={`h-7 px-3.5 rounded-md font-mono text-[11px] font-semibold border transition-colors ${
                    appSettings.auto_install_updates
                      ? "bg-[#E61919] border-[#E61919] text-[#F2F2F5]"
                      : "bg-[#0B0B0C] border-[#26262C] text-[#9A9AA6]"
                  }`}
                >
                  {appSettings.auto_install_updates ? "ON" : "OFF"}
                </button>
              </div>
            </div>

            {/* Startup & Tray */}
            <div className="bg-[#111113] border border-[#222226] rounded-xl overflow-hidden divide-y divide-[#222226]">
              <div className="px-4 py-2.5 bg-[#0E0E10] font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
                Startup & System Tray
              </div>
              <div className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[#F2F2F5]">Launch at System Login</p>
                  <p className="text-xs text-[#8C8C96] mt-0.5">
                    Registers native autostart on Windows Registry, Linux XDG autostart, or macOS LaunchAgents.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void updateAppSetting({ launch_at_login: !appSettings.launch_at_login })}
                  className={`h-7 px-3.5 rounded-md font-mono text-[11px] font-semibold border transition-colors ${
                    appSettings.launch_at_login
                      ? "bg-[#E61919] border-[#E61919] text-[#F2F2F5]"
                      : "bg-[#0B0B0C] border-[#26262C] text-[#9A9AA6]"
                  }`}
                >
                  {appSettings.launch_at_login ? "ON" : "OFF"}
                </button>
              </div>
              <div className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[#F2F2F5]">Close to System Tray</p>
                  <p className="text-xs text-[#8C8C96] mt-0.5">
                    Keep Tactile running in the background tray when closing the window.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void updateTraySetting({ close_to_tray: !traySettings.close_to_tray })}
                  className={`h-7 px-3.5 rounded-md font-mono text-[11px] font-semibold border transition-colors ${
                    traySettings.close_to_tray
                      ? "bg-[#E61919] border-[#E61919] text-[#F2F2F5]"
                      : "bg-[#0B0B0C] border-[#26262C] text-[#9A9AA6]"
                  }`}
                >
                  {traySettings.close_to_tray ? "ON" : "OFF"}
                </button>
              </div>
              <div className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[#F2F2F5]">Start Minimized</p>
                  <p className="text-xs text-[#8C8C96] mt-0.5">
                    Launch directly into the tray without opening the main window.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void updateTraySetting({ start_minimized: !traySettings.start_minimized })}
                  className={`h-7 px-3.5 rounded-md font-mono text-[11px] font-semibold border transition-colors ${
                    traySettings.start_minimized
                      ? "bg-[#E61919] border-[#E61919] text-[#F2F2F5]"
                      : "bg-[#0B0B0C] border-[#26262C] text-[#9A9AA6]"
                  }`}
                >
                  {traySettings.start_minimized ? "ON" : "OFF"}
                </button>
              </div>
              <div className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[#F2F2F5]">Show System Tray Icon</p>
                  <p className="text-xs text-[#8C8C96] mt-0.5">
                    Enable the always-on-top tray flyout with quick DPI and navigation controls.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void updateTraySetting({ show_tray_icon: !traySettings.show_tray_icon })}
                  className={`h-7 px-3.5 rounded-md font-mono text-[11px] font-semibold border transition-colors ${
                    traySettings.show_tray_icon
                      ? "bg-[#E61919] border-[#E61919] text-[#F2F2F5]"
                      : "bg-[#0B0B0C] border-[#26262C] text-[#9A9AA6]"
                  }`}
                >
                  {traySettings.show_tray_icon ? "ON" : "OFF"}
                </button>
              </div>
            </div>

            {/* Hardware Defaults */}
            <div className="bg-[#111113] border border-[#222226] rounded-xl overflow-hidden divide-y divide-[#222226]">
              <div className="px-4 py-2.5 bg-[#0E0E10] font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
                Hardware & Profile Defaults
              </div>
              <div className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[#F2F2F5]">Auto-Switch Game Profiles</p>
                  <p className="text-xs text-[#8C8C96] mt-0.5">
                    Watch the active foreground process and switch profiles when a Process Match is found.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void updateAppSetting({ auto_switch_profiles: !appSettings.auto_switch_profiles })
                  }
                  className={`h-7 px-3.5 rounded-md font-mono text-[11px] font-semibold border transition-colors ${
                    appSettings.auto_switch_profiles
                      ? "bg-[#E61919] border-[#E61919] text-[#F2F2F5]"
                      : "bg-[#0B0B0C] border-[#26262C] text-[#9A9AA6]"
                  }`}
                >
                  {appSettings.auto_switch_profiles ? "ON" : "OFF"}
                </button>
              </div>
              <div className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[#F2F2F5]">Prefer Onboard Memory</p>
                  <p className="text-xs text-[#8C8C96] mt-0.5">
                    Default newly connected mice to onboard flash memory for cross-OS portability.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void updateAppSetting({ prefer_onboard_memory: !appSettings.prefer_onboard_memory })}
                  className={`h-7 px-3.5 rounded-md font-mono text-[11px] font-semibold border transition-colors ${
                    appSettings.prefer_onboard_memory
                      ? "bg-[#E61919] border-[#E61919] text-[#F2F2F5]"
                      : "bg-[#0B0B0C] border-[#26262C] text-[#9A9AA6]"
                  }`}
                >
                  {appSettings.prefer_onboard_memory ? "ON" : "OFF"}
                </button>
              </div>
              <div className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[#F2F2F5]">DPI Slider Step</p>
                  <p className="text-xs text-[#8C8C96] mt-0.5">
                    Increment granularity for sensor DPI adjustments.
                  </p>
                </div>
                <CustomSelect
                  value={String(appSettings.dpi_step)}
                  options={[
                    { value: "25", label: "25 DPI" },
                    { value: "50", label: "50 DPI" },
                    { value: "100", label: "100 DPI" },
                  ]}
                  onChange={(v) => void updateAppSetting({ dpi_step: Number(v) })}
                  className="w-36"
                />
              </div>
              <div className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[#F2F2F5]">Low Battery Alert Threshold</p>
                  <p className="text-xs text-[#8C8C96] mt-0.5">
                    Warn when wireless Lightspeed devices drop below this charge level.
                  </p>
                </div>
                <CustomSelect
                  value={String(appSettings.low_battery_threshold)}
                  options={[
                    { value: "10", label: "10%" },
                    { value: "15", label: "15%" },
                    { value: "20", label: "20%" },
                    { value: "25", label: "25%" },
                  ]}
                  onChange={(v) => void updateAppSetting({ low_battery_threshold: Number(v) })}
                  className="w-36"
                />
              </div>
              <div className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-[#F2F2F5]">OpenRGB SDK Endpoint</p>
                  <p className="text-xs text-[#8C8C96] mt-0.5">
                    TCP host and port for local or LAN OpenRGB controller sync.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={appSettings.openrgb_host}
                    onChange={(e) => setAppState({ ...appSettings, openrgb_host: e.target.value })}
                    onBlur={() => void updateAppSetting({ openrgb_host: appSettings.openrgb_host })}
                    className="h-9 w-36 px-3 rounded-lg bg-[#0B0B0C] border border-[#26262C] font-mono text-xs text-[#F2F2F5] focus:outline-none focus:border-[#F2F2F5]"
                  />
                  <NumberStepper
                    ariaLabel="OpenRGB Port"
                    value={appSettings.openrgb_port}
                    min={1024}
                    max={65535}
                    step={1}
                    onChange={(port) => void updateAppSetting({ openrgb_port: port })}
                    className="w-32"
                  />
                </div>
              </div>
            </div>

            {/* Cloud Profile Sync (Private GitHub Gist) */}
            <div className="bg-[#111113] border border-[#222226] rounded-xl overflow-hidden divide-y divide-[#222226]">
              <div className="px-4 py-2.5 bg-[#0E0E10] font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
                Cloud Profile Sync (Private GitHub Gist)
              </div>
              <div className="p-4 space-y-4">
                <p className="text-xs text-[#8C8C96] leading-relaxed">
                  Sync profiles, macros, and device configs across machines using your own private GitHub Gist. Your token stays in memory for this session and is never written to disk.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-[#9A9AA6] block mb-1.5">
                      GitHub Token (gist scope)
                    </label>
                    <input
                      type="password"
                      autoComplete="off"
                      spellCheck={false}
                      value={gistToken}
                      onChange={(e) => setGistToken(e.target.value)}
                      placeholder="ghp_... or github_pat_..."
                      className="w-full h-9 px-3 rounded-lg bg-[#0B0B0C] border border-[#26262C] font-mono text-xs text-[#F2F2F5] focus:outline-none focus:border-[#F2F2F5]"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-[#9A9AA6] block mb-1.5">
                      Gist ID (leave blank to create new)
                    </label>
                    <input
                      value={gistId}
                      onChange={(e) => setGistId(e.target.value)}
                      placeholder="a1b2c3d4e5f6..."
                      className="w-full h-9 px-3 rounded-lg bg-[#0B0B0C] border border-[#26262C] font-mono text-xs text-[#F2F2F5] focus:outline-none focus:border-[#F2F2F5]"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={syncingGist || !gistToken.trim()}
                    onClick={async () => {
                      setSyncingGist(true);
                      try {
                        const savedId = await pushCloudGist(gistToken, gistId.trim() || null);
                        setGistId(savedId);
                        notify(`Pushed config to Gist ${savedId.slice(0, 8)}`);
                      } catch (err) {
                        notify(String(err));
                      } finally {
                        setSyncingGist(false);
                      }
                    }}
                    className="h-9 px-4 rounded-lg bg-[#F2F2F5] text-[#0B0B0C] text-xs font-semibold hover:bg-white disabled:opacity-40"
                  >
                    {syncingGist ? "Syncing..." : "Push to Gist"}
                  </button>
                  <button
                    type="button"
                    disabled={syncingGist || !gistId.trim()}
                    onClick={async () => {
                      setSyncingGist(true);
                      try {
                        const msg = await pullCloudGist(gistToken, gistId.trim());
                        await refreshAll();
                        notify(msg);
                      } catch (err) {
                        notify(String(err));
                      } finally {
                        setSyncingGist(false);
                      }
                    }}
                    className="h-9 px-4 rounded-lg border border-[#26262C] bg-[#0B0B0C] hover:border-[#F2F2F5] text-xs font-medium text-[#F2F2F5] disabled:opacity-40"
                  >
                    Pull from Gist
                  </button>
                </div>
              </div>
            </div>

            {/* Runtime Backends & Local AppData Storage */}
            <dl className="bg-[#111113] border border-[#222226] rounded-xl overflow-hidden divide-y divide-[#222226] font-mono text-xs">
              <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <dt className="text-[#86868F]">LOCAL DATA FOLDER (APPDATA)</dt>
                  <dd className="text-[#ECECEF] mt-0.5 truncate">{configDirPath}</dd>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await openConfigFolder();
                    } catch (err) {
                      notify(String(err));
                    }
                  }}
                  className="h-8 px-3 rounded-lg border border-[#26262C] bg-[#0B0B0C] hover:border-[#F2F2F5] text-[11px] text-[#F2F2F5]"
                >
                  Open Folder
                </button>
              </div>
              <div className="p-4 flex items-center justify-between">
                <dt className="text-[#86868F]">HID++ 2.0 (DIRECT USB / HIDAPI)</dt>
                <dd className="text-[#ECECEF]">ONLINE</dd>
              </div>
              <div className="p-4 flex items-center justify-between">
                <dt className="text-[#86868F]">LIBRATBAG / RATBAGD</dt>
                <dd className="text-[#86868F]">
                  {backends?.ratbag.available
                    ? `ONLINE (${backends.ratbag.devices.length} UNITS)`
                    : "LINUX ONLY"}
                </dd>
              </div>
              <div className="p-4 flex items-center justify-between">
                <dt className="text-[#86868F]">PIPEWIRE / EASYEFFECTS</dt>
                <dd className="text-[#86868F]">
                  {backends?.audio.pipewire_available ? "ONLINE" : "LINUX ONLY"}
                </dd>
              </div>
              <div className="p-4 flex items-center justify-between">
                <dt className="text-[#86868F]">
                  OPENRGB SDK ({appSettings.openrgb_host}:{appSettings.openrgb_port})
                </dt>
                <dd className="text-[#86868F]">
                  {backends?.openrgb.connected
                    ? `ONLINE (${backends.openrgb.controller_count} CONTROLLERS)`
                    : "OFFLINE"}
                </dd>
              </div>
            </dl>

            {globalHotkeys.length > 0 && (
              <div className="bg-[#111113] border border-[#222226] rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-[#0E0E10] border-b border-[#222226] flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
                    System-Wide Global Hotkeys (Works In-Game)
                  </span>
                  <span className="font-mono text-[10px] text-[#10B981]">
                    {globalHotkeys.some((h) => h.active) ? "REGISTERED" : "WINDOWS ONLY"}
                  </span>
                </div>
                <div className="divide-y divide-[#1E1E24]">
                  {globalHotkeys.map((hk) => (
                    <div key={hk.id} className="px-4 py-3 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-medium text-[#F2F2F5]">{hk.description}</p>
                        <p className="font-mono text-[10px] text-[#8C8C96] mt-0.5">{hk.action}</p>
                      </div>
                      <kbd className="px-2.5 py-1 rounded-md bg-[#0B0B0C] border border-[#26262C] font-mono text-[11px] text-[#F2F2F5]">
                        {hk.shortcut}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-11 right-5 z-40 flex flex-col gap-2 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto animate-toast-in px-3.5 py-2 rounded-lg bg-[#141418] border border-[#32323A] shadow-xl flex items-center gap-2.5 text-xs text-[#F2F2F5] max-w-sm"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#E61919] shrink-0" />
              <span className="truncate">{t.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Keyboard Shortcuts Cheat Sheet */}
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#111113] border border-[#32323A] rounded-xl overflow-hidden shadow-2xl animate-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#222226] flex items-center justify-between">
              <span className="font-mono text-xs uppercase tracking-[0.08em] text-[#F2F2F5] font-semibold">
                Keyboard Shortcuts
              </span>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="font-mono text-xs text-[#8C8C96] hover:text-[#F2F2F5]"
              >
                ESC
              </button>
            </div>
            <div className="p-5 space-y-2.5 font-mono text-xs">
              {[
                ["Ctrl+K", "Open Command Palette"],
                ["Ctrl+1..8", "Switch primary tabs"],
                ["Ctrl+Z", "Undo last mouse hardware change"],
                ["Shift+?", "Toggle this shortcuts panel"],
                ["Double-click header", "Maximize or restore window"],
                ["ESC", "Close modal or leave device studio"],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between gap-4">
                  <span className="text-[#9A9AA6]">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-[#0B0B0C] border border-[#26262C] text-[#F2F2F5]">
                    {k}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Telemetry Status Strip */}
      <footer className="h-8 shrink-0 border-t border-[#222226] bg-[#0E0E10] px-5 flex items-center justify-between font-mono text-[11px] tracking-[0.04em] text-[#8C8C96]">
        <span className="flex items-center gap-2 text-[#D4D4DC]">
          <span className="inline-block w-1.5 h-1.5 bg-[#E61919]" />
          {statusLine}
        </span>
        <div className="flex items-center gap-4 tabular">
          {lowBatteryDevices.length > 0 && (
            <span className="text-[#E61919] font-semibold">
              LOW BATTERY: {lowBatteryDevices[0].name} ({lowBatteryDevices[0].battery_percent}%)
            </span>
          )}
          <button
            type="button"
            onClick={() => setShortcutsOpen((o) => !o)}
            className="text-[#8C8C96] hover:text-[#F2F2F5] inline-flex items-center gap-1"
            title="Keyboard Shortcuts (Shift+?)"
          >
            <IconKeyboard className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="text-[#8C8C96] hover:text-[#F2F2F5]"
            title="Open Command Palette"
          >
            Ctrl+K
          </button>
          {updateInfo?.update_available && (
            <button
              type="button"
              disabled={installingUpdate}
              onClick={() => void handleInstallUpdate()}
              className="text-[#E61919] hover:underline font-semibold"
            >
              {installingUpdate
                ? `Installing ${updateProgress?.percent ?? 0}%`
                : `Install v${updateInfo.latest_version}`}
            </button>
          )}
          <span>Tactile v{updateInfo?.current_version || liveVersion} · GPL-3.0</span>
        </div>
      </footer>
    </div>
  );
}
