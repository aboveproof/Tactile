import React, { useEffect, useRef, useState } from "react";
import { CustomSelect } from "./CustomSelect";
import { NumberStepper } from "./NumberStepper";

interface ToolsViewProps {
  activeDpi: number;
}

interface SwitchStat {
  label: string;
  count: number;
  lastDown: number | null;
  minIntervalMs: number | null;
  faults: number;
}

const GAMES: { id: string; label: string; yaw: number }[] = [
  { id: "cs2", label: "CS2 / Source / Apex", yaw: 0.022 },
  { id: "valorant", label: "Valorant", yaw: 0.07 },
  { id: "overwatch", label: "Overwatch 2 / CoD", yaw: 0.0066 },
  { id: "siege", label: "Rainbow Six Siege", yaw: 0.00572957795 },
  { id: "fortnite", label: "Fortnite", yaw: 0.005555 },
];

export const ToolsView: React.FC<ToolsViewProps> = ({ activeDpi }) => {
  // ── 1. Live USB Polling Rate Tester ──
  const [currentHz, setCurrentHz] = useState(0);
  const [peakHz, setPeakHz] = useState(0);
  const [avgMs, setAvgMs] = useState(0);
  const [hzTracking, setHzTracking] = useState(false);
  const timestampsRef = useRef<number[]>([]);
  const historyRef = useRef<number[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const drawGraph = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = "#0B0B0C";
    ctx.fillRect(0, 0, w, h);

    // Reference grid lines (250 / 500 / 1000 Hz)
    ctx.strokeStyle = "#1E1E24";
    ctx.lineWidth = 1;
    for (const ratio of [0.25, 0.5, 0.75]) {
      const y = Math.round(h * ratio) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const hist = historyRef.current;
    if (hist.length < 2) return;
    const maxScale = Math.max(1100, peakHz * 1.15);
    ctx.strokeStyle = "#E61919";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    hist.forEach((hz, i) => {
      const x = (i / Math.max(1, hist.length - 1)) * w;
      const y = h - Math.min(1, hz / maxScale) * (h - 10) - 5;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  };

  useEffect(() => {
    drawGraph();
  }, [currentHz, peakHz]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const native = e.nativeEvent as PointerEvent;
    const coalesced =
      typeof native.getCoalescedEvents === "function" ? native.getCoalescedEvents() : [native];
    const now = performance.now();
    const list = timestampsRef.current;

    for (const ev of coalesced) {
      list.push(ev.timeStamp || now);
    }

    // Keep rolling 400 ms window for responsive Hz readout
    const cutoff = (list[list.length - 1] ?? now) - 400;
    while (list.length > 0 && list[0] < cutoff) {
      list.shift();
    }

    if (list.length >= 4) {
      const span = list[list.length - 1] - list[0];
      if (span > 20) {
        const hz = Math.round(((list.length - 1) / span) * 1000);
        setCurrentHz(hz);
        setPeakHz((p) => Math.max(p, hz));
        setAvgMs(Number((1000 / Math.max(1, hz)).toFixed(2)));
        historyRef.current = [...historyRef.current.slice(-79), hz];
        drawGraph();
      }
    }
  };

  const resetHz = () => {
    timestampsRef.current = [];
    historyRef.current = [];
    setCurrentHz(0);
    setPeakHz(0);
    setAvgMs(0);
  };

  // ── 2. Double-Click Microswitch Fault Tester ──
  const [switches, setSwitches] = useState<Record<number, SwitchStat>>({
    0: { label: "Left Click", count: 0, lastDown: null, minIntervalMs: null, faults: 0 },
    2: { label: "Right Click", count: 0, lastDown: null, minIntervalMs: null, faults: 0 },
    1: { label: "Middle Click", count: 0, lastDown: null, minIntervalMs: null, faults: 0 },
    3: { label: "Mouse 4 (Back)", count: 0, lastDown: null, minIntervalMs: null, faults: 0 },
    4: { label: "Mouse 5 (Fwd)", count: 0, lastDown: null, minIntervalMs: null, faults: 0 },
  });

  const handleSwitchDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const btn = e.button;
    const now = performance.now();
    setSwitches((prev) => {
      const cur = prev[btn];
      if (!cur) return prev;
      const diff = cur.lastDown !== null ? Math.round(now - cur.lastDown) : null;
      const isFault = diff !== null && diff < 80;
      return {
        ...prev,
        [btn]: {
          ...cur,
          count: cur.count + 1,
          lastDown: now,
          minIntervalMs:
            diff === null
              ? cur.minIntervalMs
              : cur.minIntervalMs === null
              ? diff
              : Math.min(cur.minIntervalMs, diff),
          faults: cur.faults + (isFault ? 1 : 0),
        },
      };
    });
  };

  const resetSwitches = () => {
    setSwitches({
      0: { label: "Left Click", count: 0, lastDown: null, minIntervalMs: null, faults: 0 },
      2: { label: "Right Click", count: 0, lastDown: null, minIntervalMs: null, faults: 0 },
      1: { label: "Middle Click", count: 0, lastDown: null, minIntervalMs: null, faults: 0 },
      3: { label: "Mouse 4 (Back)", count: 0, lastDown: null, minIntervalMs: null, faults: 0 },
      4: { label: "Mouse 5 (Fwd)", count: 0, lastDown: null, minIntervalMs: null, faults: 0 },
    });
  };

  // ── 3. eDPI & cm/360° Sensitivity Converter ──
  const [dpiInput, setDpiInput] = useState<number>(activeDpi || 800);
  const [fromGame, setFromGame] = useState<string>("cs2");
  const [toGame, setToGame] = useState<string>("valorant");
  const [sensInput, setSensInput] = useState<number>(1.25);

  // True DPI / CPI Analyzer
  const [cpiDistanceCm, setCpiDistanceCm] = useState(10);
  const [cpiDragging, setCpiDragging] = useState(false);
  const [cpiCounts, setCpiCounts] = useState(0);
  const cpiOriginX = useRef<number | null>(null);

  // Click Reaction Time Tester
  const [rxState, setRxState] = useState<"idle" | "waiting" | "ready" | "early">("idle");
  const [rxTimes, setRxTimes] = useState<number[]>([]);
  const rxStartRef = useRef<number>(0);
  const rxTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rxTimerRef.current) window.clearTimeout(rxTimerRef.current);
    };
  }, []);

  const measuredDpi =
    cpiCounts > 0 && cpiDistanceCm > 0 ? Math.round(cpiCounts / (cpiDistanceCm / 2.54)) : 0;
  const dpiDiffPct =
    measuredDpi > 0 && activeDpi > 0 ? (((measuredDpi - activeDpi) / activeDpi) * 100).toFixed(1) : "0.0";

  const handleRxClick = () => {
    if (rxState === "idle" || rxState === "early") {
      setRxState("waiting");
      const delay = 1400 + Math.floor(Math.random() * 2400);
      if (rxTimerRef.current) window.clearTimeout(rxTimerRef.current);
      rxTimerRef.current = window.setTimeout(() => {
        rxStartRef.current = performance.now();
        setRxState("ready");
      }, delay);
    } else if (rxState === "waiting") {
      if (rxTimerRef.current) window.clearTimeout(rxTimerRef.current);
      setRxState("early");
    } else if (rxState === "ready") {
      const ms = Math.round(performance.now() - rxStartRef.current);
      setRxTimes((prev) => [...prev.slice(-4), ms]);
      setRxState("idle");
    }
  };

  const rxAvg =
    rxTimes.length > 0 ? Math.round(rxTimes.reduce((a, b) => a + b, 0) / rxTimes.length) : 0;
  const rxBest = rxTimes.length > 0 ? Math.min(...rxTimes) : 0;

  useEffect(() => {
    if (activeDpi > 0) setDpiInput(activeDpi);
  }, [activeDpi]);

  const parsedSens = Math.max(0.001, sensInput || 0.001);
  const fromYaw = GAMES.find((g) => g.id === fromGame)?.yaw ?? 0.022;
  const toYaw = GAMES.find((g) => g.id === toGame)?.yaw ?? 0.07;
  const edpi = Math.round(dpiInput * parsedSens);
  const inchesPer360 = 360 / (dpiInput * parsedSens * fromYaw);
  const cmPer360 = inchesPer360 * 2.54;
  const convertedSens = (parsedSens * fromYaw) / toYaw;

  return (
    <div className="max-w-6xl w-full mx-auto p-8 space-y-6">
      <div className="border-b border-[#222226] pb-4">
        <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#8C8C96] mb-1">
          Hardware Diagnostics
        </p>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#F2F2F5]">
          Tools
        </h1>
      </div>

      {/* Row 1: Polling Rate Tester + Microswitch Tester */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Polling Rate Meter */}
        <div className="bg-[#111113] border border-[#222226] rounded-xl overflow-hidden flex flex-col">
          <div className="p-5 border-b border-[#222226] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#F2F2F5]">USB Polling Rate Tester</h2>
              <p className="text-xs text-[#8C8C96] mt-0.5">
                Move your mouse rapidly inside the pad to measure raw coalesced Hz.
              </p>
            </div>
            <button
              type="button"
              onClick={resetHz}
              className="h-8 px-3 rounded-lg border border-[#26262C] bg-[#0B0B0C] hover:border-[#F2F2F5] font-mono text-[11px] text-[#B4B4BE] hover:text-[#F2F2F5] transition-colors"
            >
              Reset
            </button>
          </div>

          <div
            onPointerEnter={() => setHzTracking(true)}
            onPointerLeave={() => setHzTracking(false)}
            onPointerMove={handlePointerMove}
            className={`m-5 h-36 rounded-lg overflow-hidden border flex flex-col items-center justify-center relative cursor-crosshair transition-colors ${
              hzTracking ? "border-[#F2F2F5] bg-[#0B0B0C]" : "border-[#26262C] bg-[#0D0D10]"
            }`}
          >
            <canvas ref={canvasRef} width={440} height={140} className="absolute inset-0 w-full h-full opacity-75" />
            <div className="relative z-10 text-center pointer-events-none">
              <div className="font-mono text-3xl font-semibold tabular text-[#F2F2F5]">
                {currentHz} <span className="text-sm text-[#8C8C96]">Hz</span>
              </div>
              <p className="font-mono text-[11px] text-[#8C8C96] mt-1">
                {hzTracking ? "Sampling raw pointer reports" : "Move cursor here to test"}
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-3 border-t border-[#222226] divide-x divide-[#222226] font-mono text-xs tabular">
            <div className="p-3.5">
              <dt className="text-[11px] text-[#8C8C96]">Peak</dt>
              <dd className="text-[#F2F2F5] font-semibold mt-0.5">{peakHz} Hz</dd>
            </div>
            <div className="p-3.5">
              <dt className="text-[11px] text-[#8C8C96]">Interval</dt>
              <dd className="text-[#F2F2F5] font-semibold mt-0.5">{avgMs} ms</dd>
            </div>
            <div className="p-3.5">
              <dt className="text-[11px] text-[#8C8C96]">Active DPI</dt>
              <dd className="text-[#F2F2F5] font-semibold mt-0.5">{activeDpi}</dd>
            </div>
          </dl>
        </div>

        {/* Double-Click Switch Health Tester */}
        <div className="bg-[#111113] border border-[#222226] rounded-xl overflow-hidden flex flex-col">
          <div className="p-5 border-b border-[#222226] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#F2F2F5]">Switch & Double-Click Tester</h2>
              <p className="text-xs text-[#8C8C96] mt-0.5">
                Detects switch bounce under 80 ms on LMB, RMB, MMB, and side buttons.
              </p>
            </div>
            <button
              type="button"
              onClick={resetSwitches}
              className="h-8 px-3 rounded-lg border border-[#26262C] bg-[#0B0B0C] hover:border-[#F2F2F5] font-mono text-[11px] text-[#B4B4BE] hover:text-[#F2F2F5] transition-colors"
            >
              Reset
            </button>
          </div>

          <div
            onMouseDown={handleSwitchDown}
            onMouseUp={(e) => {
              if (e.button >= 3) e.preventDefault();
            }}
            onAuxClick={(e) => e.preventDefault()}
            onContextMenu={(e) => e.preventDefault()}
            className="m-5 h-20 rounded-lg border border-[#26262C] hover:border-[#F2F2F5] bg-[#0B0B0C] flex items-center justify-center cursor-pointer select-none transition-colors"
          >
            <span className="text-xs font-medium text-[#B4B4BE]">
              Click any mouse button here (Left / Right / Middle / Side)
            </span>
          </div>

          <div className="divide-y divide-[#1C1C20] border-t border-[#222226] text-xs">
            {Object.entries(switches).map(([key, st]) => (
              <div key={key} className="px-5 py-2.5 flex items-center justify-between">
                <span className="text-[#F2F2F5] font-medium">{st.label}</span>
                <div className="flex items-center gap-5 font-mono text-[11px] tabular">
                  <span className="text-[#9A9AA6]">{st.count} clicks</span>
                  <span className="text-[#9A9AA6]">
                    min {st.minIntervalMs !== null ? `${st.minIntervalMs}ms` : "n/a"}
                  </span>
                  <span className={st.faults > 0 ? "text-[#E61919] font-semibold" : "text-[#8C8C96]"}>
                    {st.faults > 0 ? `${st.faults} bounce` : "OK"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2: eDPI & cm/360° Converter */}
      <div className="bg-[#111113] border border-[#222226] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#222226] pb-4">
          <div>
            <h2 className="text-sm font-semibold text-[#F2F2F5]">eDPI & cm/360° Converter</h2>
            <p className="text-xs text-[#8C8C96] mt-0.5">
              Synced to your live mouse DPI ({activeDpi}). Match true 360° turn distance across games.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div>
            <label className="text-xs text-[#9A9AA6] block mb-1.5">Mouse DPI</label>
            <NumberStepper
              ariaLabel="Mouse DPI"
              value={dpiInput}
              min={100}
              max={25600}
              step={50}
              onChange={setDpiInput}
            />
          </div>
          <div>
            <label className="text-xs text-[#9A9AA6] block mb-1.5">From Game</label>
            <CustomSelect
              value={fromGame}
              options={GAMES.map((g) => ({ value: g.id, label: g.label }))}
              onChange={setFromGame}
              className="w-full"
            />
          </div>
          <div>
            <label className="text-xs text-[#9A9AA6] block mb-1.5">In-Game Sensitivity</label>
            <NumberStepper
              ariaLabel="In-Game Sensitivity"
              value={sensInput}
              min={0.01}
              max={50}
              step={0.05}
              decimals={2}
              onChange={setSensInput}
            />
          </div>
          <div>
            <label className="text-xs text-[#9A9AA6] block mb-1.5">Convert To</label>
            <CustomSelect
              value={toGame}
              options={GAMES.map((g) => ({ value: g.id, label: g.label }))}
              onChange={setToGame}
              className="w-full"
            />
          </div>
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[#222226] border border-[#222226] rounded-lg overflow-hidden font-mono tabular">
          <div className="bg-[#0B0B0C] p-4">
            <dt className="text-[11px] text-[#8C8C96]">Converted Sens</dt>
            <dd className="text-lg font-semibold text-[#F2F2F5] mt-1">{convertedSens.toFixed(3)}</dd>
          </div>
          <div className="bg-[#0B0B0C] p-4">
            <dt className="text-[11px] text-[#8C8C96]">eDPI</dt>
            <dd className="text-lg font-semibold text-[#F2F2F5] mt-1">{edpi}</dd>
          </div>
          <div className="bg-[#0B0B0C] p-4">
            <dt className="text-[11px] text-[#8C8C96]">cm / 360°</dt>
            <dd className="text-lg font-semibold text-[#F2F2F5] mt-1">
              {Number.isFinite(cmPer360) ? cmPer360.toFixed(2) : "n/a"} cm
            </dd>
          </div>
          <div className="bg-[#0B0B0C] p-4">
            <dt className="text-[11px] text-[#8C8C96]">in / 360°</dt>
            <dd className="text-lg font-semibold text-[#F2F2F5] mt-1">
              {Number.isFinite(inchesPer360) ? inchesPer360.toFixed(2) : "n/a"} in
            </dd>
          </div>
        </dl>
      </div>

      {/* Row 3: True DPI / CPI Analyzer + Reaction Time Tester */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#111113] border border-[#222226] rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4 border-b border-[#222226] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#F2F2F5]">True DPI / CPI Accuracy Analyzer</h2>
              <p className="text-xs text-[#8C8C96] mt-0.5">
                Hold left click and drag your mouse straight across a measured distance.
              </p>
            </div>
            <NumberStepper
              ariaLabel="Target distance cm"
              value={cpiDistanceCm}
              min={2}
              max={30}
              step={1}
              onChange={setCpiDistanceCm}
              className="w-28"
            />
          </div>

          <div
            onMouseDown={(e) => {
              if (e.button !== 0) return;
              cpiOriginX.current = e.clientX;
              setCpiCounts(0);
              setCpiDragging(true);
            }}
            onMouseMove={(e) => {
              if (!cpiDragging || cpiOriginX.current === null) return;
              setCpiCounts(Math.abs(e.clientX - cpiOriginX.current));
            }}
            onMouseUp={() => setCpiDragging(false)}
            onMouseLeave={() => setCpiDragging(false)}
            className={`h-24 rounded-lg border flex flex-col items-center justify-center cursor-ew-resize select-none transition-colors ${
              cpiDragging
                ? "border-[#E61919] bg-[#1A0D0E]"
                : "border-[#26262C] bg-[#0B0B0C] hover:border-[#F2F2F5]"
            }`}
          >
            <span className="font-mono text-lg font-semibold text-[#F2F2F5] tabular">
              {measuredDpi > 0 ? `${measuredDpi} DPI` : `Drag ${cpiDistanceCm} cm horizontally`}
            </span>
            <span className="font-mono text-[11px] text-[#8C8C96] mt-0.5 tabular">
              {cpiCounts} px · {measuredDpi > 0 ? `${dpiDiffPct}% vs ${activeDpi} DPI` : "Set ruler distance above"}
            </span>
          </div>
        </div>

        <div className="bg-[#111113] border border-[#222226] rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4 border-b border-[#222226] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#F2F2F5]">Click Reaction Tester</h2>
              <p className="text-xs text-[#8C8C96] mt-0.5">
                Click the pad as soon as it flashes white. Tracks last 5 trials.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (rxTimerRef.current) window.clearTimeout(rxTimerRef.current);
                setRxState("idle");
                setRxTimes([]);
              }}
              className="h-8 px-3 rounded-lg border border-[#26262C] bg-[#0B0B0C] hover:border-[#F2F2F5] font-mono text-[11px] text-[#B4B4BE]"
            >
              Reset
            </button>
          </div>

          <button
            type="button"
            onMouseDown={handleRxClick}
            className={`w-full h-24 rounded-lg border font-mono text-sm font-semibold transition-colors ${
              rxState === "ready"
                ? "bg-[#F2F2F5] border-[#F2F2F5] text-[#0B0B0C]"
                : rxState === "waiting"
                ? "bg-[#1A0D0E] border-[#E61919] text-[#F2F2F5]"
                : "bg-[#0B0B0C] border-[#26262C] text-[#B4B4BE] hover:border-[#F2F2F5]"
            }`}
          >
            {rxState === "idle" && "Click to Start"}
            {rxState === "waiting" && "Wait for White..."}
            {rxState === "ready" && "CLICK NOW!"}
            {rxState === "early" && "Too Early — Click to Retry"}
          </button>

          <div className="flex items-center justify-between font-mono text-xs text-[#9A9AA6] tabular">
            <span>
              AVG <b className="text-[#F2F2F5]">{rxAvg > 0 ? `${rxAvg} ms` : "—"}</b>
            </span>
            <span>
              BEST <b className="text-[#F2F2F5]">{rxBest > 0 ? `${rxBest} ms` : "—"}</b>
            </span>
            <span>
              TRIALS <b className="text-[#F2F2F5]">{rxTimes.length}/5</b>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
