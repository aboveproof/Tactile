import React, { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  applyDpiConfig,
  getAppVersion,
  getDeviceConfig,
  listDevices,
  openMainTab,
  quitApp,
  setButtonMapping,
} from "./api";
import { resolveDeviceImage } from "./components/HardwareStage";
import {
  IconBan,
  IconCrosshair,
  IconLed,
  IconLock,
  IconOnboardChip,
  IconTactileMark,
  IconWaveform,
} from "./components/Icons";
import type { DeviceSummary } from "./types";

export const TrayPopup: React.FC = () => {
  const [devices, setDevices] = useState<DeviceSummary[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [appVersion, setAppVersion] = useState<string>("");

  const load = async () => {
    const devs = await listDevices();
    setDevices(devs);
  };

  useEffect(() => {
    void load();
    void getAppVersion().then(setAppVersion);
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    if ("__TAURI_INTERNALS__" in window) {
      listen("tray-opened", () => {
        void load();
        setFeedback(null);
      }).then((fn) => {
        if (cancelled) fn();
        else unlisten = fn;
      });
    }
    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
  }, []);

  const primary = devices.find((d) => d.kind === "mouse") ?? devices[0] ?? null;

  const quickLock800 = async () => {
    if (!primary) return;
    const res = await applyDpiConfig(primary.id, [800], 0);
    setFeedback(res.hardware_applied ? "800 DPI LOCKED (USB)" : "800 DPI SAVED");
    void load();
  };

  const quickDisableDpi = async () => {
    if (!primary) return;
    const cfg = await getDeviceConfig(primary.id, primary.name);
    for (const btn of cfg.buttons) {
      if (btn.id === 5 || btn.id === 6 || btn.id === 7) {
        await setButtonMapping(primary.id, btn.id, "disabled");
      }
    }
    setFeedback("DPI BUTTONS DISABLED");
    void load();
  };

  return (
    <div className="h-screen w-screen bg-[#0B0B0C] text-[#ECECEF] border border-[#2C2C34] rounded-xl flex flex-col justify-between select-none overflow-hidden">
      {/* Device Summary Header */}
      <div>
        <div
          onClick={() => void openMainTab("devices")}
          className="px-4 py-3.5 bg-[#111113] border-b border-[#222226] flex items-center justify-between cursor-pointer hover:bg-[#151519] transition-colors"
        >
          <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold tracking-tight text-[#F2F2F5]">
              {primary?.name ?? "Tactile"}
            </span>
          </div>
          <p className="font-mono text-[11px] text-[#9A9AA6] mt-0.5 tabular">
            {primary
              ? `${primary.connected ? "USB" : "Offline"} · ${primary.active_dpi} DPI · ${primary.polling_rate} Hz`
              : "No device"}
          </p>
          </div>

          {primary && (() => {
            const thumb = resolveDeviceImage(
              primary.product_id,
              "top",
              primary.vendor_id,
              primary.kind,
              primary.name
            );
            return thumb ? (
              <img
                src={thumb}
                alt={primary.name}
                draggable={false}
                className="h-11 w-auto object-contain opacity-90"
              />
            ) : null;
          })()}
        </div>

        {/* Instant Hardware Actions */}
        <div className="grid grid-cols-2 gap-px bg-[#222226] border-b border-[#222226]">
          <button
            type="button"
            onClick={() => void quickLock800()}
            className="h-9 bg-[#0E0E10] hover:bg-[#17171B] active:bg-[#1F1F25] text-xs font-medium text-[#F2F2F5] flex items-center justify-center gap-1.5 transition-colors"
          >
            <IconLock className="w-3.5 h-3.5" />
            Lock 800 DPI
          </button>
          <button
            type="button"
            onClick={() => void quickDisableDpi()}
            className="h-9 bg-[#0E0E10] hover:bg-[#1A0D0E] active:bg-[#E61919] text-xs font-medium text-[#F2F2F5] flex items-center justify-center gap-1.5 transition-colors"
          >
            <IconBan className="w-3.5 h-3.5 text-[#E61919]" />
            Disable DPI Keys
          </button>
        </div>

        {/* Navigation Rows */}
        <nav className="py-1 divide-y divide-[#16161A]">
          {(
            [
              ["devices", "Devices", IconTactileMark],
              ["profiles", "Profiles", IconOnboardChip],
              ["audio", "Audio", IconWaveform],
              ["rgb", "OpenRGB", IconLed],
              ["system", "System & Tray", IconCrosshair],
            ] as const
          ).map(([tab, label, Icon]) => (
            <button
              key={tab}
              type="button"
              onClick={() => void openMainTab(tab)}
              className="w-full h-10 px-4 flex items-center gap-3 text-left hover:bg-[#151519] active:bg-[#1A1A20] transition-colors"
            >
              <Icon className="w-4 h-4 text-[#8C8C96]" />
              <span className="text-[13px] font-medium text-[#F2F2F5]">
                {label}
              </span>
            </button>
          ))}
        </nav>
      </div>

      {/* Bottom Quit / Feedback Strip */}
      <div className="border-t border-[#222226] bg-[#0E0E10]">
        {feedback && (
          <div className="px-4 py-1.5 border-b border-[#222226] font-mono text-[10px] uppercase tracking-[0.08em] text-[#ECECEF] flex items-center gap-2">
            <span className="inline-block w-1.5 h-1.5 bg-[#E61919]" />
            {feedback}
          </div>
        )}
        <button
          type="button"
          onClick={() => void quitApp()}
          className="w-full h-10 px-4 flex items-center justify-between text-left hover:bg-[#1A0D0E] hover:text-[#F2F2F5] text-[#B4B4BE] transition-colors"
        >
          <span className="text-[13px] font-medium">Quit Tactile</span>
          <span className="font-mono text-[11px] text-[#8C8C96]">{appVersion ? `v${appVersion}` : ""}</span>
        </button>
      </div>
    </div>
  );
};
