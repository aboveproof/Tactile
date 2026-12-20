import React, { useState } from "react";
import type { ButtonMapping } from "../types";

interface HardwareStageProps {
  deviceName: string;
  productId: number;
  vendorId?: number;
  kind?: string;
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

export function resolveDeviceImage(
  productId: number,
  angle: "top" | "side" = "top",
  vendorId = 0x046d,
  kind = "mouse"
): string | null {
  if (vendorId === 0x046d) {
    if (productId === 0xc08b || productId === 0xc07d || productId === 0xc332) {
      return angle === "side" ? "/devices/g502_hero_side.png" : "/devices/g502_hero_top.png";
    }
    if (productId === 0xc33f || kind === "keyboard") {
      return "/devices/g915.png";
    }
  }
  if (kind === "keyboard") return "/devices/g915.png";
  return null;
}

const HeadsetTechnicalSvg: React.FC<{ compact?: boolean }> = ({ compact }) => (
  <svg
    viewBox="0 0 220 220"
    fill="none"
    className={compact ? "h-48 w-48 select-none" : "h-72 w-72 select-none"}
    aria-hidden="true"
  >
    {/* Headband arch */}
    <path
      d="M44 116 C44 54, 176 54, 176 116"
      stroke="#3A3A44"
      strokeWidth="12"
      strokeLinecap="square"
    />
    <path
      d="M48 116 C48 60, 172 60, 172 116"
      stroke="#19191E"
      strokeWidth="6"
    />
    {/* Left & Right angular earcups */}
    <path
      d="M30 108 L58 104 L62 164 L36 170 Z"
      fill="#16161B"
      stroke="#4A4A56"
      strokeWidth="1.75"
    />
    <path
      d="M190 108 L162 104 L158 164 L184 170 Z"
      fill="#16161B"
      stroke="#4A4A56"
      strokeWidth="1.75"
    />
    {/* Ear cushions */}
    <rect x="57" y="108" width="11" height="52" fill="#23232A" />
    <rect x="152" y="108" width="11" height="52" fill="#23232A" />
    {/* Boom microphone */}
    <path
      d="M42 164 L54 192 L106 196"
      stroke="#5A5A68"
      strokeWidth="3.5"
      strokeLinecap="square"
    />
    <rect x="104" y="191" width="16" height="10" fill="#26262F" stroke="#E61919" strokeWidth="1.25" />
    {/* Status LED */}
    <rect x="40" y="130" width="4" height="14" fill="#E61919" />
  </svg>
);

const GenericMouseTechnicalSvg: React.FC<{ compact?: boolean }> = ({ compact }) => (
  <svg
    viewBox="0 0 200 300"
    fill="none"
    className={compact ? "h-52 w-36 select-none" : "h-80 w-56 select-none"}
    aria-hidden="true"
  >
    <rect
      x="46"
      y="28"
      width="108"
      height="244"
      rx="46"
      fill="#16161B"
      stroke="#4A4A56"
      strokeWidth="1.75"
    />
    <line x1="100" y1="28" x2="100" y2="124" stroke="#2D2D36" strokeWidth="1.75" />
    <line x1="46" y1="124" x2="154" y2="124" stroke="#2D2D36" strokeWidth="1.5" />
    <rect x="92" y="64" width="16" height="38" rx="4" fill="#26262F" stroke="#5A5A68" strokeWidth="1.4" />
    <rect x="97" y="218" width="6" height="14" fill="#E61919" />
  </svg>
);

export const HardwareStage: React.FC<HardwareStageProps> = ({
  deviceName,
  productId,
  vendorId = 0x046d,
  kind = "mouse",
  buttons = [],
  selectedButtonId = null,
  onSelectButton,
  compact = false,
}) => {
  const [angle, setAngle] = useState<"top" | "side">("top");
  const imgSrc = resolveDeviceImage(productId, compact ? "top" : angle, vendorId, kind);
  const isG502 = vendorId === 0x046d && (productId === 0xc08b || productId === 0xc07d || productId === 0xc332);
  const hotspots = angle === "top" ? TOP_HOTSPOTS : SIDE_HOTSPOTS;

  if (compact) {
    return (
      <div className="relative flex items-center justify-center h-64 w-full select-none">
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={deviceName}
            draggable={false}
            className={`${
              kind === "keyboard" ? "w-64 h-auto" : "h-56 w-auto"
            } object-contain transition-transform duration-200 ease-out group-hover:scale-[1.03]`}
          />
        ) : kind === "headset" ? (
          <HeadsetTechnicalSvg compact />
        ) : (
          <GenericMouseTechnicalSvg compact />
        )}
      </div>
    );
  }

  return (
    <div className="relative flex flex-col items-center justify-between h-full w-full select-none">
      {/* Angle Toggle Bar */}
      <div className="w-full flex items-center justify-between border-b border-[#222226] pb-3 mb-4">
        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
          VIEW / {angle === "top" ? "TOP ELEVATION" : "LEFT PROFILE"}
        </span>
        {isG502 && (
          <div className="flex border border-[#222226]">
            <button
              type="button"
              onClick={() => setAngle("top")}
              className={`px-3 py-1 font-mono text-[11px] uppercase tracking-[0.06em] transition-colors ${
                angle === "top"
                  ? "bg-[#F2F2F5] text-[#0B0B0C] font-semibold"
                  : "bg-transparent text-[#8C8C96] hover:text-[#F2F2F5]"
              }`}
            >
              TOP
            </button>
            <button
              type="button"
              onClick={() => setAngle("side")}
              className={`px-3 py-1 font-mono text-[11px] uppercase tracking-[0.06em] border-l border-[#222226] transition-colors ${
                angle === "side"
                  ? "bg-[#F2F2F5] text-[#0B0B0C] font-semibold"
                  : "bg-transparent text-[#8C8C96] hover:text-[#F2F2F5]"
              }`}
            >
              SIDE
            </button>
          </div>
        )}
      </div>

      {/* Real Product Photo or Technical Elevation + Precision Callout Markers */}
      <div className="relative inline-flex items-center justify-center my-2">
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={deviceName}
            draggable={false}
            className="h-[430px] w-auto object-contain block"
          />
        ) : kind === "headset" ? (
          <HeadsetTechnicalSvg />
        ) : (
          <GenericMouseTechnicalSvg />
        )}

        {isG502 &&
          onSelectButton &&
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
                    ? "bg-[#F2F2F5] text-[#0B0B0C] border-[#F2F2F5] z-20"
                    : isDisabled
                    ? "bg-[#1A0D0E]/95 text-[#FF4D4D] border-[#E61919] z-10"
                    : "bg-[#0B0B0C]/90 text-[#F2F2F5] border-[#3A3A42] hover:border-[#F2F2F5] z-10"
                }`}
              >
                {spot.code}
              </button>
            );
          })}
      </div>

      {/* Blueprint Legend */}
      <div className="w-full flex items-center justify-between pt-3 mt-4 border-t border-[#222226] font-mono text-[10px] uppercase tracking-[0.08em] text-[#8C8C96]">
        <span>CLICK MARKER TO REBIND</span>
        <span className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 bg-[#F2F2F5]" /> ACTIVE
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 bg-[#E61919]" /> DISABLED
          </span>
        </span>
      </div>
    </div>
  );
};
