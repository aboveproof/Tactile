import React, { useState } from "react";
import type { ButtonMapping } from "../types";

interface HardwareStageProps {
  deviceName: string;
  productId: number;
  vendorId?: number;
  kind?: string;
  customImage?: string | null;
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

/**
 * Brand-honest resolver: returns an official product photo ONLY when the vendor or model matches.
 * Returns null for unrecognized hardware so Tactile renders a neutral technical silhouette instead of a wrong brand.
 */
export function resolveDeviceImage(
  productId: number,
  angle: "top" | "side" = "top",
  vendorId = 0,
  kind = "mouse",
  deviceName = ""
): string | null {
  const n = deviceName.toLowerCase();

  // Cameras: match exact brand only
  if (kind === "camera") {
    if (vendorId === 0x0fd9 || n.includes("elgato") || n.includes("facecam")) {
      return "/devices/elgato_facecam.png";
    }
    if (vendorId === 0x046d || n.includes("logitech") || n.includes("logi ")) {
      if (n.includes("streamcam")) return "/devices/logitech_streamcam.png";
      if (n.includes("c920") || n.includes("c922") || n.includes("c930")) return "/devices/logitech_c920.png";
      if (n.includes("brio")) return "/devices/logitech_brio_4k.png";
    }
    return null;
  }

  // Stream Deck
  if (vendorId === 0x0fd9 && (n.includes("stream deck") || n.includes("streamdeck"))) {
    return "/devices/elgato_streamdeck.png";
  }

  // Microphones: match exact brand only
  if (kind === "microphone") {
    if (vendorId === 0x0fd9 || n.includes("elgato") || n.includes("wave")) return "/devices/elgato_wave_3.png";
    if (n.includes("yeti gx")) return "/devices/logitech_yeti_gx.png";
    if (vendorId === 0xb58e || n.includes("blue yeti") || n.includes("yeti")) return "/devices/blue_yeti.png";
    return null;
  }

  // Gamepads: match exact model only
  if (kind === "gamepad") {
    if (vendorId === 0x046d && n.includes("f310")) return "/devices/logitech_f310_gamepad.png";
    if (vendorId === 0x046d && n.includes("f710")) return "/devices/logitech_f710_gamepad.png";
    return null;
  }

  // Corsair exact models
  if (vendorId === 0x1b1c || n.includes("corsair")) {
    if (productId === 0x0a50 || productId === 0x0a51 || n.includes("void")) return "/devices/corsair_void_elite.png";
    if (n.includes("hs80") || n.includes("hs70") || n.includes("virtuoso")) return "/devices/corsair_hs80.png";
    if (n.includes("k70") || n.includes("k65") || n.includes("k100")) return "/devices/corsair_k70.png";
    if (n.includes("scimitar")) return "/devices/corsair_scimitar.png";
    if (n.includes("m65")) return "/devices/corsair_m65.png";
    return null;
  }

  // Razer exact models
  if (vendorId === 0x1532 || n.includes("razer")) {
    if (n.includes("basilisk")) return "/devices/razer_basilisk_v3.png";
    return null;
  }

  // Logitech exact models (gaming + office)
  if (vendorId === 0x046d || n.includes("logitech")) {
    if (productId === 0xc08b || productId === 0xc07d || productId === 0xc332 || n.includes("g502 hero")) {
      return angle === "side" ? "/devices/g502_hero_side.png" : "/devices/g502_hero_top.png";
    }
    if (productId === 0xc099 || productId === 0xc545 || n.includes("g502 x")) return "/devices/logitech_g502_x.png";
    if (n.includes("g502")) return "/devices/g502_wireless.png";
    if (productId === 0xc54d || n.includes("superlight 2")) return "/devices/logitech_superlight_2.png";
    if (productId === 0xc094 || productId === 0xc547 || productId === 0xc539 || n.includes("superlight") || n.includes("g pro")) {
      return "/devices/pro_x_wireless_mouse.png";
    }
    if (n.includes("mx master")) return "/devices/logitech_mx_master_3s.png";
    if (n.includes("vertical") || n.includes("lift")) return "/devices/logitech_mx_vertical.png";
    if (n.includes("anywhere")) return "/devices/logitech_mx_anywhere_3s.png";
    if (n.includes("mx keys") || n.includes("ergo k")) return "/devices/logitech_mx_keys.png";
    if (productId === 0xc53f || n.includes("g305")) return "/devices/g305_black.png";
    if (productId === 0xc092 || productId === 0xc084 || n.includes("g203")) return "/devices/g203_black.png";
    if (productId === 0xc083 || productId === 0xc08f || n.includes("g403")) return "/devices/g403_wired.png";
    if (n.includes("g703")) return "/devices/g703.png";
    if (n.includes("g604")) return "/devices/g604.png";
    if (n.includes("g600")) return "/devices/g600.png";
    if (productId === 0xc33f || n.includes("g815")) return "/devices/g815.png";
    if (n.includes("g915") && n.includes("tkl")) return "/devices/g915_tkl.png";
    if (n.includes("g915")) return "/devices/g915.png";
    if (n.includes("pro x 60")) return "/devices/logitech_pro_x_60.png";
    if (productId === 0xc339 || n.includes("pro keyboard")) return "/devices/pro_keyboard.png";
    if (n.includes("astro") || n.includes("a50")) return "/devices/logitech_astro_a50.png";
    if (n.includes("g733")) return "/devices/g733.png";
    if (n.includes("pro x 2")) return "/devices/logitech_g_pro_x_2.png";
    if (productId === 0x0aaa || productId === 0x0aba) return "/devices/pro_headset.png";
  }

  return null;
}

const NeutralSilhouette: React.FC<{ kind: string }> = ({ kind }) => {
  if (kind === "keyboard") {
    return (
      <svg viewBox="0 0 240 96" className="w-56 h-auto text-[#9A9AA6]" fill="none">
        <rect x="6" y="10" width="228" height="76" rx="10" fill="#141418" stroke="#2E2E36" strokeWidth="2" />
        {[22, 38, 54].map((y) => (
          <g key={y}>
            {Array.from({ length: 12 }).map((_, i) => (
              <rect key={i} x={18 + i * 17} y={y} width="13" height="11" rx="2" fill="#1E1E24" stroke="#30303A" strokeWidth="1" />
            ))}
          </g>
        ))}
        <rect x="64" y="69" width="112" height="10" rx="2" fill="#1E1E24" stroke="#E61919" strokeOpacity="0.65" strokeWidth="1" />
      </svg>
    );
  }
  if (kind === "camera") {
    return (
      <svg viewBox="0 0 180 120" className="w-44 h-auto" fill="none">
        <rect x="20" y="22" width="140" height="58" rx="14" fill="#141418" stroke="#2E2E36" strokeWidth="2" />
        <circle cx="90" cy="51" r="20" fill="#0B0B0C" stroke="#3A3A44" strokeWidth="2" />
        <circle cx="90" cy="51" r="10" fill="#191920" stroke="#E61919" strokeOpacity="0.8" strokeWidth="1.5" />
        <circle cx="90" cy="51" r="3" fill="#F2F2F5" />
        <path d="M62 80 L54 104 H126 L118 80" fill="#141418" stroke="#2E2E36" strokeWidth="2" />
      </svg>
    );
  }
  if (kind === "headset") {
    return (
      <svg viewBox="0 0 160 160" className="w-40 h-auto" fill="none">
        <path d="M32 88 C32 42 52 24 80 24 C108 24 128 42 128 88" stroke="#2E2E36" strokeWidth="7" strokeLinecap="round" />
        <rect x="20" y="76" width="24" height="52" rx="10" fill="#141418" stroke="#3A3A44" strokeWidth="2" />
        <rect x="116" y="76" width="24" height="52" rx="10" fill="#141418" stroke="#3A3A44" strokeWidth="2" />
        <path d="M32 122 C36 140 54 144 74 142" stroke="#E61919" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "microphone") {
    return (
      <svg viewBox="0 0 120 160" className="w-28 h-auto" fill="none">
        <rect x="38" y="18" width="44" height="72" rx="22" fill="#141418" stroke="#3A3A44" strokeWidth="2" />
        <line x1="46" y1="42" x2="74" y2="42" stroke="#2E2E36" strokeWidth="2" />
        <line x1="46" y1="54" x2="74" y2="54" stroke="#2E2E36" strokeWidth="2" />
        <path d="M26 70 C26 98 42 110 60 110 C78 110 94 98 94 70" stroke="#2E2E36" strokeWidth="3" />
        <line x1="60" y1="110" x2="60" y2="136" stroke="#2E2E36" strokeWidth="3" />
        <rect x="36" y="136" width="48" height="8" rx="4" fill="#1E1E24" stroke="#E61919" strokeOpacity="0.7" />
      </svg>
    );
  }
  if (kind === "gamepad") {
    return (
      <svg viewBox="0 0 200 130" className="w-48 h-auto" fill="none">
        <path d="M44 36 H156 C174 36 184 52 186 78 C188 104 172 114 156 106 L136 90 H64 L44 106 C28 114 12 104 14 78 C16 52 26 36 44 36 Z" fill="#141418" stroke="#2E2E36" strokeWidth="2" />
        <circle cx="62" cy="64" r="12" fill="#0B0B0C" stroke="#3A3A44" strokeWidth="2" />
        <circle cx="138" cy="64" r="12" fill="#0B0B0C" stroke="#E61919" strokeOpacity="0.8" strokeWidth="2" />
      </svg>
    );
  }
  // Neutral mouse silhouette
  return (
    <svg viewBox="0 0 120 180" className="w-28 h-auto" fill="none">
      <rect x="22" y="14" width="76" height="152" rx="38" fill="#141418" stroke="#2E2E36" strokeWidth="2" />
      <line x1="60" y1="14" x2="60" y2="74" stroke="#2E2E36" strokeWidth="2" />
      <rect x="54" y="34" width="12" height="26" rx="6" fill="#0B0B0C" stroke="#E61919" strokeWidth="1.5" />
    </svg>
  );
};

export const HardwareStage: React.FC<HardwareStageProps> = ({
  deviceName,
  productId,
  vendorId = 0,
  kind = "mouse",
  customImage = null,
  buttons = [],
  selectedButtonId = null,
  onSelectButton,
  compact = false,
}) => {
  const [angle, setAngle] = useState<"top" | "side">("top");
  const imgSrc =
    customImage ||
    resolveDeviceImage(productId, compact ? "top" : angle, vendorId, kind, deviceName);
  const isG502 = vendorId === 0x046d && (productId === 0xc08b || productId === 0xc07d || productId === 0xc332);
  const hotspots = angle === "top" ? TOP_HOTSPOTS : SIDE_HOTSPOTS;

  if (compact) {
    return (
      <div className="relative flex items-center justify-center h-56 w-full select-none">
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={deviceName}
            draggable={false}
            className={`${
              kind === "keyboard"
                ? "w-64 h-auto"
                : kind === "headset"
                ? "h-48 w-auto"
                : "h-52 w-auto"
            } object-contain transition-transform duration-200 ease-out group-hover:scale-[1.03]`}
          />
        ) : (
          <NeutralSilhouette kind={kind} />
        )}
      </div>
    );
  }

  return (
    <div className="relative flex flex-col items-center justify-between h-full w-full select-none">
      <div className="w-full flex items-center justify-between border-b border-[#222226] pb-3 mb-4">
        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
          VIEW / {angle === "top" ? "TOP ELEVATION" : "LEFT PROFILE"}
        </span>
        {isG502 && (
          <div className="flex border border-[#26262C] rounded-lg overflow-hidden">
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
              className={`px-3 py-1 font-mono text-[11px] uppercase tracking-[0.06em] border-l border-[#26262C] transition-colors ${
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

      <div className="relative inline-flex items-center justify-center my-2 min-h-[320px]">
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={deviceName}
            draggable={false}
            className="h-[430px] w-auto object-contain block"
          />
        ) : (
          <NeutralSilhouette kind={kind} />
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
                className={`absolute -translate-x-1/2 -translate-y-1/2 h-6 min-w-[30px] px-1.5 rounded-md font-mono text-[10px] font-semibold tracking-[0.04em] border transition-transform duration-100 active:scale-95 ${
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

      <div className="w-full flex items-center justify-between pt-3 mt-4 border-t border-[#222226] font-mono text-[10px] uppercase tracking-[0.08em] text-[#8C8C96]">
        <span>{isG502 ? "CLICK MARKER TO REBIND" : "SELECT CONTROL ON RIGHT"}</span>
        <span className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 rounded-full bg-[#F2F2F5]" /> ACTIVE
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 rounded-full bg-[#E61919]" /> DISABLED
          </span>
        </span>
      </div>
    </div>
  );
};
