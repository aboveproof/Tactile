import React, { useEffect, useRef, useState } from "react";
import type { DeviceSummary } from "../types";
import { CustomSelect } from "./CustomSelect";
import { IconArrowLeft } from "./Icons";

interface CameraViewProps {
  device: DeviceSummary;
  onBack: () => void;
  notify: (msg: string) => void;
}

export const CameraView: React.FC<CameraViewProps> = ({ device, onBack, notify }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [resolution, setResolution] = useState("1920x1080");
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [zoom, setZoom] = useState(100);
  const [mirror, setMirror] = useState(true);
  const [flipV, setFlipV] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [actualRes, setActualRes] = useState<string>("—");

  const rawMediaId = device.id.startsWith("camera-") ? device.id.slice("camera-".length) : undefined;
  const mediaDeviceId = rawMediaId && !/^\d+$/.test(rawMediaId) ? rawMediaId : undefined;

  useEffect(() => {
    let active = true;
    const [w, h] = resolution.split("x").map(Number);

    const start = async () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      setStreamError(null);
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              ...(mediaDeviceId ? { deviceId: { exact: mediaDeviceId } } : {}),
              width: { ideal: w },
              height: { ideal: h },
            },
            audio: false,
          });
        } catch {
          // Fallback to default camera without exact deviceId constraint
          stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: w }, height: { ideal: h } },
            audio: false,
          });
        }
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        const track = stream.getVideoTracks()[0];
        const s = track?.getSettings();
        if (s?.width && s?.height) {
          setActualRes(`${s.width}x${s.height}${s.frameRate ? ` @ ${Math.round(s.frameRate)} fps` : ""}`);
        }
      } catch (err) {
        if (active) setStreamError(String(err));
      }
    };

    void start();
    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [mediaDeviceId, resolution]);

  // Forward zoom to UVC hardware track constraints when supported (including reset back to 100%)
  useEffect(() => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || typeof track.applyConstraints !== "function") return;
    const caps =
      typeof track.getCapabilities === "function"
        ? (track.getCapabilities() as { zoom?: unknown })
        : null;
    if (caps?.zoom) {
      void track
        .applyConstraints({ advanced: [{ zoom: zoom / 100 } as MediaTrackConstraintSet] })
        .catch(() => {});
    }
  }, [zoom]);

  const handleSnapshot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      notify("Camera stream not ready");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
    ctx.translate(mirror ? canvas.width : 0, flipV ? canvas.height : 0);
    ctx.scale(mirror ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `tactile-camera-${Date.now()}.png`;
    a.click();
    notify("Saved camera snapshot PNG");
  };

  const resetControls = () => {
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setZoom(100);
    setMirror(true);
    setFlipV(false);
    notify("Reset camera adjustments");
  };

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
              UVC CAMERA · {actualRes}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={resetControls}
            className="h-9 px-3.5 rounded-lg border border-[#26262C] bg-[#111113] hover:border-[#F2F2F5] text-xs font-medium text-[#F2F2F5]"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={handleSnapshot}
            className="h-9 px-4 rounded-lg bg-[#F2F2F5] text-[#0B0B0C] hover:bg-white text-xs font-semibold"
          >
            Save Snapshot
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#111113] border border-[#222226] rounded-xl overflow-hidden flex flex-col">
          <div className="relative aspect-video bg-[#08080A] overflow-hidden flex items-center justify-center">
            {streamError ? (
              <div className="p-6 text-center text-xs text-[#9A9AA6] max-w-md">
                <p className="text-[#E61919] font-semibold mb-1">Camera unavailable</p>
                <p>{streamError}</p>
              </div>
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{
                  filter: `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`,
                  transform: `scale(${(mirror ? -1 : 1) * (zoom / 100)}, ${(flipV ? -1 : 1) * (zoom / 100)})`,
                }}
                className="w-full h-full object-cover transition-transform duration-75"
              />
            )}
            {showGrid && !streamError && (
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                {Array.from({ length: 9 }).map((_, i) => (
                  <div key={i} className="border border-white/15" />
                ))}
              </div>
            )}
          </div>
          <div className="px-4 py-3 bg-[#0E0E10] border-t border-[#222226] flex items-center justify-between font-mono text-[11px] text-[#8C8C96]">
            <span>LIVE PREVIEW</span>
            <span>{actualRes}</span>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#111113] border border-[#222226] rounded-xl overflow-hidden divide-y divide-[#222226]">
          <div className="px-4 py-2.5 bg-[#0E0E10] font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
            Image &amp; Framing Controls
          </div>
          <div className="p-4 flex items-center justify-between">
            <span className="text-sm text-[#F2F2F5]">Resolution</span>
            <CustomSelect
              ariaLabel="Camera resolution"
              value={resolution}
              options={[
                { value: "1920x1080", label: "1080p HD" },
                { value: "1280x720", label: "720p HD" },
                { value: "640x480", label: "480p SD" },
              ]}
              onChange={setResolution}
              className="w-36"
            />
          </div>
          {[
            { label: "Brightness", value: brightness, min: 40, max: 180, set: setBrightness, unit: "%" },
            { label: "Contrast", value: contrast, min: 40, max: 180, set: setContrast, unit: "%" },
            { label: "Saturation", value: saturation, min: 0, max: 200, set: setSaturation, unit: "%" },
            { label: "Digital / UVC Zoom", value: zoom, min: 100, max: 250, set: setZoom, unit: "%" },
          ].map((ctrl) => (
            <div key={ctrl.label} className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm text-[#F2F2F5]">{ctrl.label}</span>
                <span className="font-mono text-xs text-[#9A9AA6] tabular">
                  {ctrl.value}
                  {ctrl.unit}
                </span>
              </div>
              <input
                type="range"
                min={ctrl.min}
                max={ctrl.max}
                value={ctrl.value}
                onChange={(e) => ctrl.set(Number(e.target.value))}
                className="hw-slider"
              />
            </div>
          ))}
          <div className="p-4 flex items-center justify-between gap-2">
            {[
              { label: "Mirror", active: mirror, toggle: () => setMirror((v) => !v) },
              { label: "Flip Vertical", active: flipV, toggle: () => setFlipV((v) => !v) },
              { label: "Framing Grid", active: showGrid, toggle: () => setShowGrid((v) => !v) },
            ].map((btn) => (
              <button
                key={btn.label}
                type="button"
                onClick={btn.toggle}
                className={`flex-1 h-8 rounded-lg font-mono text-[11px] border transition-colors ${
                  btn.active
                    ? "bg-[#E61919] border-[#E61919] text-[#F2F2F5] font-semibold"
                    : "bg-[#0B0B0C] border-[#26262C] text-[#9A9AA6] hover:text-[#F2F2F5]"
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
