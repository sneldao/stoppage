"use client";

import { useEffect, useRef } from "react";

const BAYER_8X8 = [
   0, 32,  8, 40,  2, 34, 10, 42,
  48, 16, 56, 24, 50, 18, 58, 26,
  12, 44,  4, 36, 14, 46,  6, 38,
  60, 28, 52, 20, 62, 30, 54, 22,
   3, 35, 11, 43,  1, 33,  9, 41,
  51, 19, 59, 27, 49, 17, 57, 25,
  15, 47,  7, 39, 13, 45,  5, 37,
  63, 31, 55, 23, 61, 29, 53, 21,
];

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Decorative live-data texture. Transparent canvas, 8×8 Bayer ordered
 * dithering, smooth elliptical edge-dissolve — the field never draws a
 * rectangular edge on any page. Live signals fire a Gaussian ripple ring
 * (Zavalit formula) that expands and damps through the field.
 */
export function MatchPulse({ live, signalVersion, lastSignalType, className = "match-pulse" }: { live: boolean; signalVersion: number; lastSignalType: "goal" | "corner" | "card" | null; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let animationFrame = 0;
    let width = 0;
    let height = 0;
    const rippleStartedAt = performance.now();

    const cellColor = (() => {
      if (lastSignalType === "goal") return "rgba(255, 215, 0, .42)";
      if (lastSignalType === "card") return "rgba(255, 68, 68, .42)";
      if (lastSignalType === "corner") return "rgba(0, 191, 255, .42)";
      return live ? "rgba(103, 232, 144, .46)" : "rgba(114, 183, 255, .38)";
    })();

    const rippleColor = (() => {
      if (lastSignalType === "goal") return "rgba(255, 215, 0, .95)";
      if (lastSignalType === "card") return "rgba(255, 68, 68, .95)";
      if (lastSignalType === "corner") return "rgba(0, 191, 255, .95)";
      return "rgba(255, 213, 106, .82)";
    })();

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.floor(bounds.width));
      height = Math.max(1, Math.floor(bounds.height));
      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (reducedMotion || document.hidden) render(performance.now());
    };

    const render = (now: number) => {
      const time = reducedMotion ? 0 : now / 1000;
      context.clearRect(0, 0, width, height);

      const cell = clamp(Math.round(width / 120), 5, 9);
      const cols = Math.ceil(width / cell);
      const rows = Math.ceil(height / cell);
      const cx = width * 0.5;
      const cy = height * 0.45;
      const rx = width * 0.48;
      const ry = height * 0.46;

      // Gaussian ripple ring (Zavalit): speed + fixed thickness,
      // damped by elapsed time and radial distance.
      const elapsed = Math.max(0, (now - rippleStartedAt) / 1000);
      const waveR = 0.42 * elapsed;
      const thickness = 0.09;

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const x = col * cell;
          const y = row * cell;
          const nx = (x - cx) / rx;
          const ny = (y - cy) / ry;
          const rNorm = Math.hypot(nx, ny);
          // Elliptical edge dissolve → zero visible box edge anywhere.
          const vignette = 1 - smoothstep(0.42, 0.98, rNorm);
          if (vignette <= 0.01) continue;

          const field =
            Math.sin(nx * 4.5 + time * 0.65) * 0.22 +
            Math.cos(ny * 5.2 - time * 0.48) * 0.16 +
            Math.sin((nx + ny) * 6.0 - time * 0.3) * 0.10;

          let ring = 0;
          if (signalVersion > 0 && elapsed < 2.2) {
            const dr = (rNorm - waveR) / thickness;
            ring = Math.exp(-(dr * dr)) * Math.exp(-1.2 * elapsed) * Math.exp(-1.8 * rNorm);
          }

          const lum = clamp((0.36 + field + ring * 0.85) * vignette, 0, 1);
          const threshold = (BAYER_8X8[(row & 7) * 8 + (col & 7)] + 0.5) / 64;

          if (lum > threshold) {
            context.fillStyle = ring > 0.14 ? rippleColor : cellColor;
            context.fillRect(x, y, cell - 1, cell - 1);
          }
        }
      }
    };

    const loop = (now: number) => {
      render(now);
      animationFrame = window.requestAnimationFrame(loop);
    };

    const onVisibility = () => {
      window.cancelAnimationFrame(animationFrame);
      if (!document.hidden && !reducedMotion) {
        animationFrame = window.requestAnimationFrame(loop);
      }
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    document.addEventListener("visibilitychange", onVisibility);
    resize();
    render(performance.now());
    if (!reducedMotion && !document.hidden) {
      animationFrame = window.requestAnimationFrame(loop);
    }

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.cancelAnimationFrame(animationFrame);
    };
  }, [live, signalVersion, lastSignalType]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}

/** Quiet full-page field for calibration and operators. */
export function PagePulse() {
  return (
    <MatchPulse
      live={false}
      signalVersion={0}
      lastSignalType={null}
      className="match-pulse match-pulse--page"
    />
  );
}
