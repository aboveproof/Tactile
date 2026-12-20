import React, { useEffect, useState } from "react";

interface NumberStepperProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  decimals?: number;
  onChange: (value: number) => void;
  ariaLabel?: string;
  className?: string;
}

export const NumberStepper: React.FC<NumberStepperProps> = ({
  value,
  min,
  max,
  step = 1,
  decimals = 0,
  onChange,
  ariaLabel,
  className = "",
}) => {
  const format = (n: number) => (decimals > 0 ? n.toFixed(decimals) : String(Math.round(n)));
  const [draft, setDraft] = useState<string>(format(value));

  useEffect(() => {
    setDraft(format(value));
  }, [value, decimals]);

  const commit = (raw: string) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      setDraft(format(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, parsed));
    const rounded = decimals > 0 ? Number(clamped.toFixed(decimals)) : Math.round(clamped);
    setDraft(format(rounded));
    onChange(rounded);
  };

  const bump = (dir: -1 | 1) => {
    const next = Math.min(max, Math.max(min, Number((value + dir * step).toFixed(decimals))));
    setDraft(format(next));
    onChange(next);
  };

  return (
    <div
      className={`h-9 flex items-center bg-[#0B0B0C] border border-[#26262C] focus-within:border-[#F2F2F5] rounded-lg overflow-hidden transition-colors ${className}`}
    >
      <button
        type="button"
        onClick={() => bump(-1)}
        aria-label={`Decrease ${ariaLabel ?? "value"}`}
        className="h-full w-8 shrink-0 flex items-center justify-center text-[#8C8C96] hover:text-[#F2F2F5] hover:bg-[#17171C] border-r border-[#222226] font-mono text-sm active:scale-95 transition-colors"
      >
        −
      </button>
      <input
        type="text"
        inputMode="decimal"
        aria-label={ariaLabel}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => commit(draft)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit(draft);
          if (e.key === "ArrowUp") {
            e.preventDefault();
            bump(1);
          }
          if (e.key === "ArrowDown") {
            e.preventDefault();
            bump(-1);
          }
        }}
        className="w-full h-full px-2.5 bg-transparent text-center font-mono text-xs text-[#F2F2F5] tabular focus:outline-none"
      />
      <button
        type="button"
        onClick={() => bump(1)}
        aria-label={`Increase ${ariaLabel ?? "value"}`}
        className="h-full w-8 shrink-0 flex items-center justify-center text-[#8C8C96] hover:text-[#F2F2F5] hover:bg-[#17171C] border-l border-[#222226] font-mono text-sm active:scale-95 transition-colors"
      >
        +
      </button>
    </div>
  );
};
