import React, { useEffect, useRef, useState } from "react";
import { getCorsairTelemetry, getHeadsetConfig, setHeadsetConfig } from "../api";
import type { CorsairHeadsetTelemetry, DeviceSummary, HeadsetConfig } from "../types";
import { resolveDeviceImage } from "./HardwareStage";
import { IconArrowLeft, IconPlus, IconRefresh, IconReset, IconWinClose } from "./Icons";

interface HeadsetViewProps {
  device: DeviceSummary;
  onBack: () => void;
  notify: (msg: string) => void;
}

type HeadsetSection = "equalizer" | "lighting" | "mic";

const EQ_BANDS_10 = ["32", "64", "125", "250", "500", "1k", "2k", "4k", "8k", "16k"];

const ICUE_PRESETS: Record<string, { label: string; bands10: number[] }> = {
  flat: { label: "Pure Direct", bands10: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  cinema: { label: "Movie Theater", bands10: [4, 5, 3, 1, -1, 0, 2, 3, 4, 3] },
  fps: { label: "FPS Competition", bands10: [-4, -3, -2, 0, 1, 3, 5, 5, 3, 2] },
  vocal: { label: "Clear Chat", bands10: [-4, -3, -1, 1, 3, 4, 4, 2, 0, -1] },
  bass: { label: "Bass Boost", bands10: [7, 6, 4, 2, 0, 0, 0, 0, 0, 0] },
};

const SWATCHES = ["#E61919", "#0099FF", "#FFFFFF", "#F59E0B", "#10B981", "#A855F7"];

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

const PillSwitch: React.FC<{ on: boolean; onClick: () => void; label: string }> = ({
  on,
  onClick,
  label,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    onClick={onClick}
    className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
      on ? "bg-[#10B981] justify-end" : "bg-[#2C2C34] justify-start"
    }`}
  >
    <span className="w-4 h-4 rounded-full bg-white shadow" />
  </button>
);

export const HeadsetView: React.FC<HeadsetViewProps> = ({ device, onBack, notify }) => {
  const [cfg, setCfg] = useState<HeadsetConfig | null>(null);
  const [bands10, setBands10] = useState<number[]>(ICUE_PRESETS.flat.bands10);
  const [linkSliders, setLinkSliders] = useState(false);
  const [section, setSection] = useState<HeadsetSection>("equalizer");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [telemetry, setTelemetry] = useState<CorsairHeadsetTelemetry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const saveTimer = useRef<number | null>(null);

  const isCorsair = device.vendor_id === 0x1b1c;
  const imgSrc =
    device.custom_image ||
    resolveDeviceImage(device.product_id, "top", device.vendor_id, "headset", device.name);

  const refreshTelemetry = () => {
    if (!isCorsair) return;
    getCorsairTelemetry(device.id)
      .then((t) => setTelemetry(t))
      .catch(() => setTelemetry(null));
  };

  useEffect(() => {
    let alive = true;
    getHeadsetConfig(device.id)
      .then((c) => {
        if (!alive) return;
        setCfg(c);
        const preset = ICUE_PRESETS[c.eq_preset];
        setBands10(preset ? [...preset.bands10] : normalize10Bands(c.eq_bands));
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

  const handleBandChange = (idx: number, val: number) => {
    const delta = val - (bands10[idx] ?? 0);
    const next = linkSliders
      ? bands10.map((v) => Math.max(-12, Math.min(12, v + delta)))
      : bands10.map((v, i) => (i === idx ? val : v));
    setBands10(next);
    update({ eq_preset: "custom", eq_bands: next });
  };

  if (error) {
    return (
      <div className="max-w-3xl w-full mx-auto p-8">
        <div className="rounded-xl border border-[#E61919] bg-[#1A0D0E] p-5 text-sm">
          Could not load headset settings: {error}
        </div>
      </div>
    );
  }
  if (!cfg) {
    return <div className="p-8 text-sm text-[var(--fg-muted)]">Loading headset settings...</div>;
  }

  const usbLive = Boolean(telemetry?.connected);
  const activePresetLabel = ICUE_PRESETS[cfg.eq_preset]?.label ?? "Custom EQ";

  // SVG area curve path for the 10-band EQ graph
  const eqPoints = bands10
    .map((db, i) => {
      const x = 16 + (i / 9) * 568;
      const y = 70 - (db / 12) * 56;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const eqArea = `16,132 ${eqPoints} 584,132`;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[var(--bg-root)] animate-view-in">
      {/* Top Bar */}
      <div className="h-14 shrink-0 px-6 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="h-8 w-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--fg-primary)] text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] flex items-center justify-center transition-colors"
            title="Back to Devices"
          >
            <IconArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold tracking-[-0.02em] uppercase truncate">
              {device.name}
            </h1>
            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--fg-muted)] tabular">
              USB {device.vendor_id.toString(16).toUpperCase().padStart(4, "0")}:
              {device.product_id.toString(16).toUpperCase().padStart(4, "0")} ·{" "}
              {usbLive ? "CORSAIR HID LIVE" : device.wireless ? "WIRELESS" : "USB"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {telemetry?.battery_percent !== null && telemetry?.battery_percent !== undefined && (
            <div className="h-8 px-3 rounded-lg bg-[var(--bg-panel)] border border-[var(--border-hairline)] flex items-center gap-2 font-mono text-xs tabular">
              <span
                className={`w-2 h-2 rounded-full ${
                  telemetry.battery_percent <= 20 ? "bg-[#E61919]" : "bg-[#10B981]"
                }`}
              />
              <span className="text-[var(--fg-primary)] font-semibold">
                {telemetry.battery_percent}%
              </span>
              {telemetry.charging && (
                <span className="text-[10px] text-[#10B981]">CHARGING</span>
              )}
              {telemetry.mic_up && (
                <span className="text-[10px] text-[#E61919] border-l border-[var(--border-hairline)] pl-2">
                  MIC UP
                </span>
              )}
            </div>
          )}
          {isCorsair && (
            <button
              type="button"
              onClick={refreshTelemetry}
              title="Refresh live USB battery and mic status"
              className="h-8 w-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--fg-primary)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] flex items-center justify-center"
            >
              <IconRefresh className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="h-8 px-3.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--fg-primary)] font-mono text-[11px] text-[var(--fg-primary)]"
          >
            Device Settings
          </button>
        </div>
      </div>

      {/* Main iCUE Layout: Left Section Rail + Center Stage + Bottom 3-Card Dock */}
      <div className="flex-1 flex flex-col p-6 gap-5 min-h-0 overflow-y-auto max-w-[1280px] w-full mx-auto">
        {/* Top Row: iCUE Left Nav Card + Floating Studio Headset Stage */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <aside className="lg:col-span-3 bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-xl p-4 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.06em] truncate">
                  {device.name}
                </span>
              </div>
              <nav className="space-y-1">
                {(
                  [
                    ["equalizer", "Equalizer"],
                    ["mic", "Mic & Noise Gate"],
                    ["lighting", "Lighting Effects"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSection(id)}
                    className={`w-full px-3 py-2 rounded-lg text-left text-xs font-medium transition-colors ${
                      section === id
                        ? "bg-[var(--bg-elevated)] text-[var(--fg-primary)] border-l-2 accent-border"
                        : "text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--bg-elevated)]/50"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </nav>
            </div>

            <div className="pt-3 border-t border-[var(--border-hairline)] font-mono text-[10px] text-[var(--fg-muted)] space-y-1">
              <p>SIDETONE: {cfg.sidetone}% {usbLive ? "(USB LIVE)" : ""}</p>
              <p>EQ: {activePresetLabel.toUpperCase()}</p>
            </div>
          </aside>

          {/* Center Studio Product Stage */}
          <div className="lg:col-span-9 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl flex items-center justify-center min-h-[300px] relative overflow-hidden p-6">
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

        {/* BOTTOM DOCK — EQUALIZER (1:1 iCUE 3-CARD DOCK) */}
        {section === "equalizer" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Card 1: General Vertical Faders (Mic Vol + Sidetone + 7.1 Surround) */}
            <section className="lg:col-span-3 bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-xl p-4 flex flex-col justify-between gap-4">
              <p className="text-xs font-semibold text-[var(--fg-primary)]">General</p>

              <div className="grid grid-cols-2 gap-3 h-40 items-center">
                <div className="flex flex-col items-center h-full justify-between">
                  <div className="h-28 flex items-center">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={cfg.mic_gain}
                      onChange={(e) => update({ mic_gain: Number(e.target.value) })}
                      className="v-fader accent-[var(--accent)]"
                    />
                  </div>
                  <span className="font-mono text-[10px] text-[var(--fg-muted)] tabular">
                    Mic Vol · {cfg.mic_gain}%
                  </span>
                </div>

                <div className="flex flex-col items-center h-full justify-between">
                  <div className="h-28 flex items-center">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={cfg.sidetone}
                      onChange={(e) => update({ sidetone: Number(e.target.value) })}
                      className="v-fader accent-[var(--accent)]"
                    />
                  </div>
                  <span className="font-mono text-[10px] text-[var(--fg-muted)] tabular">
                    Sidetone · {cfg.sidetone}%
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[var(--border-hairline)]">
                <div className="flex items-center justify-between text-[11px] text-[var(--fg-secondary)]">
                  <span>Noise Gate</span>
                  <PillSwitch
                    on={cfg.noise_gate}
                    onClick={() => update({ noise_gate: !cfg.noise_gate })}
                    label="Noise Gate"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => update({ surround: !cfg.surround })}
                  className={`w-full h-8 rounded-lg font-mono text-[11px] font-semibold border transition-colors ${
                    cfg.surround
                      ? "bg-[var(--bg-elevated)] accent-border text-[var(--fg-primary)]"
                      : "bg-[var(--bg-root)] border-[var(--border-hairline)] text-[var(--fg-muted)]"
                  }`}
                >
                  7.1 Surround Sound {cfg.surround ? "· ON" : "· STEREO"}
                </button>
              </div>
            </section>

            {/* Card 2: EQ Presets with Toggle Switches */}
            <section className="lg:col-span-3 bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[var(--fg-primary)]">EQ Presets</p>
                <button
                  type="button"
                  onClick={() => {
                    setBands10(ICUE_PRESETS.flat.bands10);
                    update({ eq_preset: "flat", eq_bands: [...ICUE_PRESETS.flat.bands10] });
                  }}
                  title="New flat preset"
                  className="w-7 h-7 rounded-lg accent-bg flex items-center justify-center active:scale-95 transition-transform"
                >
                  <IconPlus className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-1.5 flex-1">
                {Object.entries(ICUE_PRESETS).map(([id, preset]) => {
                  const active = cfg.eq_preset === id;
                  return (
                    <div
                      key={id}
                      onClick={() => {
                        setBands10([...preset.bands10]);
                        update({ eq_preset: id, eq_bands: [...preset.bands10] });
                      }}
                      className={`px-3 py-2 rounded-lg flex items-center justify-between cursor-pointer transition-colors ${
                        active
                          ? "bg-[var(--bg-elevated)] text-[var(--fg-primary)]"
                          : "text-[var(--fg-muted)] hover:bg-[var(--bg-elevated)]/40 hover:text-[var(--fg-primary)]"
                      }`}
                    >
                      <span className="text-xs font-medium">{preset.label}</span>
                      <div onClick={(e) => e.stopPropagation()}>
                        <PillSwitch
                          on={active}
                          onClick={() => {
                            setBands10([...preset.bands10]);
                            update({ eq_preset: id, eq_bands: [...preset.bands10] });
                          }}
                          label={preset.label}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Card 3: 10-Band Vertical Graphic Equalizer with Shaded Area Curve */}
            <section className="lg:col-span-6 bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[var(--fg-primary)]">{activePresetLabel}</p>
                <span className="font-mono text-[10px] text-[var(--fg-muted)]">
                  +12 dB / -12 dB · 10-BAND GRAPHIC EQ
                </span>
              </div>

              <div className="relative h-40 w-full select-none">
                {/* Shaded Area Curve Backdrop */}
                <svg
                  viewBox="0 0 600 140"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <defs>
                    <linearGradient id="eqFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  <line x1="0" y1="70" x2="600" y2="70" stroke="#2C2C34" strokeWidth="1" strokeDasharray="3 3" />
                  <polygon points={eqArea} fill="url(#eqFill)" />
                  <polyline points={eqPoints} fill="none" stroke="var(--fg-primary)" strokeWidth="1.5" strokeOpacity="0.7" />
                </svg>

                {/* 10 Vertical Faders */}
                <div className="relative z-10 grid grid-cols-10 h-full items-center px-1">
                  {bands10.map((db, idx) => (
                    <div key={EQ_BANDS_10[idx]} className="flex flex-col items-center h-full justify-between">
                      <span className="font-mono text-[9px] text-[var(--fg-muted)] tabular">
                        {db > 0 ? `+${db}` : db}
                      </span>
                      <div className="h-28 flex items-center">
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          step={1}
                          value={db}
                          onChange={(e) => handleBandChange(idx, Number(e.target.value))}
                          className="v-fader accent-[var(--accent)]"
                        />
                      </div>
                      <span className="font-mono text-[10px] text-[var(--fg-muted)]">
                        {EQ_BANDS_10[idx]}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-hairline)]">
                <div className="flex items-center gap-2.5 text-xs text-[var(--fg-secondary)]">
                  <span>Link EQ Sliders</span>
                  <PillSwitch
                    on={linkSliders}
                    onClick={() => setLinkSliders((v) => !v)}
                    label="Link EQ Sliders"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBands10(ICUE_PRESETS.flat.bands10);
                    update({ eq_preset: "flat", eq_bands: [...ICUE_PRESETS.flat.bands10] });
                  }}
                  className="h-7 px-3 rounded-lg bg-[var(--bg-elevated)] hover:bg-[#24242C] border border-[var(--border-hairline)] font-mono text-[10px] text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] inline-flex items-center gap-1.5"
                >
                  <IconReset className="w-3 h-3" />
                  Restore to Default
                </button>
              </div>
            </section>
          </div>
        )}

        {/* MIC & NOISE GATE SECTION */}
        {section === "mic" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-4">
              <p className="text-sm font-semibold">Microphone &amp; Sidetone</p>
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--fg-secondary)]">Hardware Sidetone {usbLive ? "(USB Live)" : ""}</span>
                  <span className="font-mono tabular">{cfg.sidetone}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={cfg.sidetone}
                  onChange={(e) => update({ sidetone: Number(e.target.value) })}
                  className="hw-slider"
                />
              </div>
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--fg-secondary)]">Microphone Gain</span>
                  <span className="font-mono tabular">{cfg.mic_gain}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={cfg.mic_gain}
                  onChange={(e) => update({ mic_gain: Number(e.target.value) })}
                  className="hw-slider"
                />
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-hairline)] text-xs">
                <span className="text-[var(--fg-secondary)]">Noise Removal / Gate</span>
                <PillSwitch
                  on={cfg.noise_gate}
                  onClick={() => update({ noise_gate: !cfg.noise_gate })}
                  label="Noise Gate"
                />
              </div>
            </section>
          </div>
        )}

        {/* LIGHTING EFFECTS SECTION */}
        {section === "lighting" && (
          <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-xl p-5 max-w-xl space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold">Earcup Lighting</p>
                <p className="text-xs text-[var(--fg-muted)] mt-0.5">
                  {usbLive
                    ? "Writes live LED power state to Corsair Void Elite Wireless over USB."
                    : "Saved in local headset profile."}
                </p>
              </div>
              <PillSwitch
                on={cfg.lighting_mode !== "off"}
                onClick={() =>
                  update({ lighting_mode: cfg.lighting_mode === "off" ? "fixed" : "off" })
                }
                label="Earcup LEDs"
              />
            </div>

            <div className="flex items-center gap-2.5">
              <input
                type="color"
                value={cfg.lighting_color}
                onChange={(e) => update({ lighting_mode: "fixed", lighting_color: e.target.value })}
                className="w-9 h-9 rounded-lg bg-[var(--bg-root)] border border-[var(--border-hairline)] cursor-pointer p-0.5"
              />
              {SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => update({ lighting_mode: "fixed", lighting_color: c })}
                  style={{ backgroundColor: c }}
                  className="w-7 h-7 rounded-full border border-[#3A3A46] active:scale-95 transition-transform"
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* iCUE DEVICE SETTINGS MODAL (Screenshot 4) */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-[var(--bg-panel)] border border-[var(--border-strong)] rounded-xl overflow-hidden shadow-2xl animate-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between">
              <span className="text-sm font-semibold text-[var(--fg-primary)]">
                Device Settings · {device.name}
              </span>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <IconWinClose />
              </button>
            </div>

            <div className="p-5 space-y-5 text-xs">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
                <span className="text-[var(--fg-secondary)]">Status / Battery</span>
                <span className="font-mono text-[var(--fg-primary)] tabular">
                  {telemetry?.battery_percent !== null && telemetry?.battery_percent !== undefined
                    ? `${telemetry.battery_percent}%${telemetry.charging ? " (Charging)" : ""}`
                    : "Connected"}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[var(--fg-primary)] font-medium">Voice Prompts</p>
                  <p className="text-[11px] text-[var(--fg-muted)]">
                    {usbLive ? "Live Corsair USB HID toggle" : "Saved to profile"}
                  </p>
                </div>
                <PillSwitch
                  on={cfg.voice_prompts}
                  onClick={() => update({ voice_prompts: !cfg.voice_prompts })}
                  label="Voice Prompts"
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[var(--fg-primary)] font-medium">Auto-Shutoff (minutes)</p>
                  <p className="text-[11px] text-[var(--fg-muted)]">
                    Power off headset after idle timeout
                  </p>
                </div>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={cfg.auto_off_minutes}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n)) {
                      update({ auto_off_minutes: Math.max(0, Math.min(120, Math.round(n))) });
                    }
                  }}
                  className="w-20 h-8 px-2.5 rounded-lg bg-[var(--bg-root)] border border-[var(--border-hairline)] font-mono text-xs text-center tabular"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
