import React, { useState } from "react";
import type { ButtonMapping } from "../types";

interface HardwareStageProps {
  deviceName: string;
  productId: number;
  buttons?: ButtonMapping[];
  selectedButtonId?: number | null;
  onSelectButton?: (buttonId: number) => void;
  compact?: boolean;
}

interface Hotspot {
  id: number;
  xPct: number;
  yPct: number;
  code: string;
}

// Calibrated to official Logitech G502 HERO studio photography (495x960 top, 333x960 side)
const TOP_HOTSPOTS: Hotspot[] = [
  { id: 0, xPct: 37, yPct: 24, code: "LMB" },
  { id: 1, xPct: 68, yPct: 24, code: "RMB" },
  { id: 2, xPct: 52, yPct: 27, code: "MMB" },
  { id: 9, xPct: 43, yPct: 31, code: "SL" },
  { id: 10, xPct: 61, yPct: 31, code: "SR" },
  { id: 7, xPct: 26, yPct: 24, code: "G8" },
  { id: 6, xPct: 24, yPct: 34, code: "G7" },
  { id: 8, xPct: 52, yPct: 43, code: "G9" },
];

const SIDE_HOTSPOTS: Hotspot[] = [
  { id: 4, xPct: 58, yPct: 45, code: "G5" },
  { id: 3, xPct: 60, yPct: 56, code: "G4" },
  { id: 5, xPct: 41, yPct: 37, code: "DPI" },
];

export function resolveDeviceImage(productId: number, angle: "top" | "side" = "top"): string {
  switch (productId) {
    case 0xc08b:
    case 0xc07d:
    case 0xc332:
      return angle === "side" ? "/devices/g502_hero_side.png" : "/devices/g502_hero_top.png";
    case 0xc33f:
      return "/devices/g915.png";
    default:
      return angle === "side" ? "/devices/g502_hero_side.png" : "/devices/g502_hero_top.png";
  }
}

export const HardwareStage: React.FC<HardwareStageProps> = ({
  deviceName,
  productId,
  buttons = [],
  selectedButtonId = null,
  onSelectButton,
  compact = false,
}) => {
  const [angle, setAngle] = useState<"top" | "side">("top");
  const imgSrc = resolveDeviceImage(productId, compact ? "top" : angle);
  const hotspots = angle === "top" ? TOP_HOTSPOTS : SIDE_HOTSPOTS;

  if (compact) {
    return (
      <div className="relative flex items-center justify-center h-64 w-full select-none">
        <img
          src={imgSrc}
          alt={deviceName}
          draggable={false}
          className="h-56 w-auto object-contain transition-transform duration-200 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div className="relative flex flex-col items-center justify-between h-full w-full select-none">
      {/* Angle Toggle Bar */}
      <div className="w-full flex items-center justify-between border-b border-[#222226] pb-3 mb-4">
        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#86868F]">
          VIEW / {angle === "top" ? "TOP ELEVATION" : "LEFT PROFILE"}
        </span>
        <div className="flex border border-[#222226]">
          <button
            type="button"
            onClick={() => setAngle("top")}
            className={`px-3 py-1 font-mono text-[11px] uppercase tracking-[0.06em] transition-colors ${
              angle === "top"
                ? "bg-[#ECECEF] text-[#0B0B0C] font-semibold"
                : "bg-transparent text-[#86868F] hover:text-[#ECECEF]"
            }`}
          >
            TOP
          </button>
          <button
            type="button"
            onClick={() => setAngle("side")}
            className={`px-3 py-1 font-mono text-[11px] uppercase tracking-[0.06em] border-l border-[#222226] transition-colors ${
              angle === "side"
                ? "bg-[#ECECEF] text-[#0B0B0C] font-semibold"
                : "bg-transparent text-[#86868F] hover:text-[#ECECEF]"
            }`}
          >
            SIDE
          </button>
        </div>
      </div>

      {/* Real Product Photo + Precision Callout Markers */}
      <div className="relative inline-flex items-center justify-center my-2">
        <img
          src={imgSrc}
          alt={deviceName}
          draggable={false}
          className="h-[430px] w-auto object-contain block"
        />

        {onSelectButton &&
          hotspots.map((spot) => {
            const mapping = buttons.find((b) => b.id === spot.id);
            const isDisabled = mapping?.action === "disabled";
            const isSelected = selectedButtonId === spot.id;
            return (
              <button
                key={spot.id}
                type="button"
                onClick={() => onSelectButton(spot.id)}
                style={{ left: `${spot.xPct}%`, top: `${spot.yPct}%` }}
                title={`${mapping?.label ?? spot.code}: ${mapping?.action ?? ""}`}
                className={`absolute -translate-x-1/2 -translate-y-1/2 h-6 min-w-[28px] px-1.5 font-mono text-[10px] font-semibold tracking-[0.04em] border transition-transform duration-100 active:scale-95 ${
                  isSelected
                    ? "bg-[#ECECEF] text-[#0B0B0C] border-[#ECECEF] z-20"
                    : isDisabled
                    ? "bg-[#1A0D0E]/95 text-[#FF4D4D] border-[#E61919] z-10"
                    : "bg-[#0B0B0C]/90 text-[#ECECEF] border-[#3A3A42] hover:border-[#ECECEF] z-10"
                }`}
              >
                {spot.code}
              </button>
            );
          })}
      </div>

      {/* Blueprint Legend */}
      <div className="w-full flex items-center justify-between pt-3 mt-4 border-t border-[#222226] font-mono text-[10px] uppercase tracking-[0.08em] text-[#6E6E78]">
        <span>CLICK MARKER TO REBIND</span>
        <span className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 bg-[#ECECEF]" /> ACTIVE
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 bg-[#E61919]" /> DISABLED
          </span>
        </span>
      </div>
    </div>
  );
};
