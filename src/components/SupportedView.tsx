import React, { useEffect, useMemo, useState } from "react";
import { getSupportedCatalog } from "../api";
import type { SupportedDeviceEntry } from "../types";

export const SupportedView: React.FC = () => {
  const [entries, setEntries] = useState<SupportedDeviceEntry[]>([]);
  const [query, setQuery] = useState("");
  const [brandFilter, setBrandFilter] = useState("All");
  const [kindFilter, setKindFilter] = useState("all");

  useEffect(() => {
    getSupportedCatalog()
      .then(setEntries)
      .catch(() => setEntries([]));
  }, []);

  const brands = useMemo(() => {
    const unique = Array.from(new Set(entries.map((e) => e.brand))).sort();
    return ["All", ...unique];
  }, [entries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      if (brandFilter !== "All" && e.brand !== brandFilter) return false;
      if (kindFilter !== "all" && e.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.brand.toLowerCase().includes(q) ||
        e.protocol.toLowerCase().includes(q) ||
        `${e.vid}:${e.pid}`.toLowerCase().includes(q)
      );
    });
  }, [entries, query, brandFilter, kindFilter]);

  return (
    <div className="max-w-6xl w-full mx-auto p-8 space-y-6 animate-view-in">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#222226] pb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#8C8C96]">
            Transport-Independent Protocol Matrix
          </p>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] mt-1">Supported Hardware</h1>
        </div>
        <div className="font-mono text-xs text-[#9A9AA6] tabular flex items-center gap-4">
          <span>
            MODELS <b className="text-[#F2F2F5]">{entries.length}</b>
          </span>
          <span className="border-l border-[#222226] pl-4">
            BRANDS <b className="text-[#F2F2F5]">{Math.max(0, brands.length - 1)}</b>
          </span>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-[#111113] border border-[#222226] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search model, brand, protocol (HID++, OpenRazer, Compx), or VID:PID..."
            className="flex-1 min-w-[240px] h-9 px-3.5 rounded-lg bg-[#0B0B0C] border border-[#26262C] font-mono text-xs text-[#F2F2F5] focus:outline-none focus:border-[#F2F2F5] transition-colors"
          />
          <div className="flex items-center rounded-lg border border-[#26262C] bg-[#0B0B0C] p-0.5">
            {(
              [
                ["all", "All"],
                ["mouse", "Mice"],
                ["keyboard", "Keyboards"],
                ["headset", "Headsets"],
                ["gamepad", "Gamepads"],
                ["camera", "Cameras"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setKindFilter(k)}
                className={`h-7 px-2.5 rounded-md font-mono text-[10px] transition-colors ${
                  kindFilter === k
                    ? "bg-[#F2F2F5] text-[#0B0B0C] font-semibold"
                    : "text-[#8C8C96] hover:text-[#F2F2F5]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#1E1E24]">
          {brands.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBrandFilter(b)}
              className={`h-7 px-2.5 rounded-md font-mono text-[11px] border transition-colors ${
                brandFilter === b
                  ? "bg-[#F2F2F5] text-[#0B0B0C] border-[#F2F2F5] font-semibold"
                  : "bg-[#0B0B0C] text-[#9A9AA6] border-[#26262C] hover:text-[#F2F2F5]"
              }`}
            >
              {b}
            </button>
          ))}
        </div>
      </div>

      {/* Catalog Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((d) => (
          <div
            key={`${d.vid}-${d.pid}-${d.name}`}
            className="bg-[#111113] border border-[#222226] hover:border-[#3A3A44] rounded-xl p-4 flex flex-col justify-between gap-3 transition-all duration-150 hover:-translate-y-0.5"
          >
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#8C8C96]">
                    {d.brand}
                  </p>
                  <h2 className="text-sm font-semibold text-[#F2F2F5] truncate">{d.name}</h2>
                </div>
                <span className="shrink-0 font-mono text-[10px] px-2 py-0.5 rounded bg-[#0B0B0C] border border-[#26262C] text-[#D4D4DC] tabular">
                  {d.max_hz >= 1000 ? `${d.max_hz / 1000}K HZ` : `${d.max_hz} HZ`}
                </span>
              </div>
              <p className="font-mono text-[11px] text-[#8C8C96] tabular">
                {d.vid}:{d.pid} · {d.protocol} · {d.wireless ? "Wireless" : "Wired"}
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-2.5 border-t border-[#1E1E24]">
              {d.capabilities.map((cap) => (
                <span
                  key={cap}
                  className="px-2 py-0.5 rounded bg-[#0B0B0C] border border-[#222226] font-mono text-[10px] text-[#B4B4BE]"
                >
                  {cap}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
