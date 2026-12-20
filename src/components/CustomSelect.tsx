import React, { useEffect, useRef, useState } from "react";
import { IconChevronDown } from "./Icons";

export interface SelectOption {
  value: string;
  label: string;
  meta?: string;
}

interface CustomSelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  className?: string;
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  value,
  options,
  onChange,
  ariaLabel = "Select option",
  className = "",
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const current = options.find((o) => o.value === value) ?? options[0];

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`h-8 min-w-[220px] px-3 bg-[#111113] border flex items-center justify-between gap-3 text-xs font-medium text-[#F2F2F5] transition-colors ${
          open ? "border-[#F2F2F5]" : "border-[#26262C] hover:border-[#3E3E48]"
        }`}
      >
        <span className="truncate">{current?.label ?? "SELECT"}</span>
        <IconChevronDown
          className={`w-3.5 h-3.5 text-[#86868F] shrink-0 transition-transform duration-150 ${
            open ? "rotate-180 text-[#ECECEF]" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute right-0 mt-1 w-full min-w-[230px] bg-[#111113] border border-[#32323A] z-50 divide-y divide-[#1C1C20]"
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-3 text-xs transition-colors ${
                  active
                    ? "bg-[#18181D] text-[#F2F2F5] font-medium"
                    : "text-[#B4B4BE] hover:bg-[#151519] hover:text-[#F2F2F5]"
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <span
                    className={`inline-block w-1.5 h-1.5 shrink-0 ${
                      active ? "bg-[#E61919]" : "bg-transparent"
                    }`}
                  />
                  <span className="truncate">{opt.label}</span>
                </span>
                {opt.meta && (
                  <span className="font-mono text-[11px] text-[#8C8C96] shrink-0">{opt.meta}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
