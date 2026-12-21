import React, { useEffect, useMemo, useRef, useState } from "react";
import type { DeviceConfig, DeviceSummary, MacroRecord, OsMouseSettings } from "../types";
import { resolveDeviceImage } from "./HardwareStage";
import {
  IconArrowLeft,
  IconBan,
  IconCrosshair,
  IconLed,
  IconLock,
  IconOnboardChip,
  IconPlus,
  IconReset,
  IconUndo,
} from "./Icons";

type StudioTab = "sensitivity" | "assignments" | "lighting" | "settings";
type CommandCategory = "commands" | "macros" | "system";

interface MouseStudioProps {
  device: DeviceSummary;
  config: DeviceConfig;
  macros: MacroRecord[];
  osMouse: OsMouseSettings | null;
  canUndo: boolean;
  dpiStep: number;
  sniperDpi: number;
  sniperActive: boolean;
  onBack: () => void;
  onUndo: () => void;
  onFactoryReset: () => void;
  onLock800: () => void;
  onDisableDpiButtons: () => void;
  onDpiStagesChange: (stages: number[], activeStage: number) => void;
  onPollingRate: (hz: number) => void;
  onButtonAction: (buttonId: number, action: string) => void;
  onOnboardToggle: (enabled: boolean, slot: number) => void;
  onRgbUpdate: (enabled: boolean, mode: string, color: string, brightness: number) => void;
  onSensorTuning: (patch: {
    lod_mm?: number;
    debounce_ms?: number;
    motion_sync?: boolean;
    angle_snapping?: boolean;
    ripple_control?: boolean;
  }) => void;
  onUpdateOsMouse: (accel: boolean, speed: number) => void;
  onSniperDpiChange: (dpi: number) => void;
  onToggleSniperTest: () => void;
}

const PRO_RATES = [125, 250, 500, 1000, 2000, 4000, 8000];
const CORE_RATES = [1000, 500, 250, 125];
const SWATCHES = ["#E61919", "#0099FF", "#FFFFFF", "#F59E0B", "#10B981", "#A855F7"];

const BASE_COMMANDS: { value: string; label: string; group: CommandCategory; desc: string }[] = [
  { value: "left_click", label: "Primary Click", group: "commands", desc: "Standard left mouse click" },
  { value: "right_click", label: "Secondary Click", group: "commands", desc: "Standard right mouse click" },
  { value: "middle_click", label: "Middle Click", group: "commands", desc: "Wheel click / open tab" },
  { value: "back", label: "Back", group: "commands", desc: "Browser & game mouse 4" },
  { value: "forward", label: "Forward", group: "commands", desc: "Browser & game mouse 5" },
  { value: "scroll_left", label: "Scroll Left", group: "commands", desc: "Tilt wheel left" },
  { value: "scroll_right", label: "Scroll Right", group: "commands", desc: "Tilt wheel right" },
  { value: "disabled", label: "Disabled", group: "system", desc: "Block hardware button input" },
  { value: "dpi_shift", label: "DPI Shift", group: "system", desc: "Hold for sniper DPI speed" },
  { value: "dpi_up", label: "DPI Up", group: "system", desc: "Step to next DPI stage" },
  { value: "dpi_down", label: "DPI Down", group: "system", desc: "Step to previous DPI stage" },
  { value: "profile_cycle", label: "Profile Cycle", group: "system", desc: "Switch onboard memory slot" },
];

interface CalloutDef {
  id: number;
  side: "left" | "right" | "top";
  dotX: number;
  dotY: number;
  labelX: number;
  labelY: number;
}

// Dot coordinates are percentages of the mouse render's visible content box (not the stage), so they follow the image.
const VIEW1_CALLOUTS: CalloutDef[] = [
  { id: 0, side: "left", dotX: 38.6, dotY: 15.4, labelX: 6, labelY: 20 },
  { id: 7, side: "left", dotX: 23.6, dotY: 21.2, labelX: 6, labelY: 33 },
  { id: 6, side: "left", dotX: 23.2, dotY: 30.5, labelX: 6, labelY: 46 },
  { id: 9, side: "left", dotX: 50, dotY: 25.5, labelX: 6, labelY: 59 },
  { id: 2, side: "top", dotX: 56.8, dotY: 25.7, labelX: 50, labelY: 7 },
  { id: 1, side: "right", dotX: 78.2, dotY: 15.4, labelX: 94, labelY: 20 },
  { id: 10, side: "right", dotX: 64.1, dotY: 25.5, labelX: 94, labelY: 38 },
  { id: 8, side: "right", dotX: 59.1, dotY: 46.7, labelX: 94, labelY: 56 },
];

const VIEW2_CALLOUTS: CalloutDef[] = [
  { id: 5, side: "left", dotX: 26, dotY: 45, labelX: 8, labelY: 32 },
  { id: 4, side: "left", dotX: 51, dotY: 51, labelX: 8, labelY: 48 },
  { id: 3, side: "left", dotX: 60, dotY: 66, labelX: 8, labelY: 64 },
];

const STAGE_W = 680;
const STAGE_H = 460;
const IMG_H = 340;

interface ContentBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Finds the visible (non-transparent) bounds of a device render as fractions of the image.
function measureContentBox(img: HTMLImageElement): ContentBox {
  const full: ContentBox = { x: 0, y: 0, w: 1, h: 1 };
  try {
    const scale = Math.min(1, 160 / Math.max(img.naturalWidth, img.naturalHeight, 1));
    const cw = Math.max(1, Math.round(img.naturalWidth * scale));
    const ch = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return full;
    ctx.drawImage(img, 0, 0, cw, ch);
    const data = ctx.getImageData(0, 0, cw, ch).data;
    let minX = cw, minY = ch, maxX = -1, maxY = -1;
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        if (data[(y * cw + x) * 4 + 3] > 28) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return full;
    const box = {
      x: minX / cw,
      y: minY / ch,
      w: (maxX - minX + 1) / cw,
      h: (maxY - minY + 1) / ch,
    };
    // A box covering nearly everything means the image has no transparency to measure.
    return box.w * box.h > 0.97 ? full : box;
  } catch {
    return full;
  }
}

// Non-linear G HUB scale: 100..4000 takes 70% of track width so esports DPIs (400/800/1600/3200) have crisp spacing
function dpiToPct(dpi: number): number {
  const c = Math.max(100, Math.min(25600, dpi));
  if (c <= 4000) return ((c - 100) / 3900) * 70;
  return 70 + ((c - 4000) / 21600) * 30;
}

function pctToDpi(pct: number, step: number): number {
  const p = Math.max(0, Math.min(100, pct));
  const raw = p <= 70 ? 100 + (p / 70) * 3900 : 4000 + ((p - 70) / 30) * 21600;
  const s = Math.max(50, step || 50);
  return Math.max(100, Math.min(25600, Math.round(raw / s) * s));
}

function formatActionName(action: string, macros: MacroRecord[]): string {
  if (action.startsWith("macro:")) {
    const id = action.slice(6);
    return macros.find((m) => m.id === id)?.name ?? "Macro";
  }
  return BASE_COMMANDS.find((c) => c.value === action)?.label ?? action.toUpperCase();
}

export const MouseStudio: React.FC<MouseStudioProps> = ({
  device,
  config,
  macros,
  osMouse,
  canUndo,
  dpiStep,
  sniperDpi,
  sniperActive,
  onBack,
  onUndo,
  onFactoryReset,
  onLock800,
  onDisableDpiButtons,
  onDpiStagesChange,
  onPollingRate,
  onButtonAction,
  onOnboardToggle,
  onRgbUpdate,
  onSensorTuning,
  onUpdateOsMouse,
  onSniperDpiChange,
  onToggleSniperTest,
}) => {
  const [tab, setTab] = useState<StudioTab>("sensitivity");
  const [viewAngle, setViewAngle] = useState<"top" | "side">("top");
  const [selectedBtnId, setSelectedBtnId] = useState<number>(7);
  const [cmdCat, setCmdCat] = useState<CommandCategory>("commands");
  const [cmdSearch, setCmdSearch] = useState("");
  const [editingStageIdx, setEditingStageIdx] = useState<number | null>(null);
  const [editingDpiText, setEditingDpiText] = useState("");
  const [showHighHz, setShowHighHz] = useState(config.polling_rate > 1000);
  const [draftDpi, setDraftDpi] = useState<number | null>(null);
  const [draftDebounce, setDraftDebounce] = useState<number | null>(null);
  const [draftOsSpeed, setDraftOsSpeed] = useState<number | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [rulerDraft, setRulerDraftState] = useState<{ idx: number; dpi: number } | null>(null);
  const rulerDraftRef = useRef<{ idx: number; dpi: number } | null>(null);
  const wheelTimer = useRef<number | undefined>(undefined);
  const dragIdx = useRef<number | null>(null);
  const latest = useRef({ config, dpiStep, onDpiStagesChange });
  latest.current = { config, dpiStep, onDpiStagesChange };

  const setRulerDraft = (d: { idx: number; dpi: number } | null) => {
    rulerDraftRef.current = d;
    setRulerDraftState(d);
  };

  // Writes the in-progress ruler value to hardware once the user stops scrolling or releases a drag.
  const commitRuler = () => {
    window.clearTimeout(wheelTimer.current);
    const d = rulerDraftRef.current;
    if (!d) return;
    setRulerDraft(null);
    const { config: c, onDpiStagesChange: cb } = latest.current;
    if (d.idx < 0 || d.idx >= c.dpi_stages.length) return;
    const next = [...c.dpi_stages];
    next[d.idx] = d.dpi;
    cb(next, d.idx);
  };

  const nudgeDpi = (delta: number, idx?: number) => {
    const { config: c } = latest.current;
    const target = idx ?? rulerDraftRef.current?.idx ?? c.active_stage;
    const base = rulerDraftRef.current?.idx === target ? rulerDraftRef.current.dpi : c.dpi_stages[target] ?? 800;
    const next = Math.max(100, Math.min(25600, base + delta));
    setRulerDraft({ idx: target, dpi: next });
    window.clearTimeout(wheelTimer.current);
    wheelTimer.current = window.setTimeout(commitRuler, 260);
  };

  // Native non-passive listener so the mouse wheel changes DPI instead of scrolling the page.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement | null)?.closest("input,textarea")) return;
      e.preventDefault();
      if (e.deltaY === 0) return;
      const step = Math.max(50, latest.current.dpiStep || 50) * (e.shiftKey ? 10 : 1);
      nudgeDpi(e.deltaY < 0 ? step : -step);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      window.clearTimeout(wheelTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const imgSrc =
    device.custom_image ||
    resolveDeviceImage(device.product_id, viewAngle, device.vendor_id, "mouse", device.name);

  const selectedBtn = config.buttons.find((b) => b.id === selectedBtnId) ?? config.buttons[0] ?? null;

  const filteredCommands = useMemo(() => {
    const q = cmdSearch.trim().toLowerCase();
    const macroItems = macros.map((m) => ({
      value: `macro:${m.id}`,
      label: m.name,
      group: "macros" as CommandCategory,
      desc: `${m.steps.length} steps · ${m.mode}`,
    }));
    const pool = cmdCat === "macros" ? macroItems : BASE_COMMANDS.filter((c) => c.group === cmdCat);
    if (!q) return pool;
    return [...BASE_COMMANDS, ...macroItems].filter(
      (c) => c.label.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q)
    );
  }, [cmdCat, cmdSearch, macros]);

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!trackRef.current || config.dpi_stages.length >= 5) return;
    const rect = trackRef.current.getBoundingClientRect();
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    const dpi = pctToDpi(pct, dpiStep);
    if (config.dpi_stages.includes(dpi)) return;
    const next = [...config.dpi_stages, dpi].sort((a, b) => a - b);
    const activeIdx = next.indexOf(dpi);
    onDpiStagesChange(next, activeIdx);
  };

  const commitManualDpi = (idx: number) => {
    const parsed = parseInt(editingDpiText, 10);
    setEditingStageIdx(null);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(100, Math.min(25600, Math.round(parsed / 50) * 50));
    const next = [...config.dpi_stages];
    next[idx] = clamped;
    onDpiStagesChange(next, idx);
  };

  const callouts = viewAngle === "top" ? VIEW1_CALLOUTS : VIEW2_CALLOUTS;

  const [imgMeta, setImgMeta] = useState<{ src: string; nw: number; nh: number; box: ContentBox } | null>(null);
  const stageGeo = useMemo(() => {
    if (!imgMeta || imgMeta.src !== imgSrc) return null;
    const iw = (IMG_H * imgMeta.nw) / imgMeta.nh;
    const left = (STAGE_W - iw) / 2;
    const top = (STAGE_H - IMG_H) / 2;
    const b = imgMeta.box;
    return {
      dot: (c: CalloutDef) => ({
        x: left + (b.x + (c.dotX / 100) * b.w) * iw,
        y: top + (b.y + (c.dotY / 100) * b.h) * IMG_H,
      }),
    };
  }, [imgMeta, imgSrc]);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[var(--bg-root)] animate-view-in">
      {/* Studio Top Bar (G HUB style) */}
      <div className="h-14 shrink-0 px-6 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4 bg-[var(--bg-root)]">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="h-8 w-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--fg-primary)] text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] flex items-center justify-center transition-colors active:scale-95"
            title="Back to Devices"
          >
            <IconArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold tracking-[-0.02em] uppercase text-[var(--fg-primary)] truncate">
              {device.name}
            </h1>
            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--fg-muted)] tabular">
              {device.vendor_id.toString(16).toUpperCase().padStart(4, "0")}:
              {device.product_id.toString(16).toUpperCase().padStart(4, "0")} · {device.backend} ·{" "}
              {config.onboard_mode ? `ONBOARD SLOT 0${config.onboard_slot}` : "HOST MODE"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canUndo && (
            <button
              type="button"
              onClick={onUndo}
              title="Undo last change (Ctrl+Z)"
              className="h-8 px-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--fg-primary)] font-mono text-[11px] text-[var(--fg-primary)] inline-flex items-center gap-1.5"
            >
              <IconUndo className="w-3.5 h-3.5" />
              Undo
            </button>
          )}
          <button
            type="button"
            onClick={onLock800}
            className="h-8 px-3.5 rounded-lg bg-[var(--fg-primary)] text-[#060607] hover:bg-white text-xs font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition-transform"
          >
            <IconLock className="w-3.5 h-3.5" />
            Lock 800 DPI
          </button>
          <button
            type="button"
            onClick={onDisableDpiButtons}
            className="h-8 px-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--accent)] text-xs font-medium text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] inline-flex items-center gap-1.5"
          >
            <IconBan className="w-3.5 h-3.5" />
            Kill DPI Keys
          </button>
        </div>
      </div>

      {/* Main Split Body: Left Icon Rail + Floating Control Panel + Pure Obsidian Stage */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left 52px Vertical Icon Rail (G HUB Signature) */}
        <aside className="w-[54px] shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] py-4 flex flex-col items-center justify-between">
          <div className="flex flex-col items-center gap-2">
            {(
              [
                ["sensitivity", "Sensitivity (DPI)", IconCrosshair],
                ["assignments", "Assignments", IconPlus],
                ["lighting", "Lighting", IconLed],
              ] as const
            ).map(([id, label, Icon]) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  title={label}
                  onClick={() => setTab(id)}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-150 ${
                    active
                      ? "accent-bg shadow-lg"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--bg-elevated)]"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            title="Device Settings & Onboard Memory"
            onClick={() => setTab("settings")}
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-150 ${
              tab === "settings"
                ? "accent-bg shadow-lg"
                : "text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--bg-elevated)]"
            }`}
          >
            <IconOnboardChip className="w-4 h-4" />
          </button>
        </aside>

        {/* SENSITIVITY (DPI) VIEW — 1:1 G HUB HORIZONTAL RULER */}
        {tab === "sensitivity" && (
          <div className="flex-1 flex min-h-0 overflow-hidden">
            {/* Floating Left Control Sidebar */}
            <div className="w-[300px] shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-panel)] p-5 overflow-y-auto flex flex-col justify-between gap-6">
              <div className="space-y-6">
                <div>
                  <h2 className="text-base font-semibold text-[var(--fg-primary)]">Sensitivity (DPI)</h2>
                  <p className="text-xs text-[var(--fg-muted)] mt-1 leading-relaxed">
                    Click any stage below or click the ruler to add a new DPI speed (up to 5).
                  </p>
                </div>

                {/* G HUB Underline DPI List */}
                <div className="space-y-2">
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--fg-muted)]">
                    DPI Speeds
                  </p>
                  <div className="flex flex-wrap items-center gap-3.5">
                    {config.dpi_stages.map((stageDpi, idx) => {
                      const dpi = rulerDraft?.idx === idx ? rulerDraft.dpi : stageDpi;
                      const active = config.active_stage === idx || rulerDraft?.idx === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => onDpiStagesChange(config.dpi_stages, idx)}
                          className={`pb-1 font-mono text-sm tabular border-b-2 transition-colors ${
                            active
                              ? "text-[var(--fg-primary)] font-semibold accent-border"
                              : "text-[var(--fg-muted)] border-transparent hover:text-[var(--fg-primary)]"
                          }`}
                        >
                          {dpi}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Report Rate Radio Dots */}
                <div className="space-y-3 pt-4 border-t border-[var(--border-hairline)]">
                  <div className="flex items-center justify-between">
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--fg-muted)]">
                      Report Rate (Per Second)
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowHighHz((v) => !v)}
                      className="font-mono text-[10px] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]"
                    >
                      {showHighHz ? "1K Max" : "2K–8K"}
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {(showHighHz ? PRO_RATES : CORE_RATES).map((rate) => {
                      const active = config.polling_rate === rate;
                      return (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => onPollingRate(rate)}
                          className="flex flex-col items-center gap-1.5 py-1.5 rounded-lg hover:bg-[var(--bg-elevated)] transition-colors"
                        >
                          <span
                            className={`font-mono text-[11px] tabular ${
                              active ? "text-[var(--fg-primary)] font-semibold" : "text-[var(--fg-muted)]"
                            }`}
                          >
                            {rate >= 1000 && showHighHz ? `${rate / 1000}K` : rate}
                          </span>
                          <span
                            className={`w-3 h-3 rounded-full border-2 flex items-center justify-center ${
                              active ? "border-[var(--fg-primary)]" : "border-[#4A4A56]"
                            }`}
                          >
                            {active && <span className="w-1.5 h-1.5 rounded-full bg-[var(--fg-primary)]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Optical Sensor Registers */}
                <div className="space-y-3.5 pt-4 border-t border-[var(--border-hairline)]">
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--fg-muted)]">
                    Optical Sensor Tuning
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--fg-secondary)]">Lift-Off Distance</span>
                    <div className="flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-root)] p-0.5">
                      {[1, 2].map((mm) => (
                        <button
                          key={mm}
                          type="button"
                          onClick={() => onSensorTuning({ lod_mm: mm })}
                          className={`h-6 px-2.5 rounded font-mono text-[10px] ${
                            (config.lod_mm ?? 1) === mm
                              ? "bg-[var(--fg-primary)] text-[#060607] font-semibold"
                              : "text-[var(--fg-muted)]"
                          }`}
                        >
                          {mm}mm
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--fg-secondary)]">Click Debounce</span>
                      <span className="font-mono text-[11px] tabular text-[var(--fg-primary)]">
                        {draftDebounce ?? config.debounce_ms ?? 4} ms
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={16}
                      step={1}
                      value={draftDebounce ?? config.debounce_ms ?? 4}
                      onChange={(e) => setDraftDebounce(Number(e.target.value))}
                      onPointerUp={(e) => {
                        const v = Number((e.target as HTMLInputElement).value);
                        setDraftDebounce(null);
                        onSensorTuning({ debounce_ms: v });
                      }}
                      onKeyUp={(e) => {
                        const v = Number((e.target as HTMLInputElement).value);
                        setDraftDebounce(null);
                        onSensorTuning({ debounce_ms: v });
                      }}
                      className="hw-slider"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ["motion_sync", "Motion Sync", config.motion_sync ?? false],
                        ["angle_snapping", "Angle Snap", config.angle_snapping ?? false],
                        ["ripple_control", "Ripple", config.ripple_control ?? false],
                      ] as const
                    ).map(([k, label, on]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => onSensorTuning({ [k]: !on })}
                        className={`h-7 rounded-md font-mono text-[10px] border transition-colors ${
                          on
                            ? "accent-border bg-[var(--accent-soft)] text-[var(--fg-primary)] font-semibold"
                            : "border-[var(--border-hairline)] bg-[var(--bg-root)] text-[var(--fg-muted)]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* OS Raw Pointer Control */}
                {osMouse?.supported && (
                  <div className="space-y-2.5 pt-4 border-t border-[var(--border-hairline)]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[var(--fg-secondary)]">OS Pointer Accel</span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateOsMouse(!osMouse.enhance_pointer_precision, osMouse.pointer_speed)
                        }
                        className={`h-6 px-2.5 rounded font-mono text-[10px] font-semibold border ${
                          osMouse.enhance_pointer_precision
                            ? "accent-border bg-[var(--accent-soft)] text-[var(--fg-primary)]"
                            : "border-[#10B981]/50 bg-[#0B1914] text-[#10B981]"
                        }`}
                      >
                        {osMouse.enhance_pointer_precision ? "ON" : "RAW 1:1"}
                      </button>
                    </div>
                    <div className="flex items-center justify-between font-mono text-[10px] text-[var(--fg-muted)] tabular">
                      <span>OS Speed</span>
                      <span>
                        {draftOsSpeed ?? osMouse.pointer_speed}/20{" "}
                        {(draftOsSpeed ?? osMouse.pointer_speed) === 10 ? "(6/11)" : ""}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={20}
                      step={1}
                      value={draftOsSpeed ?? osMouse.pointer_speed}
                      onChange={(e) => setDraftOsSpeed(Number(e.target.value))}
                      onPointerUp={(e) => {
                        const v = Number((e.target as HTMLInputElement).value);
                        setDraftOsSpeed(null);
                        onUpdateOsMouse(osMouse.enhance_pointer_precision, v);
                      }}
                      onKeyUp={(e) => {
                        const v = Number((e.target as HTMLInputElement).value);
                        setDraftOsSpeed(null);
                        onUpdateOsMouse(osMouse.enhance_pointer_precision, v);
                      }}
                      className="hw-slider"
                    />
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onFactoryReset}
                className="w-full h-9 rounded-lg bg-[var(--bg-elevated)] hover:bg-[#24242C] border border-[var(--border-hairline)] font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] inline-flex items-center justify-center gap-2 transition-colors"
              >
                <IconReset className="w-3.5 h-3.5" />
                Restore Default Settings
              </button>
            </div>

            {/* Right Pure Obsidian Horizontal DPI Ruler Stage */}
            <div className="flex-1 flex flex-col items-center justify-center p-10 overflow-y-auto">
              <div className="w-full max-w-3xl space-y-10">
                <div className="text-center space-y-2">
                  <h2 className="text-lg font-semibold uppercase tracking-[0.08em] text-[var(--fg-primary)]">
                    DPI Speeds
                  </h2>
                  <div className="inline-flex items-center gap-2 font-mono text-[11px] text-[#F59E0B]">
                    <span className="inline-block w-2.5 h-2.5 rotate-45 bg-[#F59E0B]" />
                    <span>DPI SHIFT SPEED ({sniperDpi} DPI)</span>
                  </div>
                  <p className="text-xs text-[var(--fg-muted)]">
                    Scroll over the ruler to change the active stage (hold Shift for 10x steps). Drag a knob, click a number to type a value, or click the track to add a stage.
                  </p>
                </div>

                {/* Interactive Horizontal Multi-Stage DPI Track */}
                <div ref={stageRef} className="dpi-stage pt-16 pb-12 px-6 select-none rounded-2xl">
                  <div
                    ref={trackRef}
                    onClick={handleTrackClick}
                    className="dpi-track relative h-2 w-full rounded-full cursor-crosshair"
                  >
                    <div
                      className="dpi-fill absolute inset-y-0 left-0 rounded-full pointer-events-none"
                      style={{
                        width: `${dpiToPct(
                          rulerDraft?.idx === config.active_stage
                            ? rulerDraft.dpi
                            : config.dpi_stages[config.active_stage] ?? 800
                        )}%`,
                      }}
                    />
                    {/* Tick marks */}
                    {[100, 1000, 2000, 3000, 4000, 14800, 25600].map((tick) => (
                      <div
                        key={tick}
                        style={{ left: `${dpiToPct(tick)}%` }}
                        className="absolute top-0 -translate-x-1/2 flex flex-col items-center pointer-events-none"
                      >
                        <span className="w-px h-3 -mt-0.5 bg-[#3A3A46]" />
                        <span className="mt-4 font-mono text-[10px] text-[var(--fg-muted)] tabular">
                          {tick}
                        </span>
                      </div>
                    ))}

                    {/* Stage Dots & Floating Editable Numbers */}
                    {config.dpi_stages.map((stageDpi, idx) => {
                      const dpi = rulerDraft?.idx === idx ? rulerDraft.dpi : stageDpi;
                      const active = config.active_stage === idx || rulerDraft?.idx === idx;
                      const pct = dpiToPct(dpi);
                      return (
                        <div
                          key={idx}
                          style={{ left: `${pct}%` }}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10"
                        >
                          <div className="absolute -top-10 flex items-center gap-1">
                            {editingStageIdx === idx ? (
                              <input
                                autoFocus
                                type="number"
                                value={editingDpiText}
                                onChange={(e) => setEditingDpiText(e.target.value)}
                                onBlur={() => commitManualDpi(idx)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") commitManualDpi(idx);
                                  if (e.key === "Escape") setEditingStageIdx(null);
                                }}
                                className="w-16 h-6 px-1.5 rounded bg-[var(--bg-elevated)] border accent-border font-mono text-xs text-center text-[var(--fg-primary)] outline-none"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStageIdx(idx);
                                  setEditingDpiText(String(dpi));
                                }}
                                title="Click to type exact DPI"
                                className={`font-mono text-sm font-semibold tabular px-1.5 py-0.5 rounded transition-colors ${
                                  active
                                    ? "text-[#F59E0B] border-b-2 border-[#F59E0B]"
                                    : "text-[var(--fg-primary)] hover:text-[#F59E0B]"
                                }`}
                              >
                                {dpi}
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            title={`${dpi} DPI. Drag, scroll, or use arrow keys to adjust`}
                            aria-label={`DPI stage ${idx + 1}: ${dpi}`}
                            onPointerDown={(e) => {
                              if (e.button !== 0) return;
                              e.currentTarget.setPointerCapture(e.pointerId);
                              dragIdx.current = idx;
                              setRulerDraft({ idx, dpi: stageDpi });
                            }}
                            onPointerMove={(e) => {
                              if (dragIdx.current !== idx || !trackRef.current) return;
                              const rect = trackRef.current.getBoundingClientRect();
                              const pct = ((e.clientX - rect.left) / rect.width) * 100;
                              setRulerDraft({ idx, dpi: pctToDpi(pct, dpiStep) });
                            }}
                            onPointerUp={() => {
                              if (dragIdx.current !== idx) return;
                              dragIdx.current = null;
                              commitRuler();
                            }}
                            onPointerCancel={() => {
                              dragIdx.current = null;
                              setRulerDraft(null);
                            }}
                            onKeyDown={(e) => {
                              const step = Math.max(50, dpiStep || 50) * (e.shiftKey ? 10 : 1);
                              if (e.key === "ArrowRight" || e.key === "ArrowUp") {
                                e.preventDefault();
                                nudgeDpi(step, idx);
                              } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
                                e.preventDefault();
                                nudgeDpi(-step, idx);
                              } else if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                onDpiStagesChange(config.dpi_stages, idx);
                              }
                            }}
                            className={`dpi-knob touch-none cursor-grab active:cursor-grabbing ${
                              active ? "dpi-knob-active rotate-45" : "rounded-full"
                            }`}
                          />

                          {config.dpi_stages.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const next = config.dpi_stages.filter((_, i) => i !== idx);
                                const nextActive =
                                  idx < config.active_stage
                                    ? Math.max(0, config.active_stage - 1)
                                    : Math.min(config.active_stage, next.length - 1);
                                onDpiStagesChange(next, nextActive);
                              }}
                              className="absolute top-6 font-mono text-[9px] text-[var(--fg-muted)] hover:text-[#E61919]"
                            >
                              REMOVE
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Fine-tune slider for active stage + Sniper Shift */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
                  <div className="p-4 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--fg-muted)]">
                        Active Stage Fine Tune
                      </span>
                      <span className="font-mono text-sm font-semibold tabular text-[var(--fg-primary)]">
                        {draftDpi ?? config.dpi_stages[config.active_stage] ?? 800} DPI
                      </span>
                    </div>
                    <input
                      type="range"
                      min={100}
                      max={Math.max(6400, config.dpi_stages[config.active_stage] ?? 800)}
                      step={dpiStep || 50}
                      value={draftDpi ?? config.dpi_stages[config.active_stage] ?? 800}
                      onChange={(e) => setDraftDpi(Number(e.target.value))}
                      onPointerUp={(e) => {
                        const val = Number((e.target as HTMLInputElement).value);
                        setDraftDpi(null);
                        const next = [...config.dpi_stages];
                        next[config.active_stage] = val;
                        onDpiStagesChange(next, config.active_stage);
                      }}
                      onKeyUp={(e) => {
                        const val = Number((e.target as HTMLInputElement).value);
                        setDraftDpi(null);
                        const next = [...config.dpi_stages];
                        next[config.active_stage] = val;
                        onDpiStagesChange(next, config.active_stage);
                      }}
                      className="hw-slider"
                    />
                  </div>

                  <div className="p-4 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#F59E0B]">
                        Sniper DPI Shift Target
                      </span>
                      <button
                        type="button"
                        onClick={onToggleSniperTest}
                        className={`h-6 px-2.5 rounded font-mono text-[10px] font-semibold border ${
                          sniperActive
                            ? "bg-[#F59E0B] border-[#F59E0B] text-[#060607]"
                            : "bg-[var(--bg-root)] border-[var(--border-hairline)] text-[var(--fg-primary)]"
                        }`}
                      >
                        {sniperActive ? `ACTIVE (${sniperDpi})` : `TEST ${sniperDpi} DPI`}
                      </button>
                    </div>
                    <input
                      type="range"
                      min={200}
                      max={1600}
                      step={50}
                      value={sniperDpi}
                      onChange={(e) => onSniperDpiChange(Number(e.target.value))}
                      className="hw-slider"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ASSIGNMENTS VIEW — 1:1 G HUB CALLOUT LINES + SEARCHABLE COMMANDS */}
        {tab === "assignments" && (
          <div className="flex-1 flex min-h-0 overflow-hidden">
            {/* Searchable Left Commands Drawer */}
            <div className="w-[300px] shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-panel)] p-5 flex flex-col gap-4 overflow-hidden">
              <div>
                <h2 className="text-base font-semibold text-[var(--fg-primary)]">Assignments</h2>
                <p className="text-xs text-[var(--fg-muted)] mt-1">
                  Select a button on the mouse, then click a command below to assign it.
                </p>
              </div>

              <div className="flex items-center gap-4 border-b border-[var(--border-hairline)] pb-2">
                {(
                  [
                    ["commands", "COMMANDS"],
                    ["system", "SYSTEM"],
                    ["macros", "MACROS"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setCmdCat(k)}
                    className={`font-mono text-[11px] pb-1 border-b-2 transition-colors ${
                      cmdCat === k
                        ? "text-[var(--fg-primary)] font-semibold accent-border"
                        : "text-[var(--fg-muted)] border-transparent hover:text-[var(--fg-primary)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <input
                value={cmdSearch}
                onChange={(e) => setCmdSearch(e.target.value)}
                placeholder="Search for a command..."
                className="h-9 px-3 rounded-lg bg-[var(--bg-root)] border border-[var(--border-hairline)] text-xs text-[var(--fg-primary)] focus:outline-none focus:border-[var(--fg-primary)]"
              />

              {selectedBtn && (
                <div className="px-3 py-2 rounded-lg bg-[var(--bg-root)] border border-[var(--border-hairline)] flex items-center justify-between text-xs">
                  <span className="text-[var(--fg-muted)]">Target:</span>
                  <span className="font-semibold text-[var(--fg-primary)]">{selectedBtn.label}</span>
                </div>
              )}

              <div className="flex-1 overflow-y-auto flex flex-col gap-1 pr-1">
                {filteredCommands.map((cmd) => {
                  const isAssigned = selectedBtn?.action === cmd.value;
                  return (
                    <button
                      key={cmd.value}
                      type="button"
                      disabled={!selectedBtn}
                      onClick={() => selectedBtn && onButtonAction(selectedBtn.id, cmd.value)}
                      className={`w-full py-2.5 px-2.5 text-left rounded-lg flex items-center justify-between gap-2 transition-colors ${
                        isAssigned
                          ? "bg-[var(--accent-soft)] text-[var(--fg-primary)]"
                          : "hover:bg-[var(--bg-elevated)] text-[var(--fg-secondary)] hover:text-[var(--fg-primary)]"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{cmd.label}</p>
                        <p className="text-[10px] text-[var(--fg-muted)] truncate">{cmd.desc}</p>
                      </div>
                      {isAssigned && (
                        <span className="font-mono text-[9px] uppercase accent-text font-semibold shrink-0">
                          ACTIVE
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Pure Black Stage with Crisp G HUB Callout Lines */}
            <div className="flex-1 flex flex-col items-center justify-center p-6 relative overflow-hidden">
              <div
                className="relative shrink-0 max-w-full"
                style={{ width: STAGE_W, height: STAGE_H }}
              >
                <div className="absolute inset-0 flex items-center justify-center">
                  {imgSrc && (
                    <img
                      key={imgSrc}
                      src={imgSrc}
                      alt={device.name}
                      draggable={false}
                      onLoad={(e) => {
                        const el = e.currentTarget;
                        setImgMeta({
                          src: imgSrc,
                          nw: el.naturalWidth || 1,
                          nh: el.naturalHeight || 1,
                          box: measureContentBox(el),
                        });
                      }}
                      style={{ height: IMG_H }}
                      className="hero-render relative z-[1] w-auto object-contain select-none pointer-events-none"
                    />
                  )}
                  <div className="hero-floor" aria-hidden />
                </div>

                {stageGeo && (
                  <>
                    {/* Leader lines drawn in real pixels so they land on the mapped buttons */}
                    <svg
                      width={STAGE_W}
                      height={STAGE_H}
                      viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
                      className="absolute inset-0 pointer-events-none"
                    >
                      {callouts.map((c) => {
                        const mapping = config.buttons.find((b) => b.id === c.id);
                        if (!mapping) return null;
                        const p = stageGeo.dot(c);
                        const ly = (c.labelY / 100) * STAGE_H;
                        const lx = c.side === "top" ? p.x : (c.labelX / 100) * STAGE_W;
                        const uy = ly + 13;
                        const isSel = selectedBtnId === c.id;
                        const isDisabled = mapping.action === "disabled";
                        const stroke = isSel
                          ? "var(--accent)"
                          : isDisabled
                          ? "#E61919"
                          : "rgba(244,244,246,0.4)";
                        let d: string;
                        if (c.side === "top") {
                          d = `M ${p.x} ${ly + 16} L ${p.x} ${p.y}`;
                        } else if (c.side === "left") {
                          const ex = Math.max(p.x - 36, lx + 20);
                          d = `M ${lx} ${uy} L ${ex} ${uy} L ${p.x} ${p.y}`;
                        } else {
                          const ex = Math.min(p.x + 36, lx - 20);
                          d = `M ${lx} ${uy} L ${ex} ${uy} L ${p.x} ${p.y}`;
                        }
                        return (
                          <path
                            key={c.id}
                            d={d}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={isSel ? 1.6 : 1.2}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                            style={{ transition: "stroke 160ms var(--ease-out)" }}
                          />
                        );
                      })}
                    </svg>

                    {callouts.map((c) => {
                      const mapping = config.buttons.find((b) => b.id === c.id);
                      if (!mapping) return null;
                      const p = stageGeo.dot(c);
                      const isSel = selectedBtnId === c.id;
                      const isDisabled = mapping.action === "disabled";
                      const lx = c.side === "top" ? p.x : (c.labelX / 100) * STAGE_W;
                      return (
                        <React.Fragment key={c.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedBtnId(c.id)}
                            style={{ left: p.x, top: p.y }}
                            className={`callout-dot absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full ${
                              isSel ? "callout-dot-sel" : isDisabled ? "callout-dot-off" : ""
                            }`}
                            aria-label={`Select ${mapping.label}`}
                            title={mapping.label}
                          />
                          <button
                            type="button"
                            onClick={() => setSelectedBtnId(c.id)}
                            style={{
                              left: lx,
                              top: `${c.labelY}%`,
                              transform:
                                c.side === "left"
                                  ? "translate(0, -50%)"
                                  : c.side === "right"
                                  ? "translate(-100%, -50%)"
                                  : "translate(-50%, -50%)",
                            }}
                            className={`absolute px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                              isSel
                                ? "bg-[var(--bg-elevated)] border accent-border text-[var(--fg-primary)]"
                                : isDisabled
                                ? "text-[#FF6B6B] hover:bg-[var(--bg-panel)]"
                                : "text-[var(--fg-primary)] hover:bg-[var(--bg-panel)]"
                            }`}
                          >
                            {formatActionName(mapping.action, macros)}
                          </button>
                        </React.Fragment>
                      );
                    })}
                  </>
                )}
              </div>

              {/* VIEW 1 / VIEW 2 Pill Toggle (G HUB Signature) */}
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewAngle("top")}
                  className={`h-7 px-3.5 rounded-full font-mono text-[10px] font-semibold tracking-[0.06em] border transition-colors ${
                    viewAngle === "top"
                      ? "bg-[var(--fg-primary)] border-[var(--fg-primary)] text-[#060607]"
                      : "bg-transparent border-[var(--border-strong)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]"
                  }`}
                >
                  VIEW 1
                </button>
                <button
                  type="button"
                  onClick={() => setViewAngle("side")}
                  className={`h-7 px-3.5 rounded-full font-mono text-[10px] font-semibold tracking-[0.06em] border transition-colors ${
                    viewAngle === "side"
                      ? "bg-[var(--fg-primary)] border-[var(--fg-primary)] text-[#060607]"
                      : "bg-transparent border-[var(--border-strong)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]"
                  }`}
                >
                  VIEW 2
                </button>
              </div>
            </div>
          </div>
        )}

        {/* LIGHTING VIEW — 1:1 G HUB LIGHTSYNC */}
        {tab === "lighting" && (
          <div className="flex-1 flex min-h-0 overflow-hidden">
            <div className="w-[300px] shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-panel)] p-5 space-y-6 overflow-y-auto">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold uppercase tracking-[0.04em]">LIGHTSYNC</h2>
                <button
                  type="button"
                  onClick={() =>
                    onRgbUpdate(
                      !config.rgb_enabled,
                      config.rgb_mode,
                      config.rgb_color,
                      config.rgb_brightness
                    )
                  }
                  className={`h-7 px-3 rounded-full font-mono text-[10px] font-semibold border transition-colors ${
                    config.rgb_enabled
                      ? "accent-bg accent-border"
                      : "bg-[var(--bg-root)] border-[var(--border-hairline)] text-[var(--fg-muted)]"
                  }`}
                >
                  {config.rgb_enabled ? "ON" : "OFF"}
                </button>
              </div>

              <div className="space-y-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--fg-muted)]">
                  Effect
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(["fixed", "breathing", "cycle", "off"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        onRgbUpdate(m !== "off", m, config.rgb_color, config.rgb_brightness)
                      }
                      className={`h-8 rounded-lg font-mono text-[11px] uppercase border transition-colors ${
                        config.rgb_mode === m
                          ? "bg-[var(--fg-primary)] border-[var(--fg-primary)] text-[#060607] font-semibold"
                          : "bg-[var(--bg-root)] border-[var(--border-hairline)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--fg-muted)]">
                    Color
                  </p>
                  <span className="font-mono text-[11px] text-[var(--fg-secondary)] uppercase">
                    {config.rgb_color}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={config.rgb_color}
                    onChange={(e) =>
                      onRgbUpdate(true, config.rgb_mode, e.target.value, config.rgb_brightness)
                    }
                    className="w-9 h-9 rounded-lg bg-[var(--bg-root)] border border-[var(--border-hairline)] cursor-pointer p-0.5"
                  />
                  {SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onRgbUpdate(true, config.rgb_mode, c, config.rgb_brightness)}
                      style={{ backgroundColor: c }}
                      className="w-7 h-7 rounded-full border border-[#3A3A46] active:scale-95 transition-transform"
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase text-[var(--fg-muted)] tabular">
                  <span>Brightness</span>
                  <span className="text-[var(--fg-primary)]">{config.rgb_brightness}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={config.rgb_brightness}
                  onChange={(e) =>
                    onRgbUpdate(true, config.rgb_mode, config.rgb_color, Number(e.target.value))
                  }
                  className="hw-slider"
                />
              </div>
            </div>

            <div className="flex-1 flex flex-col items-center justify-center p-8">
              <div className="relative flex items-center justify-center">
                {config.rgb_enabled && (
                  <div
                    className="absolute w-48 h-48 rounded-full blur-3xl opacity-25 pointer-events-none transition-colors duration-300"
                    style={{ backgroundColor: config.rgb_color }}
                  />
                )}
                {imgSrc && (
                  <img
                    src={imgSrc}
                    alt={device.name}
                    draggable={false}
                    className="relative h-[380px] w-auto object-contain"
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {/* DEVICE SETTINGS & ONBOARD MEMORY VIEW — 1:1 G HUB SCREENSHOT 10 */}
        {tab === "settings" && (
          <div className="flex-1 flex flex-col items-center justify-center p-10 overflow-y-auto">
            <div className="w-full max-w-4xl space-y-12">
              <div className="flex flex-col items-center text-center space-y-3">
                <h2 className="text-3xl font-semibold uppercase tracking-[0.04em] text-[#6E6E7A]">
                  {device.name}
                </h2>
                {imgSrc && (
                  <img
                    src={imgSrc}
                    alt={device.name}
                    draggable={false}
                    className="h-44 w-auto object-contain"
                  />
                )}
                <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--fg-muted)]">
                  PROTOCOL: {device.backend.toUpperCase()} · USB{" "}
                  {device.vendor_id.toString(16).toUpperCase().padStart(4, "0")}:
                  {device.product_id.toString(16).toUpperCase().padStart(4, "0")}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-10 pt-4 border-t border-[var(--border-hairline)]">
                <div className="space-y-4">
                  <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--fg-muted)]">
                    Hardware Lighting &amp; Defaults
                  </p>
                  <label className="flex items-center gap-3 text-xs text-[var(--fg-primary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.rgb_enabled}
                      onChange={() =>
                        onRgbUpdate(
                          !config.rgb_enabled,
                          config.rgb_mode,
                          config.rgb_color,
                          config.rgb_brightness
                        )
                      }
                      className="accent-[var(--accent)] w-4 h-4"
                    />
                    <span>DPI &amp; Logo Lighting Always On</span>
                  </label>
                  <button
                    type="button"
                    onClick={onFactoryReset}
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] pt-2 block"
                  >
                    Restore All Profile Slots To Default
                  </button>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--fg-muted)]">
                      On-Board Memory Mode
                    </p>
                    <button
                      type="button"
                      onClick={() => onOnboardToggle(!config.onboard_mode, config.onboard_slot)}
                      className={`h-7 px-4 rounded-full font-mono text-[10px] font-semibold border transition-colors ${
                        config.onboard_mode
                          ? "accent-bg accent-border"
                          : "bg-transparent border-[var(--border-strong)] text-[var(--fg-secondary)]"
                      }`}
                    >
                      {config.onboard_mode ? "ON" : "OFF"}
                    </button>
                  </div>

                  <div className="space-y-2">
                    {[1, 2, 3, 4, 5].map((slot) => {
                      const active = config.onboard_mode && config.onboard_slot === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => onOnboardToggle(true, slot)}
                          className={`w-full py-1.5 px-3 rounded-lg flex items-center justify-between font-mono text-xs transition-colors ${
                            active
                              ? "bg-[var(--bg-panel)] text-[var(--fg-primary)]"
                              : "text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--bg-panel)]/50"
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span
                              className={`w-2.5 h-2.5 rounded-full border ${
                                active ? "accent-bg accent-border" : "border-[#4A4A56]"
                              }`}
                            />
                            SLOT {slot}
                          </span>
                          <span className={active ? "accent-text font-semibold" : "text-[var(--fg-muted)]"}>
                            PROFILE {slot}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
