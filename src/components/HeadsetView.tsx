import React, { useEffect, useRef, useState } from "react";
import { getCorsairTelemetry, getHeadsetConfig, setHeadsetConfig } from "../api";
import type { CorsairHeadsetTelemetry, DeviceSummary, HeadsetConfig } from "../types";
import { CustomSelect } from "./CustomSelect";
import { HardwareStage } from "./HardwareStage";
import { IconArrowLeft, IconRefresh } from "./Icons";
import { NumberStepper } from "./NumberStepper";

interface HeadsetViewProps {
  device: DeviceSummary;
  onBack: () => void;
  notify: (msg: string) => void;
}

const EQ_FREQS = ["60 Hz", "250 Hz", "1 kHz", "4 kHz", "12 kHz"];

const EQ_PRESETS: Record<string, { label: string; bands: number[] }> = {
  flat: { label: "Flat", bands: [0, 0, 0, 0, 0] },
  bass: { label: "Bass Boost", bands: [6, 3, 0, 0, 0] },
  fps: { label: "FPS Footsteps", bands: [-4, -2, 1, 5, 3] },
  vocal: { label: "Vocal Clarity", bands: [-3, 0, 3, 4, 1] },
  cinema: { label: "Cinema", bands: [5, 2, -1, 2, 4] },
};

const SWATCHES = ["#E61919", "#F2F2F5", "#F59E0B", "#10B981", "#3B82F6", "#A855F7"];

const Toggle: React.FC<{ on: boolean; onClick: () => void; label: string }> = ({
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
    className={`h-7 px-3.5 rounded-md font-mono text-[11px] font-semibold border transition-colors ${
      on
        ? "bg-[#E61919] border-[#E61919] text-[#F2F2F5]"
        : "bg-[#0B0B0C] border-[#26262C] text-[#9A9AA6]"
    }`}
  >
    {on ? "ON" : "OFF"}
  </button>
);

const Row: React.FC<{
  title: string;
  hint: string;
  liveTag?: boolean;
  children: React.ReactNode;
}> = ({ title, hint, liveTag, children }) => (
  <div className="p-4 flex flex-wrap items-center justify-between gap-4">
    <div className="min-w-0">
      <div className="flex items-center gap-2">
        <p className="text-sm font-medium text-[#F2F2F5]">{title}</p>
        {liveTag && (
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#1A0D0E] border border-[#E61919]/40 text-[#F2F2F5]">
            USB LIVE
          </span>
        )}
      </div>
      <p className="text-xs text-[#8C8C96] mt-0.5">{hint}</p>
    </div>
    {children}
  </div>
);

export const HeadsetView: React.FC<HeadsetViewProps> = ({ device, onBack, notify }) => {
  const [cfg, setCfg] = useState<HeadsetConfig | null>(null);
  const [telemetry, setTelemetry] = useState<CorsairHeadsetTelemetry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const saveTimer = useRef<number | null>(null);

  const isCorsair = device.vendor_id === 0x1b1c;

  const refreshTelemetry = () => {
    if (!isCorsair) return;
    getCorsairTelemetry(device.id)
      .then((t) => setTelemetry(t))
      .catch(() => setTelemetry(null));
  };

  useEffect(() => {
    let alive = true;
    getHeadsetConfig(device.id)
      .then((c) => alive && setCfg(c))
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
    setCfg((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        setHeadsetConfig(device.id, next)
          .then((res) => notify(res.message))
          .catch((e) => notify(`Save failed: ${String(e)}`));
      }, 200);
      return next;
    });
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
    return <div className="p-8 text-sm text-[#8C8C96]">Loading headset settings...</div>;
  }

  const usbLive = Boolean(telemetry?.connected);

  return (
    <div className="max-w-6xl w-full mx-auto p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#222226] pb-4 mb-6">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="h-9 px-3.5 rounded-lg border border-[#26262C] bg-[#111113] hover:border-[#F2F2F5] font-mono text-[11px] uppercase tracking-[0.08em] inline-flex items-center gap-2 active:scale-95 transition-transform"
          >
            <IconArrowLeft className="w-3.5 h-3.5" />
            Index
          </button>
          <div>
            <h1 className="text-xl font-semibold tracking-[-0.02em]">{device.name}</h1>
            <p className="font-mono text-[11px] text-[#8C8C96] tabular">
              USB {device.vendor_id.toString(16).toUpperCase().padStart(4, "0")}:
              {device.product_id.toString(16).toUpperCase().padStart(4, "0")} ·{" "}
              {device.wireless ? "Wireless" : "Wired"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isCorsair && (
            <button
              type="button"
              onClick={refreshTelemetry}
              title="Poll live battery and mic status"
              className="h-8 w-8 rounded-lg border border-[#26262C] bg-[#111113] hover:border-[#F2F2F5] text-[#9A9AA6] hover:text-[#F2F2F5] flex items-center justify-center active:scale-95 transition-transform"
            >
              <IconRefresh className="w-3.5 h-3.5" />
            </button>
          )}
          <span
            title={
              usbLive
                ? "Battery, mic boom state, sidetone, earcup LEDs, and voice prompts talk over USB HID. EQ and surround use PipeWire/EasyEffects on Linux."
                : "Settings save to your Tactile profile. Plug in a supported Corsair Void wireless receiver for live USB telemetry and sidetone."
            }
            className={`font-mono text-[11px] px-3 py-1.5 rounded-md border ${
              usbLive
                ? "border-[#E61919] bg-[#1A0D0E] text-[#F2F2F5]"
                : "border-[#3E3E48] text-[#B4B4BE]"
            }`}
          >
            {usbLive ? "Corsair USB Live" : "Saved to profile"}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-[#111113] border border-[#222226] rounded-xl p-6 flex flex-col items-center justify-center gap-6">
          <HardwareStage
            compact
            deviceName={device.name}
            productId={device.product_id}
            vendorId={device.vendor_id}
            kind="headset"
          />

          <div className="w-full grid grid-cols-2 gap-px bg-[#222226] border border-[#222226] rounded-lg overflow-hidden font-mono text-xs tabular">
            <div className="bg-[#0B0B0C] p-3">
              <p className="text-[11px] text-[#8C8C96]">Battery</p>
              <p className="text-[#F2F2F5] font-semibold mt-0.5">
                {telemetry?.battery_percent != null
                  ? `${telemetry.battery_percent}%${telemetry.charging ? " (Chg)" : ""}`
                  : device.battery_percent != null
                  ? `${device.battery_percent}%`
                  : "N/A"}
              </p>
            </div>
            <div className="bg-[#0B0B0C] p-3">
              <p className="text-[11px] text-[#8C8C96]">Mic Boom</p>
              <p className="text-[#F2F2F5] font-semibold mt-0.5">
                {telemetry
                  ? telemetry.mic_up
                    ? "Flipped Up (Muted)"
                    : "Active"
                  : cfg.mic_mute
                  ? "Muted"
                  : `${cfg.mic_gain}%`}
              </p>
            </div>
            <div className="bg-[#0B0B0C] p-3">
              <p className="text-[11px] text-[#8C8C96]">Sidetone</p>
              <p className="text-[#F2F2F5] font-semibold mt-0.5">{cfg.sidetone}%</p>
            </div>
            <div className="bg-[#0B0B0C] p-3">
              <p className="text-[11px] text-[#8C8C96]">Link</p>
              <p className="text-[#F2F2F5] font-semibold mt-0.5">
                {telemetry ? telemetry.raw_status : device.wireless ? "Wireless" : "USB"}
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 flex flex-col gap-6">
          <section className="bg-[#111113] border border-[#222226] rounded-xl overflow-hidden divide-y divide-[#222226]">
            <div className="px-4 py-2.5 bg-[#0E0E10] font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
              Microphone &amp; Hardware Controls
            </div>
            <Row
              title="Sidetone"
              hint="Monitor your own voice through the earcups."
              liveTag={usbLive}
            >
              <div className="flex items-center gap-3 w-64">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={cfg.sidetone}
                  aria-label="Sidetone level"
                  onChange={(e) => update({ sidetone: Number(e.target.value) })}
                  className="hw-slider flex-1"
                />
                <span className="font-mono text-xs text-[#F2F2F5] w-10 text-right tabular">
                  {cfg.sidetone}%
                </span>
              </div>
            </Row>
            <Row
              title="Voice prompts"
              hint="Spoken headset announcements for mute, battery, and power."
              liveTag={usbLive}
            >
              <Toggle
                label="Voice prompts"
                on={cfg.voice_prompts}
                onClick={() => update({ voice_prompts: !cfg.voice_prompts })}
              />
            </Row>
            <Row title="Microphone gain" hint="Software input level before the noise gate.">
              <NumberStepper
                ariaLabel="Microphone gain"
                value={cfg.mic_gain}
                min={0}
                max={100}
                step={5}
                onChange={(v) => update({ mic_gain: v })}
                className="w-36"
              />
            </Row>
            <Row title="Noise gate" hint="Cuts keyboard and fan noise below threshold via PipeWire/EasyEffects.">
              <Toggle
                label="Noise gate"
                on={cfg.noise_gate}
                onClick={() => update({ noise_gate: !cfg.noise_gate })}
              />
            </Row>
            <Row title="Virtual surround" hint="Widens stereo output for positional audio via EasyEffects.">
              <Toggle
                label="Virtual surround"
                on={cfg.surround}
                onClick={() => update({ surround: !cfg.surround })}
              />
            </Row>
          </section>

          <section className="bg-[#111113] border border-[#222226] rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-[#0E0E10] border-b border-[#222226] flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
              <span>5-Band Equalizer</span>
              <span className="text-[10px]">Software / PipeWire DSP</span>
            </div>
            <div className="p-4 space-y-5">
              <CustomSelect
                ariaLabel="EQ preset"
                value={cfg.eq_preset}
                options={[
                  ...Object.entries(EQ_PRESETS).map(([value, p]) => ({ value, label: p.label })),
                  ...(EQ_PRESETS[cfg.eq_preset] ? [] : [{ value: cfg.eq_preset, label: "Custom" }]),
                ]}
                onChange={(v) => update({ eq_preset: v, eq_bands: EQ_PRESETS[v]?.bands ?? cfg.eq_bands })}
                className="w-56"
              />
              <div className="grid grid-cols-5 gap-4">
                {EQ_FREQS.map((f, i) => (
                  <div key={f} className="flex flex-col items-center gap-2">
                    <span className="font-mono text-xs text-[#F2F2F5] tabular">
                      {cfg.eq_bands[i] > 0 ? "+" : ""}
                      {cfg.eq_bands[i]} dB
                    </span>
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={1}
                      value={cfg.eq_bands[i]}
                      aria-label={`${f} gain`}
                      onChange={(e) => {
                        const bands = [...cfg.eq_bands];
                        bands[i] = Number(e.target.value);
                        update({ eq_bands: bands, eq_preset: "custom" });
                      }}
                      className="hw-slider"
                    />
                    <span className="font-mono text-[11px] text-[#8C8C96]">{f}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="bg-[#111113] border border-[#222226] rounded-xl overflow-hidden divide-y divide-[#222226]">
            <div className="px-4 py-2.5 bg-[#0E0E10] font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
              Lighting &amp; Power
            </div>
            <Row
              title="Earcup LEDs"
              hint="Switching to Off cuts earcup LED power over USB to extend battery life."
              liveTag={usbLive}
            >
              <CustomSelect
                ariaLabel="Lighting mode"
                value={cfg.lighting_mode}
                options={[
                  { value: "fixed", label: "On (Fixed)" },
                  { value: "breathing", label: "Breathing" },
                  { value: "cycle", label: "Color cycle" },
                  { value: "off", label: "Off" },
                ]}
                onChange={(v) => update({ lighting_mode: v })}
                className="w-40"
              />
            </Row>
            <Row title="Color" hint="Profile color for OpenRGB sync.">
              <div className="flex items-center gap-2">
                {SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Color ${c}`}
                    onClick={() => update({ lighting_color: c })}
                    style={{ backgroundColor: c }}
                    className={`w-7 h-7 rounded-full border-2 transition-transform active:scale-95 ${
                      cfg.lighting_color.toLowerCase() === c.toLowerCase()
                        ? "border-[#F2F2F5]"
                        : "border-[#32323A]"
                    }`}
                  />
                ))}
              </div>
            </Row>
            <Row title="Auto power off" hint="Minutes of silence before sleep. 0 disables it.">
              <NumberStepper
                ariaLabel="Auto power off minutes"
                value={cfg.auto_off_minutes}
                min={0}
                max={120}
                step={5}
                onChange={(v) => update({ auto_off_minutes: v })}
                className="w-36"
              />
            </Row>
          </section>
        </div>
      </div>
    </div>
  );
};
