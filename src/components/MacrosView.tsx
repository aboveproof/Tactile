import React, { useEffect, useRef, useState } from "react";
import { encodeShareCode, importShareCode, playMacro } from "../api";
import type { MacroRecord, MacroStep } from "../types";
import { CustomSelect } from "./CustomSelect";
import { NumberStepper } from "./NumberStepper";

interface MacrosViewProps {
  macros: MacroRecord[];
  onSave: (m: MacroRecord) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onImported: () => Promise<void>;
  notify: (msg: string) => void;
}

export const MacrosView: React.FC<MacrosViewProps> = ({
  macros,
  onSave,
  onDelete,
  onImported,
  notify,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(macros[0]?.id ?? null);
  const [name, setName] = useState(macros[0]?.name ?? "");
  const [mode, setMode] = useState<string>(macros[0]?.mode ?? "once");
  const [steps, setSteps] = useState<MacroStep[]>(macros[0]?.steps ?? []);
  const [recording, setRecording] = useState(false);
  const [shareInput, setShareInput] = useState("");
  const lastEventTime = useRef<number>(0);

  const loadMacro = (m: MacroRecord) => {
    setRecording(false);
    setSelectedId(m.id);
    setName(m.name);
    setMode(m.mode);
    setSteps(m.steps);
  };

  const startNew = () => {
    setRecording(false);
    setSelectedId(null);
    setName("New Macro");
    setMode("once");
    setSteps([]);
  };

  useEffect(() => {
    if (!recording) return;
    lastEventTime.current = performance.now();

    const onDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      e.preventDefault();
      e.stopPropagation();
      const now = performance.now();
      const delay = Math.min(10000, Math.round(now - lastEventTime.current));
      lastEventTime.current = now;
      setSteps((prev) =>
        prev.length >= 128
          ? prev
          : [...prev, { kind: "key_down", key: e.code || e.key, delay_ms: prev.length === 0 ? 0 : delay }]
      );
    };

    const onUp = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const now = performance.now();
      const delay = Math.min(10000, Math.round(now - lastEventTime.current));
      lastEventTime.current = now;
      setSteps((prev) =>
        prev.length >= 128
          ? prev
          : [...prev, { kind: "key_up", key: e.code || e.key, delay_ms: delay }]
      );
    };

    window.addEventListener("keydown", onDown, true);
    window.addEventListener("keyup", onUp, true);
    return () => {
      window.removeEventListener("keydown", onDown, true);
      window.removeEventListener("keyup", onUp, true);
    };
  }, [recording]);

  const handleSave = async () => {
    const cleanName = name.trim();
    if (!cleanName) {
      notify("Enter a macro name");
      return;
    }
    const id =
      selectedId ??
      cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 32) +
        "-" +
        Date.now().toString().slice(-4);
    await onSave({ id, name: cleanName, mode, steps });
    setSelectedId(id);
    setRecording(false);
    notify(`Saved macro: ${cleanName}`);
  };

  const handleDelete = async (id: string) => {
    await onDelete(id);
    if (selectedId === id) {
      startNew();
    }
    notify("Macro deleted");
  };

  return (
    <div className="max-w-6xl w-full mx-auto p-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#222226] pb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#8C8C96]">
            Keystroke Sequencer
          </p>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] mt-1">Macros</h1>
        </div>
        <button
          type="button"
          onClick={startNew}
          className="h-9 px-4 rounded-lg bg-[#F2F2F5] text-[#0B0B0C] hover:bg-white text-xs font-semibold active:scale-[0.98] transition-transform"
        >
          + New Macro
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Saved Macros List */}
        <div className="lg:col-span-4 bg-[#111113] border border-[#222226] rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 bg-[#0E0E10] border-b border-[#222226] font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
            Saved Macros ({macros.length})
          </div>
          {macros.length === 0 ? (
            <div className="p-6 text-xs text-[#8C8C96] leading-relaxed">
              No macros saved. Record keystrokes on the right, save the sequence, then bind it to any mouse button in Assignments.
            </div>
          ) : (
            <div className="divide-y divide-[#222226]">
              {macros.map((m) => {
                const active = m.id === selectedId;
                return (
                  <div
                    key={m.id}
                    className={`p-4 flex items-center justify-between gap-3 transition-colors ${
                      active ? "bg-[#17171B]" : "hover:bg-[#141418]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => loadMacro(m)}
                      className="text-left min-w-0 flex-1"
                    >
                      <p className="text-sm font-medium text-[#F2F2F5] truncate">{m.name}</p>
                      <p className="font-mono text-[11px] text-[#8C8C96] mt-0.5 tabular">
                        {m.steps.length} steps · {m.mode.toUpperCase()}
                      </p>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const code = await encodeShareCode("macro", m.id);
                            await navigator.clipboard.writeText(code);
                            notify(`Copied share code for ${m.name}`);
                          } catch (err) {
                            notify(String(err));
                          }
                        }}
                        className="font-mono text-[11px] text-[#8C8C96] hover:text-[#F2F2F5]"
                      >
                        Share
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(m.id)}
                        className="font-mono text-[11px] text-[#8C8C96] hover:text-[#E61919]"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Macro Editor */}
        <div className="lg:col-span-8 bg-[#111113] border border-[#222226] rounded-xl overflow-hidden divide-y divide-[#222226]">
          <div className="p-5 flex flex-wrap items-end gap-4">
            <div className="flex-1 min-w-[200px]">
              <label className="text-xs text-[#9A9AA6] block mb-1.5">Macro Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Push-to-Talk Combo"
                className="w-full h-9 px-3 rounded-lg bg-[#0B0B0C] border border-[#26262C] font-mono text-xs text-[#F2F2F5] focus:outline-none focus:border-[#F2F2F5]"
              />
            </div>
            <div className="w-40">
              <label className="text-xs text-[#9A9AA6] block mb-1.5">Playback Mode</label>
              <CustomSelect
                ariaLabel="Macro playback mode"
                value={mode}
                options={[
                  { value: "once", label: "Play Once" },
                  { value: "repeat", label: "Repeat While Held" },
                  { value: "toggle", label: "Toggle On/Off" },
                ]}
                onChange={setMode}
                className="w-full"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRecording((r) => !r)}
                className={`h-9 px-4 rounded-lg font-mono text-xs font-semibold border transition-colors ${
                  recording
                    ? "bg-[#E61919] border-[#E61919] text-[#F2F2F5]"
                    : "bg-[#0B0B0C] border-[#26262C] text-[#F2F2F5] hover:border-[#F2F2F5]"
                }`}
              >
                {recording ? "Stop Recording" : "Record Keys"}
              </button>
              <button
                type="button"
                disabled={steps.length === 0 || recording}
                onClick={async () => {
                  try {
                    const msg = await playMacro(steps);
                    notify(msg);
                  } catch (err) {
                    notify(String(err));
                  }
                }}
                className="h-9 px-3.5 rounded-lg border border-[#26262C] bg-[#0B0B0C] hover:border-[#F2F2F5] text-xs font-medium text-[#F2F2F5] disabled:opacity-40"
              >
                Test Play
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                className="h-9 px-4 rounded-lg bg-[#F2F2F5] text-[#0B0B0C] text-xs font-semibold hover:bg-white"
              >
                Save
              </button>
            </div>
          </div>

          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
                Sequence Steps ({steps.length}/128)
              </p>
              {steps.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSteps([])}
                  className="font-mono text-[11px] text-[#8C8C96] hover:text-[#E61919]"
                >
                  Clear All
                </button>
              )}
            </div>

            {recording && (
              <div className="p-3 rounded-lg border border-[#E61919] bg-[#1A0D0E] font-mono text-xs text-[#F2F2F5]">
                Recording live keystrokes. Press any keys now, then click Stop Recording.
              </div>
            )}

            {steps.length === 0 ? (
              <div className="p-8 text-center rounded-lg border border-dashed border-[#26262C] text-xs text-[#8C8C96]">
                Click Record Keys to capture key presses and delays.
              </div>
            ) : (
              <div className="max-h-80 overflow-y-auto divide-y divide-[#1E1E24] border border-[#222226] rounded-lg bg-[#0B0B0C]">
                {steps.map((s, idx) => (
                  <div
                    key={idx}
                    className="px-3.5 py-2 flex items-center justify-between gap-3 font-mono text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-[#6E6E78] w-6 tabular">{idx + 1}.</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] uppercase ${
                          s.kind === "key_down"
                            ? "bg-[#1A0D0E] text-[#F2F2F5] border border-[#E61919]/40"
                            : "bg-[#151519] text-[#9A9AA6] border border-[#26262C]"
                        }`}
                      >
                        {s.kind === "key_down" ? "DOWN" : s.kind === "key_up" ? "UP" : "WAIT"}
                      </span>
                      <span className="text-[#F2F2F5] font-semibold truncate">{s.key}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <NumberStepper
                        ariaLabel={`Step ${idx + 1} delay ms`}
                        value={s.delay_ms}
                        min={0}
                        max={10000}
                        step={10}
                        onChange={(v) =>
                          setSteps((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, delay_ms: v } : item))
                          )
                        }
                        className="w-28"
                      />
                      <span className="text-[10px] text-[#8C8C96]">ms</span>
                      <button
                        type="button"
                        onClick={() => setSteps((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-[#8C8C96] hover:text-[#E61919]"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="bg-[#111113] border border-[#222226] rounded-xl p-4 flex flex-wrap items-center gap-3">
        <input
          value={shareInput}
          onChange={(e) => setShareInput(e.target.value)}
          placeholder="Paste TACTILE1:... macro share code"
          className="flex-1 min-w-[240px] h-9 px-3 rounded-lg bg-[#0B0B0C] border border-[#26262C] font-mono text-xs text-[#F2F2F5] focus:outline-none focus:border-[#F2F2F5]"
        />
        <button
          type="button"
          disabled={!shareInput.trim()}
          onClick={async () => {
            try {
              const msg = await importShareCode(shareInput.trim());
              setShareInput("");
              await onImported();
              notify(msg);
            } catch (err) {
              notify(String(err));
            }
          }}
          className="h-9 px-4 rounded-lg border border-[#26262C] bg-[#0B0B0C] hover:border-[#F2F2F5] text-xs font-medium text-[#F2F2F5] disabled:opacity-40"
        >
          Import Macro Code
        </button>
      </div>
    </div>
  );
};
