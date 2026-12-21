import React, { useEffect, useMemo, useRef, useState } from "react";
import type { DeviceConfig, DeviceSummary, MacroRecord, OsMouseSettings } from "../types";
import { resolveDeviceImage } from "./HardwareStage";
import { CustomSelect } from "./CustomSelect";
import "../styles/mouse-studio.css";
import {
  IconArrowLeft,
  IconChevronDown,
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
type CommandCategory = "commands" | "actions" | "macros" | "system";

interface CmdItem {
  value: string;
  label: string;
  cat: CommandCategory;
  section: string;
  desc: string;
}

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

const BASE_COMMANDS: CmdItem[] = [
  { value: "left_click", label: "Primary Click", cat: "commands", section: "Mouse buttons", desc: "Standard left click" },
  { value: "right_click", label: "Secondary Click", cat: "commands", section: "Mouse buttons", desc: "Standard right click" },
  { value: "middle_click", label: "Middle Click", cat: "commands", section: "Mouse buttons", desc: "Wheel click, opens tabs" },
  { value: "back", label: "Back", cat: "commands", section: "Navigation", desc: "Mouse button 4" },
  { value: "forward", label: "Forward", cat: "commands", section: "Navigation", desc: "Mouse button 5" },
  { value: "scroll_left", label: "Scroll Left", cat: "commands", section: "Scrolling", desc: "Tilt the wheel left" },
  { value: "scroll_right", label: "Scroll Right", cat: "commands", section: "Scrolling", desc: "Tilt the wheel right" },
  { value: "dpi_up", label: "DPI Up", cat: "actions", section: "Sensitivity", desc: "Step to the next DPI speed" },
  { value: "dpi_down", label: "DPI Down", cat: "actions", section: "Sensitivity", desc: "Step to the previous DPI speed" },
  { value: "dpi_shift", label: "DPI Shift", cat: "actions", section: "Sensitivity", desc: "Hold for the shift DPI speed" },
  { value: "profile_cycle", label: "Profile Cycle", cat: "actions", section: "Profiles", desc: "Switch onboard memory slot" },
  { value: "disabled", label: "Disabled", cat: "system", section: "Device", desc: "Block this button" },
];

const TAB_LABELS: [CommandCategory, string][] = [
  ["commands", "COMMANDS"],
  ["actions", "ACTIONS"],
  ["macros", "MACROS"],
  ["system", "SYSTEM"],
];

const EFFECT_OPTIONS = [
  { value: "fixed", label: "Fixed" },
  { value: "breathing", label: "Breathing" },
  { value: "cycle", label: "Color cycle" },
  { value: "off", label: "Off" },
];

const IconSearch: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

function errText(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  return "Unknown error";
}

function fmtRate(rate: number): string {
  return rate >= 1000 ? `${rate / 1000}K` : String(rate);
}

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
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [dragAction, setDragAction] = useState<string | null>(null);
  const [dropOver, setDropOver] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [colorOpen, setColorOpen] = useState(false);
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

  // Wraps handlers so sync and async failures reach the user as text instead of vanishing.
  const guard =
    <A extends unknown[]>(label: string, fn: (...a: A) => unknown) =>
    (...a: A) => {
      try {
        const r = fn(...a) as { then?: unknown; catch?: (cb: (e: unknown) => void) => unknown } | undefined;
        if (r && typeof r.then === "function" && typeof r.catch === "function") {
          r.catch((e: unknown) => setNotice(`${label} failed: ${errText(e)}`));
        }
      } catch (e) {
        setNotice(`${label} failed: ${errText(e)}`);
      }
    };
  const assign = guard("Assigning the command", onButtonAction);
  const doRate = guard("Changing the report rate", onPollingRate);
  const doReset = guard("Restoring defaults", onFactoryReset);
  const doLock = guard("Locking DPI", onLock800);
  const doKill = guard("Disabling DPI keys", onDisableDpiButtons);
  const doUndo = guard("Undo", onUndo);
  const doOnboard = guard("Switching onboard memory", onOnboardToggle);
  const doRgb = guard("Updating lighting", onRgbUpdate);
  const doTuning = guard("Updating sensor tuning", onSensorTuning);
  const doOsMouse = guard("Updating pointer settings", onUpdateOsMouse);

  const cmdGroups = useMemo(() => {
    const q = cmdSearch.trim().toLowerCase();
    const macroItems: CmdItem[] = macros.map((m) => ({
      value: `macro:${m.id}`,
      label: m.name,
      cat: "macros",
      section: "Your macros",
      desc: `${m.steps.length} steps \u00B7 ${m.mode}`,
    }));
    const all = [...BASE_COMMANDS, ...macroItems];
    const pool = q
      ? all.filter((c) => c.label.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q))
      : all.filter((c) => c.cat === cmdCat);
    const map = new Map<string, CmdItem[]>();
    for (const c of pool) {
      const key = q ? "Results" : c.section;
      map.set(key, [...(map.get(key) ?? []), c]);
    }
    return Array.from(map.entries());
  }, [cmdCat, cmdSearch, macros]);

  const hasShiftButton = config.buttons.some((b) => b.action === "dpi_shift");

  const assignTo = (buttonId: number, action: string) => {
    const known = BASE_COMMANDS.some((c) => c.value === action) || macros.some((m) => `macro:${m.id}` === action);
    if (!known) {
      setNotice("That command is not available for this device.");
      return;
    }
    setSelectedBtnId(buttonId);
    assign(buttonId, action);
  };

  const dropProps = (id: number) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!dragAction) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      if (dropOver !== id) setDropOver(id);
    },
    onDragLeave: () => setDropOver((cur) => (cur === id ? null : cur)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const action = e.dataTransfer.getData("text/plain") || dragAction;
      setDropOver(null);
      setDragAction(null);
      if (action) assignTo(id, action);
    },
  });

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

  const hex = device.vendor_id.toString(16).toUpperCase().padStart(4, "0") + ":" + device.product_id.toString(16).toUpperCase().padStart(4, "0");
  const railBtn = (active: boolean) =>
    `w-11 h-11 rounded-xl flex items-center justify-center transition-all duration-150 ${
      active
        ? "accent-bg shadow-lg"
        : "text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--bg-elevated)]"
    }`;
  const panelCls =
    "w-[340px] shrink-0 m-4 mr-0 ms-card p-6 overflow-y-auto flex flex-col gap-6";
  const toggleCls =
    "ms-toggle h-8 px-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-root)] text-[12px] font-medium text-[var(--fg-muted)] transition-colors duration-150 hover:text-[var(--fg-primary)]";

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[var(--bg-root)] animate-view-in">
      {/* Header: device name as title, quick actions on the right */}
      <div className="shrink-0 px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to devices"
            title="Back to devices"
            className="h-10 w-10 shrink-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--fg-primary)] text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] flex items-center justify-center transition-colors duration-150 active:scale-95"
          >
            <IconArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-[30px] leading-[1.1] font-semibold tracking-[-0.03em] text-[var(--fg-primary)] truncate">
              {device.name}
            </h1>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--fg-muted)] tabular truncate">
              {hex} {"\u00B7"} {device.backend} {"\u00B7"}{" "}
              {config.onboard_mode ? `Onboard slot ${config.onboard_slot}` : "Host mode"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canUndo && (
            <button type="button" onClick={() => doUndo()} title="Undo last change (Ctrl+Z)" className="ms-btn">
              <IconUndo className="w-3.5 h-3.5" />
              Undo
            </button>
          )}
          <button type="button" onClick={() => doLock()} className="ms-btn">
            <IconLock className="w-3.5 h-3.5" />
            Lock 800 DPI
          </button>
          <button type="button" onClick={() => doKill()} className="ms-btn">
            <IconBan className="w-3.5 h-3.5" />
            Kill DPI Keys
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="alert"
          className="shrink-0 mx-6 mt-3 px-4 py-2 rounded-xl border border-[#E61919]/50 bg-[#E61919]/10 text-[12px] text-[var(--fg-primary)] flex items-center justify-between gap-3"
        >
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-[12px] font-medium text-[var(--fg-secondary)] hover:text-[var(--fg-primary)]">
            Dismiss
          </button>
        </div>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Icon rail */}
        <nav aria-label="Mouse sections" className="w-[72px] shrink-0 py-4 flex flex-col items-center justify-between">
          <div className="flex flex-col items-center gap-2">
            {(
              [
                ["sensitivity", "Sensitivity (DPI)", IconCrosshair],
                ["assignments", "Assignments", IconPlus],
                ["lighting", "Lighting", IconLed],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                title={label}
                aria-label={label}
                aria-current={tab === id ? "page" : undefined}
                onClick={() => setTab(id)}
                className={railBtn(tab === id)}
              >
                <Icon className="w-[18px] h-[18px]" />
              </button>
            ))}
          </div>
          <button
            type="button"
            title="Device settings and onboard memory"
            aria-label="Device settings and onboard memory"
            aria-current={tab === "settings" ? "page" : undefined}
            onClick={() => setTab("settings")}
            className={railBtn(tab === "settings")}
          >
            <IconOnboardChip className="w-[18px] h-[18px]" />
          </button>
        </nav>

        {/* SENSITIVITY */}
        {tab === "sensitivity" && (
          <div className="flex-1 flex min-h-0 overflow-hidden">
            <section aria-label="Sensitivity" className={panelCls}>
              <div className="space-y-2">
                <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--fg-primary)]">Sensitivity (DPI)</h2>
                <p className="text-[13px] leading-relaxed text-[var(--fg-muted)]">
                  DPI is the speed of your mouse on the screen. Use DPI buttons on your mouse to quickly change the DPI speed.
                </p>
              </div>

              <div className="space-y-3">
                <p className="ms-label">DPI Speeds</p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {config.dpi_stages.map((stageDpi, idx) => {
                    const dpi = rulerDraft?.idx === idx ? rulerDraft.dpi : stageDpi;
                    const active = config.active_stage === idx || rulerDraft?.idx === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onDpiStagesChange(config.dpi_stages, idx)}
                        className={`pb-1 font-mono text-[15px] tabular border-b-2 transition-colors duration-150 ${
                          active
                            ? "text-[#F59E0B] font-semibold border-[#F59E0B]"
                            : "text-[var(--fg-secondary)] border-transparent hover:text-[var(--fg-primary)]"
                        }`}
                      >
                        {dpi}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[12px] leading-relaxed text-[var(--fg-muted)]">
                  Select a number to make it the active speed. Click the ruler to add a speed, up to 5.
                </p>
                <button
                  type="button"
                  onClick={() => setTab("assignments")}
                  className="text-[11px] font-semibold uppercase tracking-[0.08em] accent-text hover:underline underline-offset-4"
                >
                  Assign these to your mouse
                </button>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="ms-label">Report rate (per second)</p>
                  <button
                    type="button"
                    onClick={() => setShowHighHz((v) => !v)}
                    className="text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] transition-colors duration-150"
                  >
                    {showHighHz ? "Up to 1K" : "Show 2K to 8K"}
                  </button>
                </div>
                <div
                  role="radiogroup"
                  aria-label="Report rate"
                  className="grid gap-1"
                  style={{ gridTemplateColumns: `repeat(${(showHighHz ? PRO_RATES : CORE_RATES).length}, minmax(0, 1fr))` }}
                >
                  {[...(showHighHz ? PRO_RATES : CORE_RATES)]
                    .sort((a, b) => a - b)
                    .map((rate) => {
                      const active = config.polling_rate === rate;
                      return (
                        <button
                          key={rate}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => doRate(rate)}
                          className="flex flex-col items-center gap-2 py-2 rounded-lg hover:bg-[var(--bg-elevated)] transition-colors duration-150"
                        >
                          <span
                            className={`font-mono text-[12px] tabular ${
                              active ? "text-[var(--fg-primary)] font-semibold" : "text-[var(--fg-muted)]"
                            }`}
                          >
                            {fmtRate(rate)}
                          </span>
                          <span className="ms-radio" />
                        </button>
                      );
                    })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => doReset()}
                className="mt-auto w-full h-10 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] hover:border-[var(--fg-primary)] text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] inline-flex items-center justify-center gap-2 transition-colors duration-150"
              >
                <IconReset className="w-3.5 h-3.5" />
                Restore default settings
              </button>
            </section>

            <div className="flex-1 flex flex-col items-center justify-center p-10 overflow-y-auto">
              <div className="w-full max-w-3xl space-y-10">
                <div className="text-center space-y-3">
                  <h2 className="text-[22px] font-semibold uppercase tracking-[0.08em] text-[var(--fg-primary)]">DPI Speeds</h2>
                  <div className="inline-flex items-center gap-2 font-mono text-[12px] tabular text-[#F59E0B]">
                    <span className="inline-block w-2.5 h-2.5 rotate-45 bg-[#F59E0B]" />
                    <span>DPI SHIFT SPEED ({sniperDpi} DPI)</span>
                  </div>
                  <p className="text-[12px] text-[var(--fg-muted)]">
                    Scroll over the ruler to change the active speed. Hold Shift for 10x steps. Drag a knob, select a number to type a value, or click the track to add a speed.
                  </p>
                </div>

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
                    {[100, 1000, 2000, 3000, 4000, 14800, 25600].map((tick) => (
                      <div
                        key={tick}
                        style={{ left: `${dpiToPct(tick)}%` }}
                        className="absolute top-0 -translate-x-1/2 flex flex-col items-center pointer-events-none"
                      >
                        <span className="w-px h-3 -mt-0.5 bg-[#3A3A46]" />
                        <span className="mt-4 font-mono text-[11px] text-[var(--fg-muted)] tabular">{tick}</span>
                      </div>
                    ))}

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
                                aria-label={`Type DPI for speed ${idx + 1}`}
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
                                title="Select to type an exact DPI"
                                className={`font-mono text-sm font-semibold tabular px-1.5 py-0.5 rounded transition-colors duration-150 ${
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
                            aria-label={`DPI speed ${idx + 1}: ${dpi}`}
                            onPointerDown={(e) => {
                              if (e.button !== 0) return;
                              e.currentTarget.setPointerCapture(e.pointerId);
                              dragIdx.current = idx;
                              setRulerDraft({ idx, dpi: stageDpi });
                            }}
                            onPointerMove={(e) => {
                              if (dragIdx.current !== idx || !trackRef.current) return;
                              const rect = trackRef.current.getBoundingClientRect();
                              const p = ((e.clientX - rect.left) / rect.width) * 100;
                              setRulerDraft({ idx, dpi: pctToDpi(p, dpiStep) });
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
                              className="absolute top-6 text-[11px] text-[var(--fg-muted)] hover:text-[#E61919] transition-colors duration-150"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="ms-card p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="ms-label">Active speed fine tune</span>
                      <span className="font-mono text-sm font-semibold tabular text-[var(--fg-primary)]">
                        {draftDpi ?? config.dpi_stages[config.active_stage] ?? 800} DPI
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Active speed fine tune"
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

                  <div className="ms-card p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="ms-label !text-[#F59E0B]">DPI shift speed</span>
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            onToggleSniperTest();
                          } catch (e) {
                            setNotice(`Testing the shift speed failed: ${errText(e)}`);
                          }
                        }}
                        className={`h-7 px-3 rounded-lg text-[11px] font-semibold border tabular transition-colors duration-150 ${
                          sniperActive
                            ? "bg-[#F59E0B] border-[#F59E0B] text-[#060607]"
                            : "bg-[var(--bg-root)] border-[var(--border-hairline)] text-[var(--fg-primary)]"
                        }`}
                      >
                        {sniperActive ? `Active (${sniperDpi})` : `Test ${sniperDpi} DPI`}
                      </button>
                    </div>
                    <input
                      type="range"
                      aria-label="DPI shift speed"
                      min={200}
                      max={1600}
                      step={50}
                      value={sniperDpi}
                      onChange={(e) => onSniperDpiChange(Number(e.target.value))}
                      className="hw-slider"
                    />
                  </div>
                </div>

                {!hasShiftButton && (
                  <p className="text-center text-[13px] text-[#F59E0B]">
                    DPI Shift needs to be assigned to a button on your mouse to quickly switch to the DPI Shift speed.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ASSIGNMENTS */}
        {tab === "assignments" && (
          <div className={`flex-1 flex min-h-0 overflow-hidden ${dragAction ? "ms-dragging" : ""}`}>
            <section aria-label="Assignments" className={`${panelCls} !gap-4`}>
              <div className="space-y-2">
                <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--fg-primary)]">Assignments</h2>
                <p className="text-[13px] leading-relaxed text-[var(--fg-muted)]">
                  Drag a command onto a target to assign it to this device.
                </p>
              </div>

              <div role="tablist" aria-label="Command types" className="flex flex-wrap gap-x-5 gap-y-2">
                {TAB_LABELS.map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={cmdCat === k}
                    onClick={() => setCmdCat(k)}
                    className="ms-tab"
                  >
                    {label}
                  </button>
                ))}
              </div>

              <label className="ms-field h-10 px-3 flex items-center gap-2">
                <IconSearch className="w-4 h-4 text-[var(--fg-muted)] shrink-0" />
                <input
                  value={cmdSearch}
                  onChange={(e) => setCmdSearch(e.target.value)}
                  aria-label="Search commands"
                  placeholder="Search"
                  className="flex-1 min-w-0 bg-transparent text-[13px] text-[var(--fg-primary)] placeholder:text-[var(--fg-muted)] outline-none"
                />
              </label>

              {selectedBtn && (
                <div className="px-3 py-2 rounded-xl bg-[var(--bg-root)] border border-[var(--border-hairline)] flex items-center justify-between gap-2 text-[12px]">
                  <span className="text-[var(--fg-muted)]">Target</span>
                  <span className="font-semibold text-[var(--fg-primary)] truncate">{selectedBtn.label}</span>
                </div>
              )}

              <div className="flex-1 min-h-0 overflow-y-auto -mx-2 px-2">
                {cmdGroups.length === 0 && (
                  <p className="py-6 text-center text-[12px] text-[var(--fg-muted)]">
                    {cmdSearch.trim()
                      ? "No commands match your search."
                      : cmdCat === "macros"
                      ? "You have no macros yet. Create one in the Macros section."
                      : "No commands in this group."}
                  </p>
                )}
                {cmdGroups.map(([section, items]) => {
                  const isCollapsed = collapsed.has(section);
                  return (
                    <div key={section} className="mb-2">
                      <button
                        type="button"
                        aria-expanded={!isCollapsed}
                        onClick={() =>
                          setCollapsed((prev) => {
                            const next = new Set(prev);
                            if (next.has(section)) next.delete(section);
                            else next.add(section);
                            return next;
                          })
                        }
                        className="w-full flex items-center gap-2 py-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] transition-colors duration-150"
                      >
                        <IconChevronDown
                          className={`w-3.5 h-3.5 transition-transform duration-150 ${isCollapsed ? "-rotate-90" : ""}`}
                        />
                        {section}
                      </button>
                      {!isCollapsed && (
                        <div>
                          {items.map((cmd) => {
                            const isAssigned = selectedBtn?.action === cmd.value;
                            return (
                              <button
                                key={cmd.value}
                                type="button"
                                draggable
                                aria-pressed={isAssigned}
                                title="Drag onto a target, or select to assign to the target button"
                                onDragStart={(e) => {
                                  try {
                                    e.dataTransfer.setData("text/plain", cmd.value);
                                    e.dataTransfer.effectAllowed = "copy";
                                  } catch {
                                    /* some webviews block setData; state below carries the value */
                                  }
                                  setDragAction(cmd.value);
                                }}
                                onDragEnd={() => {
                                  setDragAction(null);
                                  setDropOver(null);
                                }}
                                onClick={() => selectedBtn && assignTo(selectedBtn.id, cmd.value)}
                                className="ms-row"
                              >
                                <span className="text-[13px] font-medium text-[var(--fg-primary)] truncate">{cmd.label}</span>
                                <span className="text-[12px] text-[var(--fg-muted)] truncate">{cmd.desc}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            <div className="flex-1 flex flex-col items-center justify-center p-6 relative overflow-hidden">
              <div className="relative shrink-0 max-w-full" style={{ width: STAGE_W, height: STAGE_H }}>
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
                    <svg
                      width={STAGE_W}
                      height={STAGE_H}
                      viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
                      className="absolute inset-0 pointer-events-none"
                      aria-hidden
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
                        const stroke =
                          dropOver === c.id
                            ? "var(--accent)"
                            : isSel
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
                      const over = dropOver === c.id ? "ms-drop-over" : "";
                      return (
                        <React.Fragment key={c.id}>
                          <span
                            aria-hidden
                            style={{ left: p.x, top: p.y }}
                            className={`ms-drop-zone ${over}`}
                            {...dropProps(c.id)}
                          />
                          <button
                            type="button"
                            onClick={() => setSelectedBtnId(c.id)}
                            style={{ left: p.x, top: p.y }}
                            className={`callout-dot absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full ${
                              isSel ? "callout-dot-sel" : isDisabled ? "callout-dot-off" : ""
                            }`}
                            aria-label={`Select ${mapping.label}`}
                            title={mapping.label}
                            {...dropProps(c.id)}
                          />
                          <button
                            type="button"
                            onClick={() => setSelectedBtnId(c.id)}
                            aria-label={`${mapping.label}: ${formatActionName(mapping.action, macros)}`}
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
                            className={`ms-label-drop ${over} absolute px-2.5 py-1 rounded-lg text-[12px] font-medium whitespace-nowrap ${
                              isSel
                                ? "bg-[var(--bg-elevated)] border accent-border text-[var(--fg-primary)]"
                                : isDisabled
                                ? "text-[#FF6B6B] hover:bg-[var(--bg-panel)]"
                                : "text-[var(--fg-primary)] hover:bg-[var(--bg-panel)]"
                            }`}
                            {...dropProps(c.id)}
                          >
                            {formatActionName(mapping.action, macros)}
                          </button>
                        </React.Fragment>
                      );
                    })}
                  </>
                )}
              </div>

              <div className="mt-2 flex items-center gap-2" role="group" aria-label="Mouse view">
                <button type="button" className="ms-pill" aria-pressed={viewAngle === "top"} onClick={() => setViewAngle("top")}>
                  VIEW 1
                </button>
                <button type="button" className="ms-pill" aria-pressed={viewAngle === "side"} onClick={() => setViewAngle("side")}>
                  VIEW 2
                </button>
              </div>
            </div>
          </div>
        )}

        {/* LIGHTING */}
        {tab === "lighting" && (
          <div className="flex-1 flex min-h-0 overflow-hidden">
            <section aria-label="Lighting" className={panelCls}>
              <div className="flex items-center justify-between">
                <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--fg-primary)]">LIGHTSYNC</h2>
                <button
                  type="button"
                  aria-pressed={config.rgb_enabled}
                  onClick={() => doRgb(!config.rgb_enabled, config.rgb_mode, config.rgb_color, config.rgb_brightness)}
                  className={`h-8 px-4 rounded-full text-[11px] font-semibold tracking-[0.08em] border transition-colors duration-150 ${
                    config.rgb_enabled
                      ? "accent-bg accent-border"
                      : "bg-[var(--bg-root)] border-[var(--border-hairline)] text-[var(--fg-muted)]"
                  }`}
                >
                  {config.rgb_enabled ? "ON" : "OFF"}
                </button>
              </div>

              <div role="tablist" aria-label="Lighting zones" className="flex gap-5">
                <button type="button" role="tab" aria-selected className="ms-tab">
                  PRIMARY
                </button>
              </div>

              <div className="space-y-2">
                <p className="ms-label">Effect</p>
                <CustomSelect
                  ariaLabel="Lighting effect"
                  value={config.rgb_mode}
                  options={EFFECT_OPTIONS}
                  onChange={(m) => doRgb(m !== "off", m, config.rgb_color, config.rgb_brightness)}
                />
              </div>

              <div className="space-y-3">
                <p className="ms-label">Color</p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-expanded={colorOpen}
                    aria-label={`Color ${config.rgb_color}. Select to change`}
                    onClick={() => setColorOpen((v) => !v)}
                    style={{ backgroundColor: config.rgb_color }}
                    className="w-10 h-10 rounded-full border-2 border-[var(--border-strong)] hover:scale-105 active:scale-95 transition-transform duration-150"
                  />
                  <span className="font-mono text-[12px] tabular uppercase text-[var(--fg-secondary)]">{config.rgb_color}</span>
                </div>
                {colorOpen && (
                  <div className="ms-field p-3 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {SWATCHES.map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={`Use color ${c}`}
                          onClick={() => doRgb(true, config.rgb_mode, c, config.rgb_brightness)}
                          style={{ backgroundColor: c }}
                          className={`w-8 h-8 rounded-full border transition-transform duration-150 active:scale-95 ${
                            config.rgb_color.toLowerCase() === c.toLowerCase()
                              ? "border-[var(--fg-primary)] scale-110"
                              : "border-[#3A3A46]"
                          }`}
                        />
                      ))}
                    </div>
                    <label className="flex items-center justify-between gap-3 text-[12px] text-[var(--fg-secondary)]">
                      Custom color
                      <input
                        type="color"
                        value={config.rgb_color}
                        onChange={(e) => doRgb(true, config.rgb_mode, e.target.value, config.rgb_brightness)}
                        className="w-10 h-8 rounded-lg bg-[var(--bg-root)] border border-[var(--border-hairline)] cursor-pointer p-0.5"
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-[12px] tabular">
                  <span className="ms-label">Brightness</span>
                  <span className="text-[var(--fg-primary)]">{config.rgb_brightness}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Brightness"
                  min={10}
                  max={100}
                  step={5}
                  value={config.rgb_brightness}
                  onChange={(e) => doRgb(true, config.rgb_mode, config.rgb_color, Number(e.target.value))}
                  className="hw-slider"
                />
              </div>
            </section>

            <div className="flex-1 flex flex-col items-center justify-center p-8">
              <div className="relative flex items-center justify-center">
                {config.rgb_enabled && (
                  <div
                    className="absolute w-56 h-56 rounded-full blur-3xl pointer-events-none transition-colors duration-300"
                    style={{ backgroundColor: config.rgb_color, opacity: 0.08 + (config.rgb_brightness / 100) * 0.22 }}
                  />
                )}
                {imgSrc && (
                  <img src={imgSrc} alt={device.name} draggable={false} className="relative h-[380px] w-auto object-contain" />
                )}
              </div>
            </div>
          </div>
        )}

        {/* DEVICE SETTINGS AND ONBOARD MEMORY */}
        {tab === "settings" && (
          <div className="flex-1 overflow-y-auto p-10">
            <div className="w-full max-w-4xl mx-auto space-y-10">
              <div className="flex flex-col items-center text-center space-y-4">
                <h2 className="text-[32px] font-semibold tracking-[-0.03em] text-[var(--fg-primary)]">{device.name}</h2>
                {imgSrc && <img src={imgSrc} alt={device.name} draggable={false} className="h-44 w-auto object-contain" />}
                <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--fg-muted)] tabular">
                  {device.backend} {"\u00B7"} USB {hex}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="ms-card p-6 space-y-4">
                  <p className="ms-label">Lighting</p>
                  <label className="flex items-center gap-3 text-[13px] text-[var(--fg-primary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.rgb_enabled}
                      onChange={() => doRgb(!config.rgb_enabled, config.rgb_mode, config.rgb_color, config.rgb_brightness)}
                      className="accent-[var(--accent)] w-4 h-4"
                    />
                    <span>Lighting on</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => doReset()}
                    className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] transition-colors duration-150 pt-2 block"
                  >
                    Restore all profile slots to default
                  </button>
                </div>

                <div className="ms-card p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="ms-label">On-board memory mode</p>
                    <button
                      type="button"
                      aria-pressed={config.onboard_mode}
                      onClick={() => doOnboard(!config.onboard_mode, config.onboard_slot)}
                      className={`h-8 px-4 rounded-full text-[11px] font-semibold tracking-[0.08em] border transition-colors duration-150 ${
                        config.onboard_mode
                          ? "accent-bg accent-border"
                          : "bg-transparent border-[var(--border-strong)] text-[var(--fg-secondary)]"
                      }`}
                    >
                      {config.onboard_mode ? "ON" : "OFF"}
                    </button>
                  </div>
                  <div className="space-y-1" role="radiogroup" aria-label="Onboard memory slot">
                    {[1, 2, 3, 4, 5].map((slot) => {
                      const active = config.onboard_mode && config.onboard_slot === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => doOnboard(true, slot)}
                          className={`w-full py-2 px-3 rounded-lg flex items-center justify-between text-[13px] transition-colors duration-150 ${
                            active
                              ? "bg-[var(--bg-elevated)] text-[var(--fg-primary)]"
                              : "text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--bg-elevated)]"
                          }`}
                        >
                          <span className="flex items-center gap-3">
                            <span className="ms-radio" />
                            Slot {slot}
                          </span>
                          <span className={`tabular ${active ? "accent-text font-semibold" : ""}`}>Profile {slot}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Sensor tuning */}
              <div className="ms-card p-6 space-y-6">
                <p className="ms-label">Sensor tuning</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-6">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[13px] text-[var(--fg-secondary)]">Lift-off distance</span>
                    <div className="flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-root)] p-0.5" role="radiogroup" aria-label="Lift-off distance">
                      {[1, 2].map((mm) => (
                        <button
                          key={mm}
                          type="button"
                          role="radio"
                          aria-checked={(config.lod_mm ?? 1) === mm}
                          onClick={() => doTuning({ lod_mm: mm })}
                          className={`h-7 px-3 rounded-md font-mono text-[11px] tabular transition-colors duration-150 ${
                            (config.lod_mm ?? 1) === mm
                              ? "bg-[var(--fg-primary)] text-[#060607] font-semibold"
                              : "text-[var(--fg-muted)] hover:text-[var(--fg-primary)]"
                          }`}
                        >
                          {mm}mm
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="text-[var(--fg-secondary)]">Click debounce</span>
                      <span className="font-mono text-[12px] tabular text-[var(--fg-primary)]">
                        {draftDebounce ?? config.debounce_ms ?? 4} ms
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Click debounce"
                      min={0}
                      max={16}
                      step={1}
                      value={draftDebounce ?? config.debounce_ms ?? 4}
                      onChange={(e) => setDraftDebounce(Number(e.target.value))}
                      onPointerUp={(e) => {
                        const v = Number((e.target as HTMLInputElement).value);
                        setDraftDebounce(null);
                        doTuning({ debounce_ms: v });
                      }}
                      onKeyUp={(e) => {
                        const v = Number((e.target as HTMLInputElement).value);
                        setDraftDebounce(null);
                        doTuning({ debounce_ms: v });
                      }}
                      className="hw-slider"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ["motion_sync", "Motion sync", config.motion_sync ?? false],
                      ["angle_snapping", "Angle snapping", config.angle_snapping ?? false],
                      ["ripple_control", "Ripple control", config.ripple_control ?? false],
                    ] as const
                  ).map(([k, label, on]) => (
                    <button key={k} type="button" aria-pressed={on} onClick={() => doTuning({ [k]: !on })} className={toggleCls}>
                      {label}
                    </button>
                  ))}
                </div>

                {osMouse?.supported && (
                  <div className="space-y-3 pt-4 border-t border-[var(--border-hairline)]">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] text-[var(--fg-secondary)]">OS pointer acceleration</span>
                      <button
                        type="button"
                        aria-pressed={osMouse.enhance_pointer_precision}
                        onClick={() => doOsMouse(!osMouse.enhance_pointer_precision, osMouse.pointer_speed)}
                        className={`h-7 px-3 rounded-lg font-mono text-[11px] font-semibold border transition-colors duration-150 ${
                          osMouse.enhance_pointer_precision
                            ? "accent-border bg-[var(--accent-soft)] text-[var(--fg-primary)]"
                            : "border-[#10B981]/50 bg-[#0B1914] text-[#10B981]"
                        }`}
                      >
                        {osMouse.enhance_pointer_precision ? "ON" : "RAW 1:1"}
                      </button>
                    </div>
                    <div className="flex items-center justify-between font-mono text-[11px] text-[var(--fg-muted)] tabular">
                      <span>OS speed</span>
                      <span>
                        {draftOsSpeed ?? osMouse.pointer_speed}/20 {(draftOsSpeed ?? osMouse.pointer_speed) === 10 ? "(6/11)" : ""}
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="OS pointer speed"
                      min={1}
                      max={20}
                      step={1}
                      value={draftOsSpeed ?? osMouse.pointer_speed}
                      onChange={(e) => setDraftOsSpeed(Number(e.target.value))}
                      onPointerUp={(e) => {
                        const v = Number((e.target as HTMLInputElement).value);
                        setDraftOsSpeed(null);
                        doOsMouse(osMouse.enhance_pointer_precision, v);
                      }}
                      onKeyUp={(e) => {
                        const v = Number((e.target as HTMLInputElement).value);
                        setDraftOsSpeed(null);
                        doOsMouse(osMouse.enhance_pointer_precision, v);
                      }}
                      className="hw-slider"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
