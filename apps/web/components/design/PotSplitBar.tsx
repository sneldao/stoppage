"use client";
import { useEffect, useRef, useState } from "react";

export function RollingFigure({
  value,
  decimals = 0,
  prefix = "",
  suffix = "",
  className = "",
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const from = prevRef.current;
    prevRef.current = value;
    if (from === value) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(value);
      return;
    }
    const start = performance.now();
    const dur = 420;
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3); // power3.out
      setDisplay(from + (value - from) * eased);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  const formatted = `${prefix}${display.toFixed(decimals)}${suffix}`;
  const finalText = `${prefix}${value.toFixed(decimals)}${suffix}`;
  return (
    <span className={`st-tabular ${className}`}>
      <span aria-hidden="true">{formatted}</span>
      <span className="sr-only">{finalText}</span>
    </span>
  );
}

export function PotSplitBar({
  yes,
  no,
  unit,
  winningSide,
}: {
  yes: number;
  no: number;
  unit: string;
  winningSide?: "yes" | "no" | null;
}) {
  const total = yes + no;
  const yesPct = total > 0 ? Math.round((yes / total) * 100) : 50;
  const noPct = total > 0 ? 100 - yesPct : 50;

  return (
    <div className="st-split" role="group" aria-label={`Pot split: ${yesPct}% YES, ${noPct}% NO`}>
      <div className="st-split-labels">
        <span className={`st-split-yes ${winningSide === "yes" ? "is-winner" : ""}`}>
          YES <RollingFigure value={yesPct} suffix="%" />
          <small>
            <RollingFigure value={yes} decimals={unit === "SOL" ? 2 : 0} suffix={` ${unit}`} />
          </small>
        </span>
        <span className={`st-split-no ${winningSide === "no" ? "is-winner" : ""}`}>
          <small>
            <RollingFigure value={no} decimals={unit === "SOL" ? 2 : 0} suffix={` ${unit}`} />
          </small>
          NO <RollingFigure value={noPct} suffix="%" />
        </span>
      </div>
      <div className="st-split-track" aria-hidden="true">
        <span
          className={`st-split-fill st-split-fill--no ${winningSide === "yes" ? "is-dim" : ""}`}
          style={{ transform: "scaleX(1)" }}
        />
        <span
          className={`st-split-fill st-split-fill--yes ${winningSide === "no" ? "is-dim" : ""}`}
          style={{ transform: `scaleX(${total > 0 ? yes / total : 0.5})` }}
        />
      </div>
    </div>
  );
}
