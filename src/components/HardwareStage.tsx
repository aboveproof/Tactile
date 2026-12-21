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
    const rows = [
      [14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 24],
      [20, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 18],
      [24, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 30],
      [28, 14, 14, 14, 14, 14, 14, 14, 14, 14, 38],
      [19, 19, 19, 86, 19, 19, 19],
    ];
    return (
      <svg viewBox="0 0 280 124" className="w-60 h-auto drop-shadow-[0_18px_22px_rgba(0,0,0,0.75)]" fill="none">
        <defs>
          <linearGradient id="kbFrame" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2A2B32" />
            <stop offset="18%" stopColor="#1B1C22" />
            <stop offset="100%" stopColor="#101014" />
          </linearGradient>
          <linearGradient id="kbPlate" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#09090B" />
            <stop offset="100%" stopColor="#131318" />
          </linearGradient>
          <linearGradient id="kbCap" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2E3038" />
            <stop offset="100%" stopColor="#1B1C22" />
          </linearGradient>
        </defs>
        {/* Anodized aluminum chassis with top chamfer */}
        <rect x="6" y="10" width="268" height="104" rx="11" fill="url(#kbFrame)" stroke="#383A44" strokeWidth="1.2" />
        <rect x="13" y="17" width="254" height="90" rx="6" fill="url(#kbPlate)" stroke="#1E1F26" strokeWidth="1" />
        {rows.map((widths, rIdx) => {
          let x = 19;
          const y = 22 + rIdx * 16.5;
          return (
            <g key={rIdx}>
              {widths.map((w, cIdx) => {
                const cx = x;
                x += w + 3.2;
                const isEsc = rIdx === 0 && cIdx === 0;
                return (
                  <g key={cIdx}>
                    <rect
                      x={cx}
                      y={y}
                      width={w}
                      height={13.5}
                      rx="2.6"
                      fill={isEsc ? "#2A1214" : "url(#kbCap)"}
                      stroke={isEsc ? "#E61919" : "#383A45"}
                      strokeWidth="0.75"
                    />
                    <rect
                      x={cx + 2}
                      y={y + 1.5}
                      width={Math.max(2, w - 4)}
                      height={4}
                      rx="1"
                      fill="#FFFFFF"
                      fillOpacity={isEsc ? "0.14" : "0.06"}
                    />
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    );
  }
  if (kind === "camera") {
    return (
      <svg viewBox="0 0 220 156" className="w-48 h-auto drop-shadow-[0_18px_24px_rgba(0,0,0,0.8)]" fill="none">
        <defs>
          <linearGradient id="camBody" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2C2D35" />
            <stop offset="35%" stopColor="#1A1B21" />
            <stop offset="100%" stopColor="#0E0E12" />
          </linearGradient>
          <radialGradient id="camLens" cx="42%" cy="38%" r="60%">
            <stop offset="0%" stopColor="#2E3648" />
            <stop offset="45%" stopColor="#0D111A" />
            <stop offset="85%" stopColor="#07080C" />
            <stop offset="100%" stopColor="#1B1E28" />
          </radialGradient>
          <linearGradient id="camStand" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#24252C" />
            <stop offset="100%" stopColor="#111115" />
          </linearGradient>
        </defs>
        {/* Articulated monitor clip base */}
        <path d="M84 96 L74 134 H146 L136 96 Z" fill="url(#camStand)" stroke="#2F303A" strokeWidth="1.2" />
        <rect x="64" y="132" width="92" height="9" rx="4.5" fill="#181920" stroke="#343540" strokeWidth="1" />
        {/* Machined horizontal camera housing */}
        <rect x="22" y="24" width="176" height="74" rx="18" fill="url(#camBody)" stroke="#3D3F4A" strokeWidth="1.3" />
        <rect x="28" y="30" width="164" height="62" rx="13" fill="#0B0C10" stroke="#24252E" strokeWidth="1" />
        {/* Dual acoustic mic grilles */}
        {[46, 52, 58, 162, 168, 174].map((gx) => (
          <g key={gx}>
            <circle cx={gx} cy="55" r="1.2" fill="#3C3E4A" />
            <circle cx={gx} cy="61" r="1.2" fill="#3C3E4A" />
            <circle cx={gx} cy="67" r="1.2" fill="#3C3E4A" />
          </g>
        ))}
        {/* Multi-coated recessed glass optical barrel */}
        <circle cx="110" cy="61" r="26" fill="#14151B" stroke="#3F414E" strokeWidth="1.6" />
        <circle cx="110" cy="61" r="20" fill="url(#camLens)" stroke="#262936" strokeWidth="1.2" />
        <circle cx="110" cy="61" r="11" fill="#07080C" stroke="#2D3548" strokeWidth="1" />
        <ellipse cx="104" cy="54" rx="4.5" ry="2.6" transform="rotate(-28 104 54)" fill="#FFFFFF" fillOpacity="0.22" />
        <circle cx="115" cy="66" r="1.6" fill="#60A5FA" fillOpacity="0.5" />
        {/* Subtle privacy status LED */}
        <circle cx="144" cy="43" r="2.2" fill="#E61919" fillOpacity="0.85" />
      </svg>
    );
  }
  if (kind === "headset") {
    return (
      <svg viewBox="0 0 180 176" className="w-44 h-auto drop-shadow-[0_18px_24px_rgba(0,0,0,0.8)]" fill="none">
        <defs>
          <linearGradient id="hsBand" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#353640" />
            <stop offset="100%" stopColor="#16171C" />
          </linearGradient>
          <linearGradient id="hsCup" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2B2C34" />
            <stop offset="100%" stopColor="#111216" />
          </linearGradient>
        </defs>
        <path d="M36 92 C36 42 58 20 90 20 C122 20 144 42 144 92" stroke="url(#hsBand)" strokeWidth="11" strokeLinecap="round" />
        <path d="M44 90 C44 48 63 30 90 30 C117 30 136 48 136 90" stroke="#0C0C0F" strokeWidth="4" strokeLinecap="round" />
        {/* Left & Right acoustic earcups */}
        <rect x="20" y="80" width="28" height="58" rx="12" fill="url(#hsCup)" stroke="#3D3F4A" strokeWidth="1.3" />
        <rect x="44" y="86" width="8" height="46" rx="4" fill="#14151B" stroke="#2B2C34" strokeWidth="1" />
        <rect x="132" y="80" width="28" height="58" rx="12" fill="url(#hsCup)" stroke="#3D3F4A" strokeWidth="1.3" />
        <rect x="128" y="86" width="8" height="46" rx="4" fill="#14151B" stroke="#2B2C34" strokeWidth="1" />
        {/* Articulated mic boom */}
        <path d="M34 134 C38 152 60 156 84 153" stroke="#2E3038" strokeWidth="3.5" strokeLinecap="round" />
        <rect x="81" y="149" width="12" height="7" rx="3.5" fill="#1C1D24" stroke="#E61919" strokeWidth="1" />
      </svg>
    );
  }
  if (kind === "microphone") {
    return (
      <svg viewBox="0 0 140 176" className="w-32 h-auto drop-shadow-[0_18px_22px_rgba(0,0,0,0.8)]" fill="none">
        <defs>
          <linearGradient id="micBody" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#181920" />
            <stop offset="45%" stopColor="#32343E" />
            <stop offset="100%" stopColor="#121318" />
          </linearGradient>
        </defs>
        <rect x="44" y="16" width="52" height="84" rx="26" fill="url(#micBody)" stroke="#424452" strokeWidth="1.3" />
        {[34, 44, 54, 64].map((y) => (
          <line key={y} x1="52" y1={y} x2="88" y2={y} stroke="#0E0F14" strokeWidth="2.2" strokeLinecap="round" />
        ))}
        <circle cx="70" cy="82" r="3" fill="#E61919" fillOpacity="0.85" />
        <path d="M32 76 C32 108 48 122 70 122 C92 122 108 108 108 76" stroke="#32343E" strokeWidth="4" strokeLinecap="round" />
        <line x1="70" y1="122" x2="70" y2="148" stroke="#32343E" strokeWidth="4.5" />
        <ellipse cx="70" cy="152" rx="34" ry="8" fill="#1C1D24" stroke="#3C3E4A" strokeWidth="1.2" />
      </svg>
    );
  }
  if (kind === "gamepad") {
    return (
      <svg viewBox="0 0 220 148" className="w-52 h-auto drop-shadow-[0_18px_24px_rgba(0,0,0,0.8)]" fill="none">
        <defs>
          <linearGradient id="padShell" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2C2D36" />
            <stop offset="40%" stopColor="#1B1C22" />
            <stop offset="100%" stopColor="#101116" />
          </linearGradient>
        </defs>
        <path
          d="M52 34 H168 C186 34 198 52 202 86 C205 116 186 128 168 118 L146 98 H74 L52 118 C34 128 15 116 18 86 C22 52 34 34 52 34 Z"
          fill="url(#padShell)"
          stroke="#3E404C"
          strokeWidth="1.4"
        />
        <circle cx="68" cy="68" r="14" fill="#0D0E12" stroke="#3A3C48" strokeWidth="1.4" />
        <circle cx="68" cy="68" r="8" fill="#1B1C24" />
        <circle cx="134" cy="84" r="13" fill="#0D0E12" stroke="#3A3C48" strokeWidth="1.4" />
        <circle cx="134" cy="84" r="7.5" fill="#1B1C24" />
        <circle cx="164" cy="56" r="4" fill="#2B2D36" stroke="#525464" strokeWidth="1" />
        <circle cx="174" cy="66" r="4" fill="#2B2D36" stroke="#E61919" strokeWidth="1" />
        <circle cx="164" cy="76" r="4" fill="#2B2D36" stroke="#525464" strokeWidth="1" />
        <circle cx="154" cy="66" r="4" fill="#2B2D36" stroke="#525464" strokeWidth="1" />
      </svg>
    );
  }
  // Sculpted matte magnesium mouse render
  return (
    <svg viewBox="0 0 140 196" className="w-32 h-auto drop-shadow-[0_18px_24px_rgba(0,0,0,0.85)]" fill="none">
      <defs>
        <linearGradient id="msShell" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#32343E" />
          <stop offset="45%" stopColor="#1B1C22" />
          <stop offset="100%" stopColor="#0E0E12" />
        </linearGradient>
      </defs>
      <path
        d="M70 12 C98 12 114 34 114 68 L112 132 C111 164 94 184 70 184 C46 184 29 164 28 132 L26 68 C26 34 42 12 70 12 Z"
        fill="url(#msShell)"
        stroke="#424452"
        strokeWidth="1.4"
      />
      <line x1="70" y1="13" x2="70" y2="78" stroke="#0C0C10" strokeWidth="2" />
      <path d="M30 78 Q70 84 110 78" stroke="#0C0C10" strokeWidth="1.6" />
      <rect x="63" y="34" width="14" height="30" rx="7" fill="#0B0B0E" stroke="#3E404C" strokeWidth="1.2" />
      <rect x="67" y="40" width="6" height="18" rx="3" fill="#262832" />
      <circle cx="70" cy="72" r="2.2" fill="#E61919" fillOpacity="0.9" />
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
