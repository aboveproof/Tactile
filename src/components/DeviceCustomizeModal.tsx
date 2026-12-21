import React, { useState } from "react";
import { openReleaseUrl, saveDeviceOverride } from "../api";
import type { DeviceSummary } from "../types";
import { CustomSelect } from "./CustomSelect";

interface DeviceCustomizeModalProps {
  device: DeviceSummary | null;
  osName: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
  notify: (msg: string) => void;
}

export const DeviceCustomizeModal: React.FC<DeviceCustomizeModalProps> = ({
  device,
  osName,
  onClose,
  onSaved,
  notify,
}) => {
  const [customName, setCustomName] = useState(device?.name ?? "");
  const [customKind, setCustomKind] = useState(device?.kind ?? "mouse");
  const [customImage, setCustomImage] = useState<string | null>(device?.custom_image ?? null);
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (device) {
      setCustomName(device.name);
      setCustomKind(device.kind);
      setCustomImage(device.custom_image ?? null);
    }
  }, [device]);

  if (!device) return null;

  const vidHex = device.vendor_id.toString(16).toUpperCase().padStart(4, "0");
  const pidHex = device.product_id.toString(16).toUpperCase().padStart(4, "0");

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/webp"].includes(file.type)) {
      notify("Pick a .png or .webp image");
      return;
    }
    if (file.size > 250 * 1024) {
      notify("Image must be under 250 KB");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCustomImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveDeviceOverride(
        device.id,
        customName.trim() || null,
        customKind,
        customImage,
        false
      );
      await onSaved();
      notify(`Updated ${customName.trim() || device.name}`);
      onClose();
    } catch (err) {
      notify(`Save failed: ${String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const handleHide = async () => {
    setSaving(true);
    try {
      await saveDeviceOverride(device.id, null, null, null, true);
      await onSaved();
      notify(`Hidden ${device.name}`);
      onClose();
    } catch (err) {
      notify(`Hide failed: ${String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const handleRequestSupport = async () => {
    const title = `Device support: ${customName.trim() || device.name} (${vidHex}:${pidHex})`;
    const body = [
      "### Device Details",
      `- **Product name:** ${customName.trim() || device.name}`,
      `- **USB VID:PID:** \`${vidHex}:${pidHex}\``,
      `- **Reported vendor:** ${device.vendor}`,
      `- **Device type:** ${customKind}`,
      `- **Backend:** ${device.backend}`,
      `- **OS:** ${osName}`,
      "",
      "### Requested support",
      "- [ ] Official product photo",
      "- [ ] Recognized model name",
      "- [ ] Hardware protocol (DPI / RGB / battery / audio)",
    ].join("\n");

    const url = `https://github.com/aboveproof/Tactile/issues/new?title=${encodeURIComponent(
      title
    )}&body=${encodeURIComponent(body)}`;
    try {
      await openReleaseUrl(url);
      notify("Opened GitHub device support form");
    } catch (err) {
      notify(String(err));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-[#111113] border border-[#2C2C34] rounded-xl overflow-hidden shadow-2xl">
        <div className="px-5 py-3.5 bg-[#0E0E10] border-b border-[#222226] flex items-center justify-between">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#8C8C96]">
              USB {vidHex}:{pidHex}
            </p>
            <h2 className="text-sm font-semibold text-[#F2F2F5] mt-0.5">
              Customize or Request Support
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-mono text-[#8C8C96] hover:text-[#F2F2F5]"
          >
            ESC
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!device.recognized && (
            <div className="p-3 rounded-lg bg-[#1A0D0E] border border-[#E61919]/40 text-xs text-[#E4E4EA] leading-relaxed">
              Tactile does not have this model in its verified hardware database yet. Rename it below or send its USB IDs to GitHub so official support and product art can be added.
            </div>
          )}

          <div>
            <label className="text-xs text-[#9A9AA6] block mb-1.5">Display Name</label>
            <input
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="e.g. Tecware Phantom Low Profile"
              className="w-full h-9 px-3 rounded-lg bg-[#0B0B0C] border border-[#26262C] font-mono text-xs text-[#F2F2F5] focus:outline-none focus:border-[#F2F2F5]"
            />
          </div>

          <div>
            <label className="text-xs text-[#9A9AA6] block mb-1.5">Device Category</label>
            <CustomSelect
              ariaLabel="Device Category"
              value={customKind}
              options={[
                { value: "mouse", label: "Mouse" },
                { value: "keyboard", label: "Keyboard" },
                { value: "headset", label: "Headset" },
                { value: "microphone", label: "Microphone" },
                { value: "camera", label: "Camera" },
                { value: "gamepad", label: "Gamepad" },
              ]}
              onChange={setCustomKind}
              className="w-full"
            />
          </div>

          <div>
            <label className="text-xs text-[#9A9AA6] block mb-1.5">Custom Photo (.png / .webp, max 250 KB)</label>
            <div className="flex items-center gap-2">
              <label className="h-9 px-3.5 rounded-lg border border-[#26262C] bg-[#0B0B0C] hover:border-[#F2F2F5] text-xs text-[#F2F2F5] inline-flex items-center cursor-pointer">
                {customImage ? "Replace Photo" : "Upload Photo"}
                <input type="file" accept="image/png,image/webp" onChange={handleImagePick} className="hidden" />
              </label>
              {customImage && (
                <button
                  type="button"
                  onClick={() => setCustomImage(null)}
                  className="h-9 px-3 rounded-lg border border-[#26262C] bg-[#0B0B0C] hover:border-[#E61919] text-xs text-[#9A9AA6] hover:text-[#E61919]"
                >
                  Clear Photo
                </button>
              )}
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#222226]">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleHide()}
              className="h-9 px-3 rounded-lg border border-[#26262C] bg-[#0B0B0C] hover:border-[#E61919] text-xs text-[#9A9AA6] hover:text-[#E61919]"
            >
              Hide Device
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleRequestSupport()}
                className="h-9 px-3.5 rounded-lg border border-[#26262C] bg-[#0B0B0C] hover:border-[#F2F2F5] text-xs font-medium text-[#F2F2F5]"
              >
                Submit to GitHub
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="h-9 px-4 rounded-lg bg-[#F2F2F5] text-[#0B0B0C] hover:bg-white text-xs font-semibold"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
