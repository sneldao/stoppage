"use client";

/**
 * TradeDrawer — the zero-hop commit surface. Any committing pm-AMM card on
 * the site opens this sheet in place: no navigation, no lost context.
 * Desktop = 420px right slide-over; mobile = native bottom sheet.
 */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { usePmammSigner } from "@/components/PmammSignerProvider";
import { usePmammVaults } from "@/lib/pmamm/usePmammVaults";
import { buildUnifiedFixtures } from "@/lib/fixtures/unified";
import { PotSplitBar } from "./PotSplitBar";
import { LifecycleStepper } from "./LifecycleStepper";

const STAKES = [10, 25, 50];

function explorerTx(sig: string): string {
  return `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
}

function countdown(targetMs: number): string {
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

function short(base58: string): string {
  return `${base58.slice(0, 4)}…${base58.slice(-4)}`;
}

function StepCheck() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2 6.5l2.5 2.5L10 3.5" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function TradeDrawer() {
  const signer = usePmammSigner();
  const { vaults } = usePmammVaults();
  const [amount, setAmount] = useState("10");
  const [, setTick] = useState(0);

  const vault = vaults.find((v) => v.vaultId === signer.drawerVaultId) ?? null;
  const open = signer.drawerVaultId !== null;

  const fixture = useMemo(() => {
    if (!vault) return null;
    return buildUnifiedFixtures({
      vaults: [vault],
      markets: [],
      fixtures: [],
      attestByMatchId: new Map(),
      nowMs: Date.now(),
    })[0];
  }, [vault]);

  // Reset stake + ticking countdown while the sheet is open.
  useEffect(() => {
    if (open) setAmount("10");
  }, [open, signer.drawerVaultId]);
  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") signer.closeTradeDrawer();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, signer]);

  if (!open || !vault || !fixture) return null;

  const pos = signer.positions[vault.vaultPda];
  const hasPosition = pos?.exists && (pos.yesAmount > 0 || pos.noAmount > 0);
  const parsed = parseFloat(amount);
  const valid = Number.isFinite(parsed) && parsed > 0;
  const isCommitting = fixture.state === "committing";
  // Fresh burner with no funds — the faucet becomes the primary action.
  const dryBalance =
    signer.musdc === 0 || (signer.sol !== null && signer.sol < 0.005);
  const isSettled = fixture.state === "settled";
  const countdownTarget = isCommitting ? fixture.commitEndMs : fixture.kickoffMs;

  return (
    <div className="st-drawer-root" role="dialog" aria-modal="true" aria-label={`Trade ${fixture.title}`}>
      <div className="st-drawer-backdrop" onClick={signer.closeTradeDrawer} aria-hidden="true" />
      <aside className="st-drawer">
        <div className="st-drawer-grip" aria-hidden="true" />
        <header className="st-drawer-head">
          <div className="st-fixture-meta">
            <span className={`st-pill st-pill--${fixture.state}`}>
              {fixture.state[0].toUpperCase() + fixture.state.slice(1)}
            </span>
            <span className="st-pill st-pill--verifier">
              {fixture.validatorLabel.includes("Operator") ? "Operator Attested" : "TxLINE Merkle"}
            </span>
          </div>
          <button
            type="button"
            className="st-drawer-close"
            onClick={signer.closeTradeDrawer}
            aria-label="Close trade drawer"
          >
            ×
          </button>
        </header>

        <h2 className="st-drawer-title">{fixture.title}</h2>
        <p className="st-drawer-question">{fixture.question}</p>
        {countdownTarget && !isSettled && (
          <p className="st-fixture-clock">
            {isCommitting ? "Commits close in" : "Market ends in"}{" "}
            <strong>{countdown(countdownTarget)}</strong>
          </p>
        )}

        <PotSplitBar yes={vault.yesTotal} no={vault.noTotal} unit="mUSDC" winningSide={fixture.winningSide} />
        <LifecycleStepper state={fixture.state} />

        {isCommitting && (
          <ol className="st-drawer-steps" aria-label="Commit steps">
            <li className={`st-drawer-step${signer.handle ? " is-done" : " is-active"}`}>
              {signer.handle ? <StepCheck /> : null}
              <span>Signer</span>
            </li>
            <li className={`st-drawer-step${signer.handle && !dryBalance ? " is-done" : signer.handle ? " is-active" : ""}`}>
              {signer.handle && !dryBalance ? <StepCheck /> : null}
              <span>Devnet funds</span>
            </li>
            <li className={`st-drawer-step${hasPosition || signer.txState.phase === "done" ? " is-done" : signer.handle && !dryBalance ? " is-active" : ""}`}>
              {hasPosition || signer.txState.phase === "done" ? <StepCheck /> : null}
              <span>Commit</span>
            </li>
          </ol>
        )}

        {vault.binding && (
          <p className="st-drawer-binding">
            Verifier pinned at creation · immutable on-chain · PDA authority
          </p>
        )}

        {signer.txState.phase === "done" && signer.txState.sig ? (
          <div className="st-ticket-stub">
            <span className="st-stamp st-stamp--yes">Ticket stamped</span>
            <p className="st-ticket-note">{signer.txState.note}</p>
            {hasPosition && (
              <p className="st-ticket-pos st-tabular">
                Position · {pos!.yesAmount.toFixed(0)} YES · {pos!.noAmount.toFixed(0)} NO
              </p>
            )}
            <a href={explorerTx(signer.txState.sig)} target="_blank" rel="noreferrer">
              Solana Explorer ↗
            </a>
          </div>
        ) : signer.txState.phase !== "idle" ? (
          <p className={`st-drawer-tx st-drawer-tx--${signer.txState.phase}`}>
            {signer.txState.phase === "working" ? (
              <span className="st-pulse-dot" aria-hidden="true" />
            ) : signer.txState.phase === "error" ? (
              <svg className="st-drawer-tx-icon" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" strokeWidth="1.5" fill="none" />
              </svg>
            ) : null}
            {signer.txState.note}
          </p>
        ) : null}

        {!signer.handle ? (
          <div className="st-drawer-actions">
            <button type="button" className="st-btn st-btn--primary" onClick={signer.startBurner}>
              Quick start — burner wallet
            </button>
            <button type="button" className="st-btn" onClick={signer.openWalletModal}>
              Connect wallet
            </button>
            <p className="st-drawer-note">
              devnet only — test money, nothing real. the burner key stays in this browser.
            </p>
          </div>
        ) : (
          <>
            <div className="st-drawer-balance st-tabular">
              <strong>
                {signer.handle.kind} {signer.owner ? short(signer.owner.toBase58()) : ""}
              </strong>
              <span>
                {signer.musdc === null ? "…" : signer.musdc.toFixed(0)} mUSDC ·{" "}
                {signer.sol === null ? "…" : signer.sol.toFixed(3)} SOL
              </span>
              {!dryBalance && (
                <button
                  type="button"
                  className="st-btn st-drawer-faucet"
                  disabled={signer.busyKey !== null}
                  onClick={() => void signer.requestFaucet()}
                >
                  Get devnet funds
                </button>
              )}
            </div>
            {dryBalance && (
              <button
                type="button"
                className="st-btn st-btn--primary st-drawer-faucet-cta"
                disabled={signer.busyKey !== null}
                onClick={() => void signer.requestFaucet()}
              >
                Get devnet funds
              </button>
            )}

            {hasPosition && (
              <p className="st-drawer-position st-tabular">
                Your position: {pos!.yesAmount.toFixed(0)} YES · {pos!.noAmount.toFixed(0)} NO
              </p>
            )}

            {isCommitting && (
              <div className="st-drawer-actions">
                <div className="st-chips" role="group" aria-label="Preset stake amounts">
                  {STAKES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`st-chip${parsed === s ? " is-active" : ""}`}
                      onClick={() => setAmount(String(s))}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <label className="st-drawer-amount">
                  <input
                    className="pmamm-amount st-tabular"
                    type="number"
                    min="1"
                    step="1"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    aria-label="amount in mUSDC"
                  />
                  <span>mUSDC</span>
                </label>
                <div className="st-drawer-commit">
                  <button
                    type="button"
                    className="st-btn st-btn--yes"
                    disabled={!valid || signer.busyKey !== null}
                    onClick={() => void signer.commitVault(vault.vaultPda, "yes", parsed)}
                  >
                    Commit YES
                  </button>
                  <button
                    type="button"
                    className="st-btn st-btn--no"
                    disabled={!valid || signer.busyKey !== null}
                    onClick={() => void signer.commitVault(vault.vaultPda, "no", parsed)}
                  >
                    Commit NO
                  </button>
                </div>
              </div>
            )}

            {isSettled && hasPosition && (
              <div className="st-drawer-actions">
                <button
                  type="button"
                  className="st-btn st-btn--primary"
                  disabled={signer.busyKey !== null}
                  onClick={() => void signer.claimVault(vault.vaultPda)}
                >
                  Claim winnings
                </button>
              </div>
            )}
          </>
        )}

        <Link href="/pmamm" className="st-drawer-footer-link" onClick={signer.closeTradeDrawer}>
          Inspect full evidence on Vaults →
        </Link>
      </aside>
    </div>
  );
}
