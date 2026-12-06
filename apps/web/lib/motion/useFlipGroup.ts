"use client";
import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { Flip } from "gsap/Flip";

if (typeof window !== "undefined") gsap.registerPlugin(Flip);

export function useFlipGroup(triggerKey: string, selector = "[data-flip-card]") {
  const scopeRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<Flip.FlipState | null>(null);

  const capture = () => {
    if (!scopeRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    stateRef.current = Flip.getState(scopeRef.current.querySelectorAll(selector));
  };

  useLayoutEffect(() => {
    const state = stateRef.current;
    stateRef.current = null;
    if (!state || !scopeRef.current) return;
    const targets = scopeRef.current.querySelectorAll(selector);
    Flip.from(state, {
      targets,
      duration: 0.36,
      ease: "power2.out",
      stagger: 0.025,
      absoluteOnLeave: true,
      onEnter: (els) =>
        gsap.fromTo(els, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.28, ease: "power2.out" }),
      onLeave: (els) =>
        gsap.to(els, { opacity: 0, y: -6, duration: 0.2, ease: "power2.in" }),
    });
  }, [triggerKey, selector]);

  return { scopeRef, capture };
}
