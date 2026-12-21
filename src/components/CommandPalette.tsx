import React, { useEffect, useMemo, useRef, useState } from "react";

export interface PaletteCommand {
  id: string;
  label: string;
  group: string;
  hint?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  commands: PaletteCommand[];
  onClose: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, commands, onClose }) => {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        (c.hint?.toLowerCase().includes(q) ?? false)
    );
  }, [commands, query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelected(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  useEffect(() => {
    setSelected(0);
  }, [query]);

  if (!open) return null;

  const execute = (cmd: PaletteCommand | undefined) => {
    if (!cmd) return;
    onClose();
    cmd.run();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-start justify-center pt-24 px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-[#111113] border border-[#2C2C34] rounded-xl overflow-hidden shadow-2xl">
        <div className="p-3 border-b border-[#222226] flex items-center gap-3">
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                onClose();
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelected((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelected((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                execute(filtered[selected]);
              }
            }}
            placeholder="Jump to device, profile, tab, or action..."
            className="w-full bg-transparent text-sm text-[#F2F2F5] placeholder-[#6E6E78] focus:outline-none px-1"
          />
          <span className="font-mono text-[10px] px-2 py-0.5 rounded border border-[#26262C] text-[#8C8C96]">
            ESC
          </span>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-[#1A1A20]">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#8C8C96]">No matching commands.</div>
          ) : (
            filtered.map((cmd, idx) => (
              <button
                key={cmd.id}
                type="button"
                onMouseEnter={() => setSelected(idx)}
                onClick={() => execute(cmd)}
                className={`w-full px-4 py-2.5 flex items-center justify-between text-left transition-colors ${
                  idx === selected ? "bg-[#1A1A20] text-[#F2F2F5]" : "text-[#B4B4BE] hover:bg-[#151519]"
                }`}
              >
                <div className="min-w-0 flex items-center gap-3">
                  <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#E61919] w-16 shrink-0">
                    {cmd.group}
                  </span>
                  <span className="text-sm truncate">{cmd.label}</span>
                </div>
                {cmd.hint && (
                  <span className="font-mono text-[11px] text-[#8C8C96] shrink-0 ml-3">
                    {cmd.hint}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
