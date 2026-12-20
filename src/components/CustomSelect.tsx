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
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const curIdx = Math.max(0, options.findIndex((o) => o.value === value));
        const nextIdx =
          e.key === "ArrowDown"
            ? (curIdx + 1) % options.length
            : (curIdx - 1 + options.length) % options.length;
        if (options[nextIdx]) onChange(options[nextIdx].value);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, options, value, onChange]);

  const current = options.find((o) => o.value === value) ?? options[0];

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={btnRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`h-9 w-full min-w-[140px] px-3 bg-[#111113] border rounded-lg flex items-center justify-between gap-3 text-xs font-medium text-[#F2F2F5] transition-colors ${
          open ? "border-[#F2F2F5]" : "border-[#26262C] hover:border-[#3E3E48]"
        }`}
      >
        <span className="truncate">{current?.label ?? "Select"}</span>
        <IconChevronDown
          className={`w-3.5 h-3.5 text-[#8C8C96] shrink-0 transition-transform duration-150 ${
            open ? "rotate-180 text-[#F2F2F5]" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute right-0 mt-1.5 w-full min-w-[200px] bg-[#131317] border border-[#32323A] rounded-xl overflow-hidden shadow-2xl z-50 divide-y divide-[#1E1E24]"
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
                  btnRef.current?.focus();
                }}
                className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 text-xs transition-colors ${
                  active
                    ? "bg-[#1A1A20] text-[#F2F2F5] font-medium"
                    : "text-[#B4B4BE] hover:bg-[#17171C] hover:text-[#F2F2F5]"
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <span
                    className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${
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
