"use client";
import { useEffect, useRef, useState } from "react";

const HEX = "0123456789abcdef";

export function ProofHashReveal({
  value,
  durationMs = 440,
  className = "",
}: {
  value: string;
  durationMs?: number;
  className?: string;
}) {
  const [shown, setShown] = useState(value);
  const rafRef = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return;
    }
    const start = performance.now();
    const len = value.length;

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / durationMs);
      const locked = Math.floor(p * len);
      let out = "";
      for (let i = 0; i < len; i++) {
        const ch = value[i];
        if (i < locked || ch === " " || ch === "…" || ch === ":" || ch === "·") {
          out += ch;
        } else {
          // Deterministic frame index — smooth, zero flicker
          const idx = (Math.floor(now / 36) + i * 7) % HEX.length;
          out += HEX[idx];
        }
      }
      setShown(out);
      if (p < 1) rafRef.current = requestAnimationFrame(tick);
      else setShown(value);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [value, durationMs]);

  return (
    <span className={`st-proof-hash ${className}`}>
      <span aria-hidden="true">{shown}</span>
      <span className="sr-only">{value}</span>
    </span>
  );
}
