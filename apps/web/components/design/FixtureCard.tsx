"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePmammSigner } from "@/components/PmammSignerProvider";
import type { UnifiedFixture, FixtureLifecycle } from "@/lib/fixtures/unified";
import { PotSplitBar } from "./PotSplitBar";
import { ProofHashReveal } from "./ProofHashReveal";
import { LifecycleStepper } from "./LifecycleStepper";

const STATE_PILL: Record<FixtureLifecycle, { cls: string; label: string }> = {
  live: { cls: "st-pill--live", label: "Live" },
  committing: { cls: "st-pill--committing", label: "Committing" },
  upcoming: { cls: "st-pill--upcoming", label: "Upcoming" },
  settling: { cls: "st-pill--settling", label: "Settling" },
  settled: { cls: "st-pill--settled", label: "Settled" },
};

function useTicker(ms = 1000) {
  const [, setN] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setN((n) => n + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
}

function countdownLabel(targetMs: number): string {
  const diff = targetMs - Date.now();
  if (diff <= 0) return "now";
  const s = Math.floor(diff / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

function CtaLine({ fixture }: { fixture: UnifiedFixture }) {
  useTicker();
  switch (fixture.state) {
    case "committing":
      return fixture.commitEndMs ? (
        <div className="st-fixture-clock">
          Commits close in <strong>{countdownLabel(fixture.commitEndMs)}</strong>
        </div>
      ) : null;
    case "upcoming":
      return fixture.kickoffMs ? (
        <div className="st-fixture-clock">
          Kickoff in <strong>{countdownLabel(fixture.kickoffMs)}</strong>
        </div>
      ) : null;
    case "live":
      return (
        <div className="st-fixture-clock">
          <strong style={{ color: "var(--lime)" }}>In play</strong>
          {fixture.kickoffMs ? `· market ends ${countdownLabel(fixture.kickoffMs)}` : null}
        </div>
      );
    case "settling":
      return (
        <div className="st-fixture-clock">
          {fixture.competition === "Price window"
            ? "Window closed · awaiting proof anchor"
            : "Full time · awaiting proof anchor"}
        </div>
      );
    case "settled":
      return fixture.winningSide ? (
        <div className="st-fixture-clock">
          <span className={`st-stamp st-stamp--${fixture.winningSide}`}>
            VERIFIED · {fixture.winningSide.toUpperCase()}
          </span>
        </div>
      ) : null;
  }
}

function primaryCta(fixture: UnifiedFixture): { label: string; href: string } {
  if (fixture.state === "committing" && fixture.venue === "pmamm")
    return { label: "Commit YES / NO →", href: fixture.href };
  if (fixture.state === "live")
    return fixture.venue === "pmamm"
      ? { label: "Trade live vault →", href: fixture.href }
      : { label: "Watch live →", href: fixture.matchRoomHref ?? fixture.href };
  if (fixture.state === "settling") return { label: "Inspect market →", href: fixture.href };
  return { label: "Inspect market →", href: fixture.href };
}

const ATOMIC_RESOLVE_TX =
  "https://explorer.solana.com/tx/5Ur6cNFyoLn7VtYDAbhc9rPoPqqDhQvWfkaoJ3jNcZxPtAwCH5JEwJMVztQZrr8usidkYjLXcATWfqB9AJrScVHH?cluster=devnet";

function isAtomicSettled(fixture: UnifiedFixture): boolean {
  return (
    fixture.id === "pmamm-257785854495155" ||
    fixture.id === "7yNQ1b5eUqYXBvtrTi3XTjai7RbZFVUFk3HjoNt3xvTT" ||
    fixture.rawVault?.vaultId === "257785854495155" ||
    fixture.rawMarket?.id === "7yNQ1b5eUqYXBvtrTi3XTjai7RbZFVUFk3HjoNt3xvTT"
  );
}

/** The one canonical fixture object, at three zoom levels. */
export function FixtureCard({
  fixture,
  variant = "row",
}: {
  fixture: UnifiedFixture;
  variant?: "hero" | "row" | "compact";
}) {
  const { openTradeDrawer } = usePmammSigner();
  const [proofOpen, setProofOpen] = useState(false);
  const pill = STATE_PILL[fixture.state];
  const cta = primaryCta(fixture);
  const drawerCta =
    fixture.venue === "pmamm" && fixture.state === "committing" && fixture.rawVault
      ? fixture.rawVault
      : null;

  return (
    <article className={`st-card ${variant === "hero" ? "st-card--hero" : ""} st-fixture`}>
      <div className="st-fixture-meta">
        <span className={`st-pill ${pill.cls}`}>{pill.label}</span>
        <span className="st-pill st-pill--verifier">
          {fixture.validatorLabel.includes("Operator")
            ? "Operator Attested"
            : fixture.validatorLabel.includes("Pyth")
            ? "Pyth"
            : fixture.validatorLabel.includes("Bound verifier")
            ? "Bound Verifier"
            : "TxLINE Merkle"}
        </span>
        <span className="st-fixture-venue">
          {fixture.competition ? `${fixture.competition} · ` : ""}
          {fixture.venue === "pmamm" ? "pm-AMM" : "Parimutuel"}
        </span>
      </div>

      <div>
        <h3 className="st-fixture-title">{fixture.title}</h3>
        {variant !== "compact" && (
          <p className="st-fixture-question">{fixture.question}</p>
        )}
      </div>

      <CtaLine fixture={fixture} />

      <PotSplitBar
        yes={fixture.yesAmount}
        no={fixture.noAmount}
        unit={fixture.unit}
        winningSide={fixture.winningSide}
      />

      {variant === "hero" && <LifecycleStepper state={fixture.state} />}

      {fixture.state === "settled" && (
        <div className="st-fixture-proof">
          <ProofHashReveal
            value={
              fixture.proofStatement ||
              `${fixture.question} → ${fixture.winningSide?.toUpperCase() ?? "VOID"}`
            }
          />
          {fixture.explorerUrl && (
            <a href={fixture.explorerUrl} target="_blank" rel="noreferrer">
              Solana Explorer ↗
            </a>
          )}
        </div>
      )}

      {fixture.state === "settled" && proofOpen && (
        <div className="st-fixture-proof-detail">
          <div className="st-proof-row">
            <span className="st-proof-k">Verifier</span>
            <span className="st-proof-v">{fixture.validatorLabel}</span>
          </div>
          <div className="st-proof-row">
            <span className="st-proof-k">Bound claim</span>
            <span className="st-proof-v">{fixture.proofStatement || fixture.question}</span>
          </div>
          <div className="st-proof-row">
            <span className="st-proof-k">Authority</span>
            <span className="st-proof-v">
              {fixture.venue === "pmamm"
                ? "Stoppage PDA (35Pay49…HYwi) · 0 admin keys"
                : "Proof-gated settlement PDA · 0 admin keys"}
            </span>
          </div>
          <div className="st-proof-row">
            <span className="st-proof-k">On-chain proof</span>
            <span className="st-proof-v">
              {isAtomicSettled(fixture) ? (
                <>
                  <a href={ATOMIC_RESOLVE_TX} target="_blank" rel="noreferrer">
                    Atomic resolve tx ↗
                  </a>
                  <span className="st-proof-dim"> · claim tx KVRL9fp…</span>
                </>
              ) : fixture.explorerUrl ? (
                <a href={fixture.explorerUrl} target="_blank" rel="noreferrer">
                  Market account ↗
                </a>
              ) : (
                "On-chain record linked on receipts"
              )}
            </span>
          </div>
        </div>
      )}

      <div className="st-fixture-cta">
        {fixture.state === "settled" ? (
          <>
            <button
              type="button"
              className="st-btn st-btn--primary"
              aria-expanded={proofOpen}
              onClick={() => setProofOpen((v) => !v)}
            >
              {proofOpen ? "Hide proof ▴" : "Inspect proof ▾"}
            </button>
            <Link href="/receipts" className="st-fixture-cta-alt">
              All receipts →
            </Link>
          </>
        ) : drawerCta ? (
          <>
            <button
              type="button"
              className="st-btn st-btn--primary"
              onClick={() => openTradeDrawer(drawerCta.vaultId)}
            >
              {cta.label}
            </button>
            <Link href="/pmamm" className="st-fixture-cta-alt">
              Vaults →
            </Link>
          </>
        ) : (
          <Link href={cta.href} className="st-btn st-btn--primary">
            {cta.label}
          </Link>
        )}
      </div>
    </article>
  );
}
