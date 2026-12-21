import React, { useEffect, useRef, useState } from "react";
import { getCorsairTelemetry, getHeadsetConfig, setHeadsetConfig } from "../api";
import type { CorsairHeadsetTelemetry, DeviceSummary, HeadsetConfig } from "../types";
import { resolveDeviceImage } from "./HardwareStage";
import { IconArrowLeft, IconPlus, IconRefresh, IconReset, IconWinClose } from "./Icons";
import "../styles/headset.css";

interface HeadsetViewProps {
  device: DeviceSummary;
  onBack: () => void;
  notify: (msg: string) => void;
}

type HeadsetSection = "equalizer" | "lighting" | "mic";

const EQ_BANDS_10 = ["32", "64", "125", "250", "500", "1k", "2k", "4k", "8k", "16k"];
const EQ_MIN = -12;
const EQ_MAX = 12;

const ICUE_PRESETS: Record<string, { label: string; bands10: number[] }> = {
  flat: { label: "Pure Direct", bands10: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  cinema: { label: "Movie Theater", bands10: [4, 5, 3, 1, -1, 0, 2, 3, 4, 3] },
  fps: { label: "FPS Competition", bands10: [-4, -3, -2, 0, 1, 3, 5, 5, 3, 2] },
  vocal: { label: "Clear Chat", bands10: [-4, -3, -1, 1, 3, 4, 4, 2, 0, -1] },
  bass: { label: "Bass Boost", bands10: [7, 6, 4, 2, 0, 0, 0, 0, 0, 0] },
};

const clampDb = (v: number) => Math.max(EQ_MIN, Math.min(EQ_MAX, v));
const fmtDb = (v: number) => `${v > 0 ? "+" : ""}${v} dB`;

function normalize10Bands(raw: number[]): number[] {
  if (raw.length >= 10) return raw.slice(0, 10);
  const safe = [0, 1, 2, 3, 4].map((i) => raw[i] ?? 0);
  return [
    safe[0],
    safe[0],
    Math.round((safe[0] + safe[1]) / 2),
    safe[1],
    Math.round((safe[1] + safe[2]) / 2),
    safe[2],
    Math.round((safe[2] + safe[3]) / 2),
    safe[3],
    Math.round((safe[3] + safe[4]) / 2),
    safe[4],
  ];
}

/** Smooth Catmull-Rom curve through points, as cubic bezier segments. */
function smoothPath(pts: Array<[number, number]>): string {
  if (pts.length < 2) return "";
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

const Toggle: React.FC<{ on: boolean; onChange: () => void; label: string; disabled?: boolean }> = ({
  on,
  onChange,
  label,
  disabled,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    disabled={disabled}
    onClick={onChange}
    className="hs-switch hs-focus disabled:opacity-40"
  />
);

const Card: React.FC<{ title: React.ReactNode; right?: React.ReactNode; className?: string; children: React.ReactNode }> = ({
  title,
  right,
  className = "",
  children,
}) => (
  <section
    className={`bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl p-4 flex flex-col gap-3 min-h-[280px] ${className}`}
  >
    <div className="flex items-center justify-between gap-3 min-h-[28px]">
      <h2 className="text-sm font-semibold text-[var(--fg-primary)] truncate">{title}</h2>
      {right}
    </div>
    {children}
  </section>
);

const IconGear = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </svg>
);
const IconMic = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
);
const IconEar = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
    <rect x="3" y="14" width="4" height="6" rx="1.5" />
    <rect x="17" y="14" width="4" height="6" rx="1.5" />
  </svg>
);
const IconBattery: React.FC<{ percent: number | null; charging: boolean }> = ({ percent, charging }) => (
  <svg viewBox="0 0 28 14" className="w-6 h-3.5" fill="none" aria-hidden>
    <rect x="1" y="1" width="23" height="12" rx="3" stroke="currentColor" strokeWidth="1.5" />
    <rect x="25" y="5" width="2" height="4" rx="1" fill="currentColor" />
    {percent !== null && (
      <rect x="3" y="3" width={Math.max(1, (percent / 100) * 19)} height="8" rx="1.5" fill={charging ? "var(--accent)" : "currentColor"} />
    )}
  </svg>
);

const LightingIllustration = () => (
  <svg viewBox="0 0 160 120" className="w-40 h-32" fill="none" aria-hidden>
    <path d="M40 70V58a40 40 0 0 1 80 0v12" stroke="var(--fg-muted)" strokeWidth="5" strokeLinecap="round" />
    <rect x="28" y="66" width="22" height="34" rx="9" fill="var(--bg-elevated)" stroke="var(--fg-muted)" strokeWidth="3" />
    <rect x="110" y="66" width="22" height="34" rx="9" fill="var(--bg-elevated)" stroke="var(--fg-muted)" strokeWidth="3" />
    <circle cx="39" cy="83" r="4" fill="var(--accent)" opacity="0.8" />
    <circle cx="121" cy="83" r="4" fill="var(--accent)" opacity="0.8" />
    <path d="M12 76c-4 6-4 14 0 20M148 76c4 6 4 14 0 20" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" opacity="0.5" />
  </svg>
);

export const HeadsetView: React.FC<HeadsetViewProps> = ({ device, onBack, notify }) => {
  const [cfg, setCfg] = useState<HeadsetConfig | null>(null);
  const [bands10, setBands10] = useState<number[]>(ICUE_PRESETS.flat.bands10);
  const [linkSliders, setLinkSliders] = useState(false);
  const [section, setSection] = useState<HeadsetSection>("equalizer");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [telemetry, setTelemetry] = useState<CorsairHeadsetTelemetry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const saveTimer = useRef<number | null>(null);
  const plotRef = useRef<HTMLDivElement | null>(null);
  const bandsRef = useRef<number[]>(bands10);
  const dragStart = useRef<number[]>(bands10);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const gearRef = useRef<HTMLButtonElement | null>(null);

  const isCorsair = device.vendor_id === 0x1b1c;
  const imgSrc =
    device.custom_image ||
    resolveDeviceImage(device.product_id, "top", device.vendor_id, "headset", device.name);

  const refreshTelemetry = () => {
    if (!isCorsair) return;
    getCorsairTelemetry(device.id)
      .then((t) => setTelemetry(t))
      .catch((e) => {
        setTelemetry(null);
        notify(`Could not read headset status: ${String(e)}`);
      });
  };

  useEffect(() => {
    let alive = true;
    getHeadsetConfig(device.id)
      .then((c) => {
        if (!alive) return;
        setCfg(c);
        const preset = ICUE_PRESETS[c.eq_preset];
        const b = preset ? [...preset.bands10] : normalize10Bands(c.eq_bands);
        bandsRef.current = b;
        setBands10(b);
      })
      .catch((e) => alive && setError(String(e)));

    if (isCorsair) {
      getCorsairTelemetry(device.id)
        .then((t) => alive && setTelemetry(t))
        .catch(() => alive && setTelemetry(null));
    }

    return () => {
      alive = false;
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, [device.id, isCorsair]);

  // Modal: Escape closes, Tab stays inside, focus returns to the gear button.
  useEffect(() => {
    if (!settingsOpen) return;
    const dialog = dialogRef.current;
    dialog?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setSettingsOpen(false);
        return;
      }
      if (e.key !== "Tab" || !dialog) return;
      const items = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === dialog)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    const gear = gearRef.current;
    return () => {
      document.removeEventListener("keydown", onKey, true);
      gear?.focus();
    };
  }, [settingsOpen]);

  const update = (patch: Partial<HeadsetConfig>) => {
    if (!cfg) return;
    const next = { ...cfg, ...patch };
    setCfg(next);
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      setHeadsetConfig(device.id, next)
        .then((res) => notify(res.message))
        .catch((e) => notify(`Save failed: ${String(e)}`));
    }, 180);
  };

  const setBandsLocal = (next: number[]) => {
    bandsRef.current = next;
    setBands10(next);
  };

  const commitBands = () => update({ eq_preset: "custom", eq_bands: [...bandsRef.current] });

  /** Compute bands after moving band idx to val. base is the snapshot to apply deltas to when linked. */
  const moveBand = (idx: number, val: number, base: number[]): number[] => {
    if (!linkSliders) return base.map((v, i) => (i === idx ? clampDb(val) : v));
    let delta = val - base[idx];
    const maxUp = Math.min(...base.map((v) => EQ_MAX - v));
    const maxDown = Math.min(...base.map((v) => v - EQ_MIN));
    delta = Math.max(-maxDown, Math.min(maxUp, delta));
    return base.map((v) => v + delta);
  };

  const dbFromPointer = (clientY: number): number => {
    const rect = plotRef.current?.getBoundingClientRect();
    if (!rect || rect.height === 0) return 0;
    const t = (clientY - rect.top) / rect.height;
    return clampDb(Math.round(EQ_MAX - t * (EQ_MAX - EQ_MIN)));
  };

  const onColPointerDown = (idx: number) => (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
    dragStart.current = [...bandsRef.current];
    setDragIdx(idx);
    setBandsLocal(moveBand(idx, dbFromPointer(e.clientY), dragStart.current));
  };
  const onColPointerMove = (idx: number) => (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragIdx !== idx) return;
    setBandsLocal(moveBand(idx, dbFromPointer(e.clientY), dragStart.current));
  };
  const endDrag = (idx: number) => (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragIdx !== idx) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setDragIdx(null);
    commitBands();
  };
  const onColKey = (idx: number) => (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 3 : 1;
    let target: number | null = null;
    if (e.key === "ArrowUp" || e.key === "ArrowRight") target = bandsRef.current[idx] + step;
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft") target = bandsRef.current[idx] - step;
    else if (e.key === "Home") target = EQ_MIN;
    else if (e.key === "End") target = EQ_MAX;
    if (target === null) return;
    e.preventDefault();
    const next = moveBand(idx, clampDb(target), bandsRef.current);
    setBandsLocal(next);
    update({ eq_preset: "custom", eq_bands: [...next] });
  };

  const applyPreset = (id: string) => {
    const preset = ICUE_PRESETS[id];
    if (!preset) return;
    setBandsLocal([...preset.bands10]);
    update({ eq_preset: id, eq_bands: [...preset.bands10] });
  };

  if (error) {
    return (
      <div className="max-w-3xl w-full mx-auto p-8">
        <div className="rounded-xl border border-[var(--accent)] bg-[var(--bg-panel)] p-5 text-sm" role="alert">
          Could not load headset settings: {error}
        </div>
      </div>
    );
  }
  if (!cfg) {
    return <div className="p-8 text-sm text-[var(--fg-muted)]">Loading headset settings...</div>;
  }

  const usbLive = Boolean(telemetry?.connected);
  const battery = telemetry?.battery_percent ?? null;
  const isCustom = !ICUE_PRESETS[cfg.eq_preset];
  const activePresetLabel = ICUE_PRESETS[cfg.eq_preset]?.label ?? "Custom EQ";

  // EQ graph geometry: viewBox 1000 x 100, band centers at (i + 0.5) / 10.
  const pts: Array<[number, number]> = bands10.map((db, i) => [((i + 0.5) / 10) * 1000, 50 - (db / EQ_MAX) * 50]);
  const curve = smoothPath(pts);
  const fill = `${curve} L ${pts[pts.length - 1][0]} 100 L ${pts[0][0]} 100 Z`;

  const navItems: Array<[HeadsetSection, string]> = [
    ["equalizer", "Equalizer"],
    ["mic", "Mic & Noise Gate"],
    ["lighting", "Lighting Effects"],
  ];

  const fader = (value: number, onChange: (n: number) => void, label: string) => (
    <input
      type="range"
      min={0}
      max={100}
      value={value}
      aria-label={label}
      onChange={(e) => onChange(Number(e.target.value))}
      className="hs-vfader"
      style={{ ["--fill" as string]: `${value}%` }}
    />
  );

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[var(--bg-root)] animate-view-in">
      {/* Top bar */}
      <div className="h-14 shrink-0 px-6 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="hs-focus h-8 w-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--fg-primary)] text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] flex items-center justify-center transition-colors duration-150"
            aria-label="Back to Devices"
            title="Back to Devices"
          >
            <IconArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold tracking-[-0.02em] truncate">{device.name}</h1>
            <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--fg-muted)] tabular">
              USB {device.vendor_id.toString(16).toUpperCase().padStart(4, "0")}:
              {device.product_id.toString(16).toUpperCase().padStart(4, "0")} ·{" "}
              {usbLive ? "Corsair HID live" : device.wireless ? "Wireless" : "USB"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {battery !== null && (
            <div className="h-8 px-3 rounded-lg bg-[var(--bg-panel)] border border-[var(--border-hairline)] flex items-center gap-2 text-xs tabular">
              <span className={battery <= 20 ? "text-[var(--accent)]" : "text-[var(--fg-secondary)]"}>
                <IconBattery percent={battery} charging={Boolean(telemetry?.charging)} />
              </span>
              <span className="text-[var(--fg-primary)] font-semibold">{battery}%</span>
              {telemetry?.charging && <span className="text-[11px] text-[var(--fg-muted)]">Charging</span>}
              {telemetry?.mic_up && (
                <span className="text-[11px] text-[var(--fg-muted)] border-l border-[var(--border-hairline)] pl-2">Mic up</span>
              )}
            </div>
          )}
          {isCorsair && (
            <button
              type="button"
              onClick={refreshTelemetry}
              aria-label="Refresh battery and mic status"
              title="Refresh battery and mic status"
              className="hs-focus h-8 w-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--fg-primary)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] flex items-center justify-center transition-colors duration-150"
            >
              <IconRefresh className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 flex flex-col p-6 gap-4 min-h-0 overflow-y-auto max-w-[1280px] w-full mx-auto">
        {/* Nav card + stage */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <aside className="lg:col-span-3 bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
              <span className="text-sm font-semibold truncate">{device.name}</span>
              <button
                ref={gearRef}
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Open device settings"
                title="Device Settings"
                className="hs-focus w-8 h-8 rounded-lg flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150"
              >
                <IconGear />
              </button>
            </div>
            <nav className="space-y-1" aria-label="Headset sections">
              {navItems.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSection(id)}
                  aria-current={section === id ? "page" : undefined}
                  className={`hs-focus w-full px-3 py-2.5 rounded-lg text-left text-sm font-medium transition-colors duration-150 ${
                    section === id
                      ? "bg-[var(--bg-elevated)] text-[var(--fg-primary)] shadow-[inset_2px_0_0_var(--accent)]"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--bg-elevated)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>
          </aside>

          <div className="lg:col-span-9 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-2xl flex items-center justify-center min-h-[300px] relative overflow-hidden p-6">
            <div className="stage-spot" aria-hidden />
            {imgSrc && (
              <img
                src={imgSrc}
                alt={device.name}
                draggable={false}
                className="hero-render relative z-[1] h-64 w-auto object-contain"
              />
            )}
            <div className="hero-floor" aria-hidden />
          </div>
        </div>

        {/* EQUALIZER */}
        {section === "equalizer" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <Card title="General" className="lg:col-span-3">
              <div className="flex-1 grid grid-cols-2 gap-3">
                {[
                  { icon: <IconMic />, label: "Mic Vol", value: cfg.mic_gain, set: (n: number) => update({ mic_gain: n }), ticks: false },
                  { icon: <IconEar />, label: "Sidetone", value: cfg.sidetone, set: (n: number) => update({ sidetone: n }), ticks: true },
                ].map((f) => (
                  <div key={f.label} className="flex flex-col items-center gap-2">
                    <span className="text-[var(--fg-muted)]">{f.icon}</span>
                    <div className="relative flex items-stretch gap-1.5 h-32">
                      {fader(f.value, f.set, f.label)}
                      {f.ticks && (
                        <div className="relative w-2" aria-hidden>
                          {[0, 25, 50, 75, 100].map((t) => (
                            <span
                              key={t}
                              className="absolute left-0 h-px w-2 bg-[var(--fg-muted)] opacity-60"
                              style={{ bottom: `calc(${t}% * 0.88 + 6%)` }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="text-[11px] text-[var(--fg-muted)] tabular text-center leading-tight">
                      {f.label}
                      <br />
                      <span className="text-[var(--fg-primary)]">{f.value}%</span>
                    </span>
                  </div>
                ))}
              </div>
              <div className="space-y-2.5 pt-3 border-t border-[var(--border-hairline)]">
                <div className="flex items-center justify-between text-xs text-[var(--fg-secondary)]">
                  <span>Noise Gate</span>
                  <Toggle on={cfg.noise_gate} onChange={() => update({ noise_gate: !cfg.noise_gate })} label="Noise Gate" />
                </div>
                <button
                  type="button"
                  aria-pressed={cfg.surround}
                  onClick={() => update({ surround: !cfg.surround })}
                  className={`hs-focus w-full h-9 rounded-lg text-xs font-semibold border transition-colors duration-150 ${
                    cfg.surround
                      ? "bg-[var(--bg-elevated)] border-[var(--accent)] text-[var(--fg-primary)]"
                      : "bg-[var(--bg-root)] border-[var(--border-hairline)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]"
                  }`}
                >
                  Surround Sound: {cfg.surround ? "On" : "Stereo"}
                </button>
              </div>
            </Card>

            <Card
              title="EQ Presets"
              className="lg:col-span-3"
              right={
                <button
                  type="button"
                  onClick={() => {
                    if (!isCustom) update({ eq_preset: "custom", eq_bands: [...bandsRef.current] });
                  }}
                  aria-label="Start a custom EQ from the current curve"
                  title="Start a custom EQ from the current curve"
                  className="hs-focus w-8 h-8 rounded-lg accent-bg flex items-center justify-center active:scale-95 transition-transform duration-150"
                >
                  <IconPlus className="w-3.5 h-3.5" />
                </button>
              }
            >
              <ul className="space-y-1 flex-1">
                {Object.entries(ICUE_PRESETS).map(([id, preset]) => {
                  const active = cfg.eq_preset === id;
                  return (
                    <li
                      key={id}
                      className={`px-3 py-2 rounded-lg flex items-center justify-between gap-3 transition-colors duration-150 ${
                        active
                          ? "bg-[var(--bg-elevated)] text-[var(--fg-primary)] shadow-[inset_2px_0_0_var(--accent)]"
                          : "text-[var(--fg-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--fg-primary)]"
                      }`}
                    >
                      <span className="text-sm font-medium truncate">{preset.label}</span>
                      <Toggle on={active} onChange={() => !active && applyPreset(id)} label={preset.label} />
                    </li>
                  );
                })}
                {isCustom && (
                  <li className="px-3 py-2 rounded-lg flex items-center justify-between gap-3 bg-[var(--bg-elevated)] text-[var(--fg-primary)] shadow-[inset_2px_0_0_var(--accent)]">
                    <span className="text-sm font-medium truncate">Custom EQ</span>
                    <Toggle on onChange={() => undefined} label="Custom EQ" />
                  </li>
                )}
              </ul>
            </Card>

            <Card
              title={activePresetLabel}
              className="lg:col-span-6"
              right={
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-xs text-[var(--fg-secondary)]">
                    Link EQ Sliders
                    <Toggle on={linkSliders} onChange={() => setLinkSliders((v) => !v)} label="Link EQ Sliders" />
                  </label>
                  <button
                    type="button"
                    onClick={() => applyPreset("flat")}
                    className="hs-focus h-8 px-3 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-root)] border border-[var(--border-hairline)] text-xs text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] inline-flex items-center gap-1.5 transition-colors duration-150"
                  >
                    <IconReset className="w-3 h-3" />
                    Restore to Default
                  </button>
                </div>
              }
            >
              <div className="flex-1 flex flex-col gap-1.5 select-none">
                <div className="flex-1 grid grid-cols-[44px_1fr_44px] gap-2 min-h-[190px]">
                  {[0, 1].map((side) => (
                    <div
                      key={side}
                      className={`relative my-3 text-[11px] text-[var(--fg-muted)] tabular ${side === 0 ? "text-right" : "text-left"}`}
                      style={side === 1 ? { gridColumn: 3 } : undefined}
                      aria-hidden
                    >
                      <span className="absolute inset-x-0 top-0 -translate-y-1/2">+12 dB</span>
                      <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-[var(--fg-secondary)]">0 dB</span>
                      <span className="absolute inset-x-0 bottom-0 translate-y-1/2">-12 dB</span>
                    </div>
                  ))}
                  <div className="relative my-3" ref={plotRef} style={{ gridColumn: 2, gridRow: 1 }}>
                    <div className="absolute inset-x-0 top-1/2 h-px bg-white/70" aria-hidden />
                    <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden>
                      <defs>
                        <linearGradient id="hsEqFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.45" />
                          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>
                      <path d={fill} fill="url(#hsEqFill)" />
                      <path d={curve} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                    </svg>
                    <div className="absolute inset-0 grid grid-cols-10" role="group" aria-label="10-band equalizer">
                      {bands10.map((db, idx) => (
                        <div
                          key={EQ_BANDS_10[idx]}
                          role="slider"
                          tabIndex={0}
                          aria-label={`${EQ_BANDS_10[idx]} Hz`}
                          aria-orientation="vertical"
                          aria-valuemin={EQ_MIN}
                          aria-valuemax={EQ_MAX}
                          aria-valuenow={db}
                          aria-valuetext={fmtDb(db)}
                          data-drag={dragIdx === idx}
                          className="hs-eq-col"
                          onPointerDown={onColPointerDown(idx)}
                          onPointerMove={onColPointerMove(idx)}
                          onPointerUp={endDrag(idx)}
                          onPointerCancel={endDrag(idx)}
                          onKeyDown={onColKey(idx)}
                        >
                          <div className="hs-rail" />
                          <div className="hs-thumb" style={{ top: `${50 - (db / EQ_MAX) * 50}%` }} />
                          <div className="hs-tip tabular" style={{ top: `${50 - (db / EQ_MAX) * 50}%` }}>
                            {fmtDb(db)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-[44px_1fr_44px] gap-2">
                  <span />
                  <div className="grid grid-cols-10 text-center text-[11px] text-[var(--fg-muted)] tabular">
                    {EQ_BANDS_10.map((f) => (
                      <span key={f}>{f}</span>
                    ))}
                  </div>
                  <span />
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* MIC */}
        {section === "mic" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card title="Microphone and Sidetone" className="min-h-0">
              {[
                { label: `Sidetone${usbLive ? " (USB live)" : ""}`, value: cfg.sidetone, set: (n: number) => update({ sidetone: n }) },
                { label: "Microphone Gain", value: cfg.mic_gain, set: (n: number) => update({ mic_gain: n }) },
              ].map((s) => (
                <div key={s.label} className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--fg-secondary)]">{s.label}</span>
                    <span className="tabular">{s.value}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={s.value}
                    aria-label={s.label}
                    onChange={(e) => s.set(Number(e.target.value))}
                    className="hw-slider"
                  />
                </div>
              ))}
              <div className="flex items-center justify-between pt-3 border-t border-[var(--border-hairline)] text-xs text-[var(--fg-secondary)]">
                <span>Noise Gate</span>
                <Toggle on={cfg.noise_gate} onChange={() => update({ noise_gate: !cfg.noise_gate })} label="Noise Gate" />
              </div>
            </Card>
          </div>
        )}

        {/* LIGHTING */}
        {section === "lighting" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {isCorsair ? (
              <Card title="Earcup Lighting" className="min-h-0">
                <div className="flex items-center justify-between gap-4">
                  <p className="text-xs text-[var(--fg-muted)] max-w-[28ch]">
                    {usbLive
                      ? "Turns the earcup LEDs on or off over USB."
                      : "Connect the headset over USB to change the LEDs."}
                  </p>
                  <Toggle
                    on={cfg.lighting_mode !== "off"}
                    onChange={() => update({ lighting_mode: cfg.lighting_mode === "off" ? "fixed" : "off" })}
                    label="Earcup LEDs"
                  />
                </div>
                <p className="text-xs text-[var(--fg-muted)] pt-3 border-t border-[var(--border-hairline)]">
                  Color and effects are not available here. Use the OpenRGB tab for those.
                </p>
              </Card>
            ) : (
              <Card title="Lighting Effects" className="min-h-0 items-center text-center">
                <LightingIllustration />
                <p className="text-sm text-[var(--fg-secondary)] max-w-[34ch]">
                  Lighting is controlled by another app or is not supported on this device. Use the OpenRGB tab to control it.
                </p>
              </Card>
            )}
          </div>
        )}
      </div>

      {/* DEVICE SETTINGS MODAL */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={`Device Settings for ${device.name}`}
            tabIndex={-1}
            className="w-full max-w-2xl bg-[var(--bg-panel)] border border-[var(--border-strong)] rounded-2xl overflow-hidden shadow-2xl animate-modal-in outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between">
              <span className="text-sm font-semibold text-[var(--fg-primary)]">Device Settings</span>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Close device settings"
                className="hs-focus w-8 h-8 rounded-md flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150"
              >
                <IconWinClose />
              </button>
            </div>

            <div className="grid grid-cols-[180px_1fr] min-h-[260px]">
              <div className="p-3 border-r border-[var(--border-hairline)]">
                <div className="rounded-xl bg-[var(--bg-elevated)] shadow-[inset_2px_0_0_var(--accent)] p-3 flex flex-col items-center gap-2 text-center">
                  {imgSrc && <img src={imgSrc} alt="" draggable={false} className="h-16 w-auto object-contain" />}
                  <span className="text-xs font-medium text-[var(--fg-primary)]">{device.name}</span>
                </div>
              </div>

              <div className="p-5 space-y-4 text-sm">
                <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--border-hairline)]">
                  <span className="text-[var(--fg-secondary)]">Status</span>
                  <span className="flex items-center gap-2 tabular text-[var(--fg-primary)]">
                    {battery !== null ? (
                      <>
                        <IconBattery percent={battery} charging={Boolean(telemetry?.charging)} />
                        {battery}%{telemetry?.charging ? " (Charging)" : ""}
                      </>
                    ) : (
                      "Connected"
                    )}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[var(--fg-primary)] font-medium">Voice Prompts</p>
                    <p className="text-[11px] text-[var(--fg-muted)]">{usbLive ? "Applied to the headset over USB" : "Saved, applied when connected over USB"}</p>
                  </div>
                  <Toggle on={cfg.voice_prompts} onChange={() => update({ voice_prompts: !cfg.voice_prompts })} label="Voice Prompts" />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[var(--fg-primary)] font-medium">Auto-Shutoff</p>
                    <p className="text-[11px] text-[var(--fg-muted)]">Power off after idle (min)</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={cfg.auto_off_minutes}
                      disabled={cfg.auto_off_minutes <= 0}
                      aria-label="Auto-shutoff after minutes"
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (e.target.value !== "" && Number.isFinite(n)) {
                          update({ auto_off_minutes: Math.max(1, Math.min(120, Math.round(n))) });
                        }
                      }}
                      className="hs-focus w-20 h-8 px-2.5 rounded-lg bg-[var(--bg-root)] border border-[var(--border-hairline)] text-xs text-center tabular disabled:opacity-40"
                    />
                    <Toggle
                      on={cfg.auto_off_minutes > 0}
                      onChange={() => update({ auto_off_minutes: cfg.auto_off_minutes > 0 ? 0 : 30 })}
                      label="Auto-Shutoff"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-[var(--border-hairline)] text-[11px] text-[var(--fg-muted)]">
              Settings apply automatically and do not follow profiles.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
