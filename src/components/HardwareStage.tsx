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
  kind = "mouse",
  deviceName = ""
): string {
  const n = deviceName.toLowerCase();

  // Cameras & webcams
  if (kind === "camera" || n.includes("webcam") || n.includes("camera") || n.includes("brio") || n.includes("c920") || n.includes("facecam") || n.includes("streamcam")) {
    if (n.includes("facecam") || vendorId === 0x0fd9) return "/devices/elgato_facecam.png";
    if (n.includes("streamcam")) return "/devices/logitech_streamcam.png";
    if (n.includes("c920") || n.includes("c922") || n.includes("c930")) return "/devices/logitech_c920.png";
    return "/devices/logitech_brio_4k.png";
  }

  // Stream decks
  if (n.includes("stream deck") || n.includes("streamdeck")) {
    return "/devices/elgato_streamdeck.png";
  }

  // Microphones
  if (kind === "microphone" || n.includes("yeti") || n.includes("wave") || n.includes("quadcast") || n.includes("seiren") || n.includes("microphone") || n.includes("shure") || n.includes("fifine")) {
    if (n.includes("wave") || vendorId === 0x0fd9) return "/devices/elgato_wave_3.png";
    if (n.includes("yeti gx") || n.includes("gx")) return "/devices/logitech_yeti_gx.png";
    return "/devices/blue_yeti.png";
  }

  // Gamepads & controllers
  if (kind === "gamepad" || n.includes("controller") || n.includes("gamepad") || n.includes("dualsense") || n.includes("xbox") || n.includes("f710") || n.includes("f310")) {
    if (n.includes("f310") || n.includes("wired")) return "/devices/logitech_f310_gamepad.png";
    return "/devices/logitech_f710_gamepad.png";
  }

  // Corsair exact models
  if (vendorId === 0x1b1c) {
    if (productId === 0x0a50 || productId === 0x0a51 || n.includes("void")) return "/devices/corsair_void_elite.png";
    if (n.includes("hs80") || n.includes("hs70") || n.includes("virtuoso") || kind === "headset") return "/devices/corsair_hs80.png";
    if (kind === "keyboard" || n.includes("k70") || n.includes("k65") || n.includes("k100")) return "/devices/corsair_k70.png";
    if (n.includes("scimitar") || n.includes("mmo")) return "/devices/corsair_scimitar.png";
    return "/devices/corsair_m65.png";
  }

  // Razer exact models
  if (vendorId === 0x1532) {
    if (n.includes("basilisk") || n.includes("naga")) return "/devices/razer_basilisk_v3.png";
  }

  // Logitech exact models (gaming + office/creator)
  if (vendorId === 0x046d) {
    if (productId === 0xc08b || productId === 0xc07d || productId === 0xc332 || n.includes("g502 hero")) {
      return angle === "side" ? "/devices/g502_hero_side.png" : "/devices/g502_hero_top.png";
    }
    if (productId === 0xc099 || productId === 0xc545 || n.includes("g502 x")) return "/devices/logitech_g502_x.png";
    if (n.includes("g502")) return "/devices/g502_wireless.png";
    if (productId === 0xc54d || n.includes("superlight 2")) return "/devices/logitech_superlight_2.png";
    if (productId === 0xc094 || productId === 0xc547 || productId === 0xc539) {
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
    if (n.includes("pro x 60") || n.includes("60")) return "/devices/logitech_pro_x_60.png";
    if (productId === 0xc339 || n.includes("pro keyboard")) return "/devices/pro_keyboard.png";
    if (n.includes("astro") || n.includes("a50")) return "/devices/logitech_astro_a50.png";
    if (n.includes("g733")) return "/devices/g733.png";
    if (n.includes("pro x 2")) return "/devices/logitech_g_pro_x_2.png";
    if (productId === 0x0aaa || productId === 0x0aba) return "/devices/pro_headset.png";
  }

  // Headsets across all brands
  if (kind === "headset") {
    if (n.includes("astro") || n.includes("a50")) return "/devices/logitech_astro_a50.png";
    if (n.includes("void")) return "/devices/corsair_void_elite.png";
    if (n.includes("hs80") || n.includes("virtuoso") || n.includes("arctis") || n.includes("steelseries")) {
      return "/devices/corsair_hs80.png";
    }
    if (n.includes("g733") || n.includes("barracuda")) return "/devices/g733.png";
    if (n.includes("cloud") || n.includes("hyperx") || n.includes("blackshark")) return "/devices/logitech_g_pro_x_2.png";
    return "/devices/pro_headset.png";
  }

  // Keyboards across all brands (gaming + office + custom)
  if (kind === "keyboard") {
    if (n.includes("60") || n.includes("mini") || n.includes("wooting") || vendorId === 0x31e3) {
      return "/devices/logitech_pro_x_60.png";
    }
    if (n.includes("mx") || n.includes("apple") || n.includes("magic") || n.includes("office") || n.includes("slim")) {
      return "/devices/logitech_mx_keys.png";
    }
    if (n.includes("tkl") || n.includes("65") || n.includes("75") || n.includes("pro") || n.includes("keychron")) {
      return "/devices/pro_keyboard.png";
    }
    if (n.includes("low") || n.includes("air") || n.includes("nuphy")) {
      return "/devices/g915_tkl.png";
    }
    if (n.includes("corsair") || n.includes("k70") || n.includes("k100") || n.includes("blackwidow")) {
      return "/devices/corsair_k70.png";
    }
    return "/devices/g915.png";
  }

  // Mice by silhouette (MMO / ergonomic / vertical / office / ultralight)
  if (n.includes("naga") || n.includes("scimitar") || n.includes("mmo")) {
    return "/devices/corsair_scimitar.png";
  }
  if (n.includes("vertical")) return "/devices/logitech_mx_vertical.png";
  if (n.includes("mx") || n.includes("master") || n.includes("office") || n.includes("ergo")) {
    return "/devices/logitech_mx_master_3s.png";
  }
  if (n.includes("basilisk") || n.includes("g502") || n.includes("dark core") || n.includes("nightsword") || n.includes("ironclaw") || n.includes("kone")) {
    return "/devices/razer_basilisk_v3.png";
  }
  if (n.includes("m65")) return "/devices/corsair_m65.png";
  if (n.includes("deathadder") || n.includes("ec1") || n.includes("ec2") || n.includes("ec3") || n.includes("dav3") || n.includes("model d") || n.includes("xlite")) {
    return "/devices/g703.png";
  }
  return "/devices/logitech_superlight_2.png";
}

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
  const imgSrc = resolveDeviceImage(productId, compact ? "top" : angle, vendorId, kind, deviceName);
  const isG502 = vendorId === 0x046d && (productId === 0xc08b || productId === 0xc07d || productId === 0xc332);
  const hotspots = angle === "top" ? TOP_HOTSPOTS : SIDE_HOTSPOTS;

  if (compact) {
    return (
      <div className="relative flex items-center justify-center h-64 w-full select-none">
        <img
          src={imgSrc}
          alt={deviceName}
          draggable={false}
          className={`${
            kind === "keyboard"
              ? "w-64 h-auto"
              : kind === "headset"
              ? "h-48 w-auto"
              : "h-56 w-auto"
          } object-contain transition-transform duration-200 ease-out group-hover:scale-[1.03]`}
        />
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

      {/* Real Product Photo + Precision Callout Markers */}
      <div className="relative inline-flex items-center justify-center my-2">
        <img
          src={imgSrc}
          alt={deviceName}
          draggable={false}
          className="h-[430px] w-auto object-contain block"
        />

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

      {/* Blueprint Legend */}
      <div className="w-full flex items-center justify-between pt-3 mt-4 border-t border-[#222226] font-mono text-[10px] uppercase tracking-[0.08em] text-[#8C8C96]">
        <span>CLICK MARKER TO REBIND</span>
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
