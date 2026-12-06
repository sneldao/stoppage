"use client";

import { useEffect, useRef } from "react";

/** Four concentric tick-rings. Wall-clock deterministic phase: every
 *  ring's angle derives from performance.now(), so the dial is mounted
 *  once in the root layout and never jumps across route transitions.
 *  One canvas; sleeps when the tab is hidden. */
const BANDS = [
  { inner: 0.31, outer: 0.37 },
  { inner: 0.44, outer: 0.50 },
  { inner: 0.57, outer: 0.63 },
  { inner: 0.70, outer: 0.76 },
] as const;

// Opposite directions, slow horological cadence (seconds per turn).
const BAND_PERIODS_SEC = [90, -135, 180, -240] as const;

const TICK_STEP = (Math.PI / 180) * 6;
const TICK_ON = Math.PI / 180;
const FRAME_MS = 33;

function ringAngleAt(nowSec: number, bandIndex: number): number {
  const period = BAND_PERIODS_SEC[bandIndex];
  return ((nowSec / period) % 1) * Math.PI * 2;
}

export function StadiumDial() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let raf = 0;
    let lastDraw = 0;

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = Math.max(1, Math.floor(bounds.width));
      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(width * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      paint(performance.now());
    };

    const paint = (now: number) => {
      ctx.clearRect(0, 0, width, width);
      const cx = width / 2;
      const cy = width / 2;
      const radius = width / 2;
      const nowSec = now / 1000;
      ctx.fillStyle = "rgba(245, 248, 252, 0.11)";
      for (let i = 0; i < BANDS.length; i++) {
        const band = BANDS[i];
        const inner = band.inner * radius;
        const outer = band.outer * radius;
        const a0 = ringAngleAt(nowSec, i);
        ctx.beginPath();
        for (let a = 0; a < Math.PI * 2; a += TICK_STEP) {
          const t0 = a0 + a;
          const t1 = t0 + TICK_ON;
          const c0 = Math.cos(t0);
          const s0 = Math.sin(t0);
          const c1 = Math.cos(t1);
          const s1 = Math.sin(t1);
          ctx.moveTo(cx + c0 * inner, cy + s0 * inner);
          ctx.lineTo(cx + c0 * outer, cy + s0 * outer);
          ctx.lineTo(cx + c1 * outer, cy + s1 * outer);
          ctx.lineTo(cx + c1 * inner, cy + s1 * inner);
          ctx.closePath();
        }
        ctx.fill();
      }
    };

    const tick = (now: number) => {
      if (now - lastDraw >= FRAME_MS) {
        lastDraw = now;
        paint(now);
      }
      if (!document.hidden) raf = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !reduced) {
        lastDraw = 0;
        raf = requestAnimationFrame(tick);
      }
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    document.addEventListener("visibilitychange", onVisibility);
    resize();
    if (!reduced && !document.hidden) raf = requestAnimationFrame(tick);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="stadium-dial" aria-hidden="true">
      <canvas ref={canvasRef} className="stadium-dial-face" />
    </div>
  );
}
