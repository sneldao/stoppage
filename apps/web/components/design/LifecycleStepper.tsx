import type { FixtureLifecycle } from "@/lib/fixtures/unified";

const STEPS: { key: FixtureLifecycle; label: string }[] = [
  { key: "upcoming", label: "Upcoming" },
  { key: "committing", label: "Committing" },
  { key: "live", label: "Live" },
  { key: "settling", label: "Settling" },
  { key: "settled", label: "Proof Settled" },
];

/** 5-step horizontal rail: Upcoming → Committing → Live → Settling → Proof Settled. */
export function LifecycleStepper({ state }: { state: FixtureLifecycle }) {
  const activeIdx = STEPS.findIndex((s) => s.key === state);
  return (
    <ol className="st-stepper" aria-label={`Fixture lifecycle: ${STEPS[activeIdx]?.label ?? state}`}>
      {STEPS.map((step, i) => (
        <li
          key={step.key}
          className={
            i < activeIdx
              ? "st-stepper--done"
              : i === activeIdx
              ? "st-stepper--active"
              : undefined
          }
          aria-current={i === activeIdx ? "step" : undefined}
        >
          {step.label}
        </li>
      ))}
    </ol>
  );
}
