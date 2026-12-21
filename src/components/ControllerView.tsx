import React, { useEffect, useState } from "react";
import type { DeviceSummary } from "../types";
import { IconArrowLeft } from "./Icons";

interface ControllerViewProps {
  device: DeviceSummary;
  onBack: () => void;
  notify: (msg: string) => void;
}

interface PadSnapshot {
  axes: number[];
  buttons: { pressed: boolean; value: number }[];
  connected: boolean;
  hasRumble: boolean;
}

const BUTTON_NAMES = [
  "A / Cross",
  "B / Circle",
  "X / Square",
  "Y / Triangle",
  "LB / L1",
  "RB / R1",
  "LT / L2",
  "RT / R2",
  "Back / Share",
  "Start / Opt",
  "L3",
  "R3",
  "D-Up",
  "D-Down",
  "D-Left",
  "D-Right",
];

const StickRadar: React.FC<{ label: string; x: number; y: number; deadzone: number }> = ({
  label,
  x,
  y,
  deadzone,
}) => {
  const dz = deadzone / 100;
  const mag = Math.hypot(x, y);
  const inDeadzone = mag < dz;
  const px = 50 + x * 42;
  const py = 50 + y * 42;

  return (
    <div className="flex flex-col items-center gap-2">
      <svg viewBox="0 0 100 100" className="w-36 h-36">
        <circle cx="50" cy="50" r="44" fill="#0B0B0C" stroke="#26262C" strokeWidth="1.5" />
        <line x1="6" y1="50" x2="94" y2="50" stroke="#1E1E24" strokeWidth="1" />
        <line x1="50" y1="6" x2="50" y2="94" stroke="#1E1E24" strokeWidth="1" />
        <circle
          cx="50"
          cy="50"
          r={Math.max(2, dz * 42)}
          fill="rgba(230,25,25,0.12)"
          stroke="#E61919"
          strokeWidth="1"
          strokeDasharray="2 2"
        />
        <line x1="50" y1="50" x2={px} y2={py} stroke="#8C8C96" strokeWidth="1.2" />
        <circle
          cx={px}
          cy={py}
          r="4.5"
          fill={inDeadzone ? "#8C8C96" : "#F2F2F5"}
          stroke="#0B0B0C"
          strokeWidth="1"
        />
      </svg>
      <div className="text-center font-mono text-[11px] tabular">
        <p className="text-[#F2F2F5] font-semibold">{label}</p>
        <p className="text-[#8C8C96]">
          X {x.toFixed(2)} · Y {y.toFixed(2)}
        </p>
      </div>
    </div>
  );
};

export const ControllerView: React.FC<ControllerViewProps> = ({ device, onBack, notify }) => {
  const [deadzone, setDeadzone] = useState(8);
  const [snap, setSnap] = useState<PadSnapshot>({
    axes: [0, 0, 0, 0],
    buttons: [],
    connected: false,
    hasRumble: false,
  });

  useEffect(() => {
    let raf = 0;
    const poll = () => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad =
        pads.find((p) => p && p.connected && p.id === device.name) ??
        pads.find((p) => p && p.connected) ??
        null;
      if (pad) {
        setSnap({
          axes: [
            pad.axes[0] ?? 0,
            pad.axes[1] ?? 0,
            pad.axes[2] ?? 0,
            pad.axes[3] ?? 0,
          ],
          buttons: pad.buttons.slice(0, 16).map((b) => ({ pressed: b.pressed, value: b.value })),
          connected: true,
          hasRumble: Boolean((pad as Gamepad & { vibrationActuator?: unknown }).vibrationActuator),
        });
      } else {
        setSnap((prev) =>
          prev.connected
            ? { axes: [0, 0, 0, 0], buttons: [], connected: false, hasRumble: false }
            : prev
        );
      }
      raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(raf);
  }, [device.name]);

  const handleRumble = async () => {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads.find((p) => p && p.connected) as
      | (Gamepad & {
          vibrationActuator?: {
            playEffect: (
              type: string,
              params: { duration: number; strongMagnitude: number; weakMagnitude: number }
            ) => Promise<void>;
          };
        })
      | undefined;
    if (!pad?.vibrationActuator) {
      notify("Rumble motor not exposed by this controller driver");
      return;
    }
    try {
      await pad.vibrationActuator.playEffect("dual-rumble", {
        duration: 350,
        strongMagnitude: 0.7,
        weakMagnitude: 0.5,
      });
      notify("Triggered dual-rumble test");
    } catch (err) {
      notify(`Rumble failed: ${String(err)}`);
    }
  };

  const l2 = snap.buttons[6]?.value ?? 0;
  const r2 = snap.buttons[7]?.value ?? 0;

  return (
    <div className="max-w-6xl w-full mx-auto p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#222226] pb-4">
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
            <p className="font-mono text-[11px] text-[#8C8C96]">
              GAMEPAD · {snap.connected ? "LIVE INPUT ACTIVE" : "PRESS ANY BUTTON TO WAKE"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleRumble()}
          className="h-9 px-4 rounded-lg bg-[#F2F2F5] text-[#0B0B0C] hover:bg-white text-xs font-semibold"
        >
          Test Rumble
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-[#111113] border border-[#222226] rounded-xl p-6 space-y-6">
          <div className="flex items-center justify-around">
            <StickRadar label="Left Stick" x={snap.axes[0]} y={snap.axes[1]} deadzone={deadzone} />
            <StickRadar label="Right Stick" x={snap.axes[2]} y={snap.axes[3]} deadzone={deadzone} />
          </div>

          <div className="space-y-3 border-t border-[#222226] pt-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-[#F2F2F5]">Inner Deadzone Ring</span>
              <span className="font-mono text-xs text-[#9A9AA6] tabular">{deadzone}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={30}
              value={deadzone}
              onChange={(e) => setDeadzone(Number(e.target.value))}
              className="hw-slider"
            />
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-[#222226] pt-4 font-mono text-xs">
            <div>
              <div className="flex justify-between mb-1.5">
                <span className="text-[#8C8C96]">LT / L2</span>
                <span className="text-[#F2F2F5] tabular">{Math.round(l2 * 100)}%</span>
              </div>
              <div className="h-2 rounded-full bg-[#0B0B0C] overflow-hidden">
                <div className="h-full bg-[#E61919]" style={{ width: `${Math.round(l2 * 100)}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between mb-1.5">
                <span className="text-[#8C8C96]">RT / R2</span>
                <span className="text-[#F2F2F5] tabular">{Math.round(r2 * 100)}%</span>
              </div>
              <div className="h-2 rounded-full bg-[#0B0B0C] overflow-hidden">
                <div className="h-full bg-[#E61919]" style={{ width: `${Math.round(r2 * 100)}%` }} />
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 bg-[#111113] border border-[#222226] rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 bg-[#0E0E10] border-b border-[#222226] font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
            Live Button Matrix (16 Inputs)
          </div>
          <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {BUTTON_NAMES.map((label, i) => {
              const pressed = snap.buttons[i]?.pressed ?? false;
              return (
                <div
                  key={label}
                  className={`p-3 rounded-lg border font-mono text-[11px] text-center transition-colors ${
                    pressed
                      ? "bg-[#E61919] border-[#E61919] text-[#F2F2F5] font-semibold"
                      : "bg-[#0B0B0C] border-[#26262C] text-[#8C8C96]"
                  }`}
                >
                  {label}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
