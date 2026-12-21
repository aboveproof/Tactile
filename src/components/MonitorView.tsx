import React, { useEffect, useState } from "react";
import { getSystemTelemetry } from "../api";
import type { DeviceSummary, SystemTelemetry } from "../types";

interface MonitorViewProps {
  devices: DeviceSummary[];
}

function formatUptime(sec: number): string {
  const days = Math.floor(sec / 86400);
  const hrs = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (days > 0) return `${days}d ${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) {
    return (
      <div className="h-12 w-full rounded-lg bg-[#0B0B0C] border border-[#1E1E24] flex items-center justify-center font-mono text-[10px] text-[#6E6E7A]">
        COLLECTING SAMPLES...
      </div>
    );
  }
  const w = 320;
  const h = 48;
  const maxIdx = Math.max(1, values.length - 1);
  const pts = values
    .map((v, i) => {
      const x = (i / maxIdx) * w;
      const y = h - (Math.max(0, Math.min(100, v)) / 100) * (h - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const areaPts = `0,${h} ${pts} ${w},${h}`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="h-12 w-full rounded-lg bg-[#0B0B0C] border border-[#1E1E24] block"
    >
      <polygon points={areaPts} fill={color} fillOpacity="0.12" />
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

export const MonitorView: React.FC<MonitorViewProps> = ({ devices }) => {
  const [data, setData] = useState<SystemTelemetry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cpuHistory, setCpuHistory] = useState<number[]>([]);
  const [ramHistory, setRamHistory] = useState<number[]>([]);
  const [intervalMs, setIntervalMs] = useState<number>(2000);
  const [paused, setPaused] = useState<boolean>(false);

  useEffect(() => {
    if (paused) return;
    let alive = true;
    const poll = () => {
      getSystemTelemetry()
        .then((t) => {
          if (!alive) return;
          setData(t);
          setError(null);
          setCpuHistory((prev) => [...prev.slice(-39), t.cpu_usage]);
          setRamHistory((prev) => [...prev.slice(-39), t.ram_percent]);
        })
        .catch((e) => alive && setError(String(e)));
    };
    poll();
    const timer = window.setInterval(poll, intervalMs);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [intervalMs, paused]);

  const batteryDevices = devices.filter((d) => d.battery_percent !== null);
  const cpuPeak = cpuHistory.length ? Math.max(...cpuHistory) : 0;
  const cpuAvg = cpuHistory.length
    ? cpuHistory.reduce((a, b) => a + b, 0) / cpuHistory.length
    : 0;

  return (
    <div className="max-w-6xl w-full mx-auto p-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#222226] pb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#8C8C96]">
            Live System &amp; Hardware Telemetry
          </p>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] mt-1">Monitor</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center rounded-lg border border-[#222226] bg-[#111113] p-0.5">
            {[1000, 2000, 5000].map((ms) => (
              <button
                key={ms}
                type="button"
                onClick={() => setIntervalMs(ms)}
                className={`h-7 px-2.5 rounded-md font-mono text-[10px] transition-colors ${
                  intervalMs === ms
                    ? "bg-[#F2F2F5] text-[#0B0B0C] font-semibold"
                    : "text-[#8C8C96] hover:text-[#F2F2F5]"
                }`}
              >
                {ms / 1000}s
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className={`h-8 px-3 rounded-lg font-mono text-[11px] border transition-colors ${
              paused
                ? "border-[#E61919] bg-[#1A0D0E] text-[#F2F2F5]"
                : "border-[#26262C] bg-[#111113] text-[#9A9AA6] hover:text-[#F2F2F5]"
            }`}
          >
            {paused ? "Resume" : "Pause"}
          </button>
          {data && (
            <div className="font-mono text-xs text-[#9A9AA6] tabular flex items-center gap-4 pl-2 border-l border-[#222226]">
              <span>{data.os_label}</span>
              <span className="border-l border-[#222226] pl-4">
                UPTIME <b className="text-[#F2F2F5]">{formatUptime(data.uptime_seconds)}</b>
              </span>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-[#E61919] bg-[#1A0D0E] text-xs text-[#F2F2F5]">
          Telemetry unavailable: {error}
        </div>
      )}

      {!data ? (
        <div className="p-8 text-sm text-[#8C8C96]">Sampling hardware sensors...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* CPU Utilization, Sparkline & Per-Core Bars */}
          <section className="lg:col-span-7 bg-[#111113] border border-[#222226] rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
                  Processor
                </p>
                <h2 className="text-sm font-semibold text-[#F2F2F5] mt-0.5">{data.cpu_brand}</h2>
              </div>
              <div className="text-right">
                <span className="font-mono text-2xl font-semibold text-[#F2F2F5] tabular">
                  {data.cpu_usage.toFixed(1)}%
                </span>
                <p className="font-mono text-[10px] text-[#8C8C96] tabular">
                  AVG {cpuAvg.toFixed(1)}% · PEAK {cpuPeak.toFixed(1)}%
                </p>
              </div>
            </div>

            <Sparkline values={cpuHistory} color="#E61919" />

            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#8C8C96] mb-3">
                Logical Cores ({data.core_usages.length})
              </p>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {data.core_usages.map((u, idx) => (
                  <div
                    key={idx}
                    className="bg-[#0B0B0C] border border-[#1E1E24] rounded-lg p-2 flex flex-col items-center gap-1.5"
                  >
                    <div className="w-full h-14 bg-[#141418] rounded flex items-end overflow-hidden">
                      <div
                        className={`w-full transition-all duration-300 ${
                          u >= 85 ? "bg-[#E61919]" : "bg-[#F2F2F5]"
                        }`}
                        style={{ height: `${Math.max(4, Math.min(100, u))}%` }}
                      />
                    </div>
                    <span className="font-mono text-[10px] text-[#8C8C96] tabular">
                      {Math.round(u)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Memory Sparkline & Wireless Batteries */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            <section className="bg-[#111113] border border-[#222226] rounded-xl p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
                    System Memory
                  </p>
                  <p className="font-mono text-xs text-[#9A9AA6] mt-1 tabular">
                    {data.ram_used_gb.toFixed(1)} GB / {data.ram_total_gb.toFixed(1)} GB
                  </p>
                </div>
                <span className="font-mono text-2xl font-semibold text-[#F2F2F5] tabular">
                  {data.ram_percent.toFixed(0)}%
                </span>
              </div>
              <Sparkline values={ramHistory} color="#F2F2F5" />
            </section>

            <section className="bg-[#111113] border border-[#222226] rounded-xl overflow-hidden flex-1">
              <div className="px-4 py-2.5 bg-[#0E0E10] border-b border-[#222226] font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
                Wireless Peripheral Batteries
              </div>
              {batteryDevices.length === 0 ? (
                <div className="p-5 text-xs text-[#8C8C96]">
                  No wireless battery telemetry active. Plug in a supported Corsair, Logitech Lightspeed, or Razer wireless receiver.
                </div>
              ) : (
                <div className="divide-y divide-[#222226]">
                  {batteryDevices.map((d) => (
                    <div key={d.id} className="p-4 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#F2F2F5] truncate">{d.name}</span>
                        <span className="font-mono font-semibold text-[#F2F2F5] tabular">
                          {d.battery_percent}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#0B0B0C] overflow-hidden">
                        <div
                          className={`h-full ${
                            (d.battery_percent ?? 100) <= 20 ? "bg-[#E61919]" : "bg-[#10B981]"
                          }`}
                          style={{ width: `${d.battery_percent ?? 0}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Live Top Processes */}
          <section className="lg:col-span-7 bg-[#111113] border border-[#222226] rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-[#0E0E10] border-b border-[#222226] flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
                Top Live Processes
              </span>
              <span className="font-mono text-[10px] text-[#6E6E7A]">CPU / RAM</span>
            </div>
            {data.top_processes.length === 0 ? (
              <div className="p-5 text-xs text-[#8C8C96]">No active process samples yet.</div>
            ) : (
              <div className="divide-y divide-[#1E1E24]">
                {data.top_processes.map((p) => (
                  <div
                    key={p.pid}
                    className="px-4 py-2.5 flex items-center justify-between gap-4 text-xs"
                  >
                    <div className="min-w-0 flex items-center gap-3">
                      <span className="font-mono text-[10px] text-[#6E6E7A] w-14 shrink-0 tabular">
                        #{p.pid}
                      </span>
                      <span className="text-[#F2F2F5] font-medium truncate">{p.name}</span>
                    </div>
                    <div className="flex items-center gap-5 shrink-0 font-mono tabular">
                      <span
                        className={`w-14 text-right ${
                          p.cpu_percent >= 25 ? "text-[#E61919] font-semibold" : "text-[#ECECEF]"
                        }`}
                      >
                        {p.cpu_percent.toFixed(1)}%
                      </span>
                      <span className="w-20 text-right text-[#8C8C96]">
                        {p.memory_mb >= 1024
                          ? `${(p.memory_mb / 1024).toFixed(2)} GB`
                          : `${Math.round(p.memory_mb)} MB`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Hardware Thermal Sensors */}
          <section className="lg:col-span-5 bg-[#111113] border border-[#222226] rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-[#0E0E10] border-b border-[#222226] font-mono text-[11px] uppercase tracking-[0.08em] text-[#8C8C96]">
              Thermal Sensors ({data.sensors.length})
            </div>
            {data.sensors.length === 0 ? (
              <div className="p-5 text-xs text-[#8C8C96]">
                No OS thermal sensors exposed without elevated driver permissions on this host.
              </div>
            ) : (
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {data.sensors.map((s) => (
                  <div
                    key={s.label}
                    className="p-3.5 rounded-lg bg-[#0B0B0C] border border-[#222226] flex items-center justify-between gap-2"
                  >
                    <span className="text-xs text-[#9A9AA6] truncate">{s.label}</span>
                    <span
                      className={`font-mono text-sm font-semibold tabular ${
                        s.celsius >= 80 ? "text-[#E61919]" : "text-[#F2F2F5]"
                      }`}
                    >
                      {s.celsius.toFixed(1)}°C
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
