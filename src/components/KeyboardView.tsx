import React, { useEffect, useState } from "react";
import { setOpenRgbColor } from "../api";
import type { DeviceSummary } from "../types";
import { HardwareStage } from "./HardwareStage";
import { IconArrowLeft } from "./Icons";

interface KeyboardViewProps {
  device: DeviceSummary;
  onBack: () => void;
  notify: (msg: string) => void;
}

const KEY_ROWS: { code: string; label: string; w?: string }[][] = [
  [
    { code: "Escape", label: "ESC" },
    { code: "Digit1", label: "1" },
    { code: "Digit2", label: "2" },
    { code: "Digit3", label: "3" },
    { code: "Digit4", label: "4" },
    { code: "Digit5", label: "5" },
    { code: "Digit6", label: "6" },
    { code: "Digit7", label: "7" },
    { code: "Digit8", label: "8" },
    { code: "Digit9", label: "9" },
    { code: "Digit0", label: "0" },
    { code: "Minus", label: "-" },
    { code: "Equal", label: "=" },
    { code: "Backspace", label: "BKSP", w: "w-16" },
  ],
  [
    { code: "Tab", label: "TAB", w: "w-14" },
    { code: "KeyQ", label: "Q" },
    { code: "KeyW", label: "W" },
    { code: "KeyE", label: "E" },
    { code: "KeyR", label: "R" },
    { code: "KeyT", label: "T" },
    { code: "KeyY", label: "Y" },
    { code: "KeyU", label: "U" },
    { code: "KeyI", label: "I" },
    { code: "KeyO", label: "O" },
    { code: "KeyP", label: "P" },
    { code: "BracketLeft", label: "[" },
    { code: "BracketRight", label: "]" },
    { code: "Backslash", label: "\\", w: "w-12" },
  ],
  [
    { code: "CapsLock", label: "CAPS", w: "w-16" },
    { code: "KeyA", label: "A" },
    { code: "KeyS", label: "S" },
    { code: "KeyD", label: "D" },
    { code: "KeyF", label: "F" },
    { code: "KeyG", label: "G" },
    { code: "KeyH", label: "H" },
    { code: "KeyJ", label: "J" },
    { code: "KeyK", label: "K" },
    { code: "KeyL", label: "L" },
    { code: "Semicolon", label: ";" },
    { code: "Quote", label: "'" },
    { code: "Enter", label: "ENTER", w: "w-20" },
  ],
  [
    { code: "ShiftLeft", label: "SHIFT", w: "w-20" },
    { code: "KeyZ", label: "Z" },
    { code: "KeyX", label: "X" },
    { code: "KeyC", label: "C" },
    { code: "KeyV", label: "V" },
    { code: "KeyB", label: "B" },
    { code: "KeyN", label: "N" },
    { code: "KeyM", label: "M" },
    { code: "Comma", label: "," },
    { code: "Period", label: "." },
    { code: "Slash", label: "/" },
    { code: "ShiftRight", label: "SHIFT", w: "w-20" },
  ],
  [
    { code: "ControlLeft", label: "CTRL", w: "w-14" },
    { code: "MetaLeft", label: "WIN", w: "w-12" },
    { code: "AltLeft", label: "ALT", w: "w-12" },
    { code: "Space", label: "SPACE", w: "flex-1" },
    { code: "AltRight", label: "ALT", w: "w-12" },
    { code: "ControlRight", label: "CTRL", w: "w-14" },
  ],
];

const SWATCHES = ["#F2F2F5", "#E61919", "#F59E0B", "#10B981", "#3B82F6", "#A855F7"];

export const KeyboardView: React.FC<KeyboardViewProps> = ({ device, onBack, notify }) => {
  const [pressed, setPressed] = useState<Set<string>>(new Set());
  const [tested, setTested] = useState<Set<string>>(new Set());
  const [peakNkro, setPeakNkro] = useState(0);
  const [lastKey, setLastKey] = useState("—");

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") return;
      if (e.key === "Tab" || e.key === " " || e.key === "Enter") {
        e.preventDefault();
      }
      setLastKey(e.code);
      setPressed((prev) => {
        const next = new Set(prev);
        next.add(e.code);
        setPeakNkro((p) => Math.max(p, next.size));
        return next;
      });
      setTested((prev) => {
        const next = new Set(prev);
        next.add(e.code);
        return next;
      });
    };
    const onUp = (e: KeyboardEvent) => {
      setPressed((prev) => {
        const next = new Set(prev);
        next.delete(e.code);
        return next;
      });
    };
    const onBlur = () => setPressed(new Set());
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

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
            <p className="font-mono text-[11px] text-[#8C8C96] tabular">
              USB {device.vendor_id.toString(16).toUpperCase().padStart(4, "0")}:
              {device.product_id.toString(16).toUpperCase().padStart(4, "0")} · KEYBOARD
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setTested(new Set());
            setPeakNkro(0);
            setLastKey("—");
          }}
          className="h-9 px-3.5 rounded-lg border border-[#26262C] bg-[#111113] hover:border-[#F2F2F5] text-xs font-medium text-[#F2F2F5]"
        >
          Reset Key Test
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-[#111113] border border-[#222226] rounded-xl p-6 flex flex-col items-center justify-between gap-6">
          <HardwareStage
            compact
            deviceName={device.name}
            productId={device.product_id}
            vendorId={device.vendor_id}
            kind="keyboard"
          />
          <div className="w-full grid grid-cols-3 gap-px bg-[#222226] border border-[#222226] rounded-lg overflow-hidden font-mono text-xs tabular">
            <div className="bg-[#0B0B0C] p-3">
              <p className="text-[10px] text-[#8C8C96]">Last Key</p>
              <p className="text-[#F2F2F5] font-semibold mt-0.5 truncate">{lastKey}</p>
            </div>
            <div className="bg-[#0B0B0C] p-3">
              <p className="text-[10px] text-[#8C8C96]">Peak NKRO</p>
              <p className="text-[#F2F2F5] font-semibold mt-0.5">{peakNkro}-Key</p>
            </div>
            <div className="bg-[#0B0B0C] p-3">
              <p className="text-[10px] text-[#8C8C96]">Tested</p>
              <p className="text-[#F2F2F5] font-semibold mt-0.5">{tested.size}</p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 flex flex-col gap-6">
          <section className="bg-[#111113] border border-[#222226] rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-[#0E0E10] border-b border-[#222226] flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
              <span>Live Key Switch &amp; Rollover Matrix</span>
              <span>Press physical keys to verify</span>
            </div>
            <div className="p-5 space-y-2 select-none">
              {KEY_ROWS.map((row, rIdx) => (
                <div key={rIdx} className="flex gap-1.5">
                  {row.map((k) => {
                    const isDown = pressed.has(k.code);
                    const wasHit = tested.has(k.code);
                    return (
                      <div
                        key={k.code}
                        className={`${k.w ?? "w-10"} h-10 rounded-md border flex items-center justify-center font-mono text-[10px] font-semibold transition-colors ${
                          isDown
                            ? "bg-[#E61919] border-[#E61919] text-[#F2F2F5]"
                            : wasHit
                            ? "bg-[#1A1A20] border-[#F2F2F5]/60 text-[#F2F2F5]"
                            : "bg-[#0B0B0C] border-[#26262C] text-[#8C8C96]"
                        }`}
                      >
                        {k.label}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </section>

          <section className="bg-[#111113] border border-[#222226] rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-[#0E0E10] border-b border-[#222226] font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
              Lighting Sync (OpenRGB)
            </div>
            <div className="p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-[#F2F2F5]">Push Solid Color</p>
                <p className="text-xs text-[#8C8C96] mt-0.5">
                  Sends solid RGB to connected OpenRGB keyboard controllers.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={async () => {
                      try {
                        const msg = await setOpenRgbColor(null, c);
                        notify(msg);
                      } catch (err) {
                        notify(String(err));
                      }
                    }}
                    style={{ backgroundColor: c }}
                    title={`Apply ${c}`}
                    className="w-7 h-7 rounded-full border border-[#32323A] active:scale-95 transition-transform"
                  />
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
