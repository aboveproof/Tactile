// Pointer-driven 3D tilt for any element with [data-tilt]. One delegated listener, no per-card state.
const MAX_TILT_DEG = 6;
let active: HTMLElement | null = null;
let frame = 0;

function reset(el: HTMLElement | null) {
  if (!el) return;
  el.style.setProperty("--rx", "0deg");
  el.style.setProperty("--ry", "0deg");
  el.style.setProperty("--glare", "0");
}

export function installTilt(): void {
  if (typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  window.addEventListener(
    "pointermove",
    (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const target = (e.target as HTMLElement | null)?.closest?.("[data-tilt]") as HTMLElement | null;
      if (target !== active) {
        reset(active);
        active = target;
      }
      if (!target) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = target.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return;
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        target.style.setProperty("--ry", `${((px - 0.5) * 2 * MAX_TILT_DEG).toFixed(2)}deg`);
        target.style.setProperty("--rx", `${(-(py - 0.5) * 2 * MAX_TILT_DEG).toFixed(2)}deg`);
        target.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
        target.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
        target.style.setProperty("--glare", "1");
      });
    },
    { passive: true }
  );

  document.addEventListener("pointerleave", () => {
    reset(active);
    active = null;
  });
  window.addEventListener("blur", () => {
    reset(active);
    active = null;
  });
}
