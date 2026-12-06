"use client";

/**
 * PmammTrade — the interactive half of /pmamm.
 *
 * A judge (or any visitor) must be able to USE the primitive, not read
 * about it: one click to a burner wallet or connect their own, in-app
 * faucet, commit YES/NO on a live vault, position visible, claim after
 * the proof-gated resolution. The vault trades exactly like any other
 * pm-AMM vault — except no key can resolve it. That sentence is the
 * whole product; this panel makes it felt instead of asserted.
 */

import { useState } from "react";
import { usePmammSigner } from "@/components/PmammSignerProvider";
import type { PublicKey } from "@solana/web3.js";

interface TradeVault {
  vaultId: string;
  vaultPda: string;
  name: string;
  launched: boolean;
  market: string | null;
  winningSide: 0 | 1 | 2;
  settled: boolean;
  marketEndTs: number;
  commitEndTs: number;
}

function short(pk: PublicKey): string {
  const s = pk.toBase58();
  return `${s.slice(0, 4)}…${s.slice(-4)}`;
}

function explorerTx(sig: string): string {
  return `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
}

export function PmammTrade({
  vaults,
}: {
  vaults: TradeVault[];
  onRefresh?: () => void;
}) {
  const {
    handle,
    owner,
    musdc,
    sol,
    positions,
    txState,
    busyKey,
    startBurner,
    discardBurner,
    disconnectWallet,
    openWalletModal,
    requestFaucet,
    commitVault,
    claimVault,
  } = usePmammSigner();
  const [amounts, setAmounts] = useState<Record<string, string>>({});

  const now = Math.floor(Date.now() / 1000);
  const commitPhase = vaults.filter((v) => !v.launched && now < v.commitEndTs);
  const liveVaults = vaults.filter((v) => v.launched && v.winningSide === 0);
  const settledVaults = vaults.filter((v) => v.winningSide !== 0);

  /* ---------------- start strip ---------------- */

  if (!handle) {
    return (
      <div className="st-card keystone-receipt-row receipts-row pmamm-trade-start">
        <span>
          <strong>Trade it — don&apos;t take our word for it.</strong> These
          vaults are live on devnet. No account, no email: a burner wallet
          in one click, free test funds in ten seconds, and you are trading
          a market <strong>no key on Earth can resolve</strong> — check the
          binding on any row below.
        </span>
        <span className="pmamm-trade-actions">
          <button
            className="st-btn st-btn--primary pmamm-btn pmamm-btn-primary"
            onClick={startBurner}
          >
            quick start — burner wallet
          </button>
          <button className="st-btn pmamm-btn" onClick={openWalletModal}>
            connect wallet
          </button>
        </span>
        <span className="pmamm-trade-note">
          devnet only — test money, nothing real. the burner key stays in
          this browser; the wallet path uses Phantom or Solflare set to devnet.
        </span>
      </div>
    );
  }

  /* ---------------- active panel ---------------- */

  return (
    <div className="st-card keystone-receipt-row receipts-row pmamm-trade-panel">
      <span className="pmamm-trade-wallet-row st-tabular">
        <strong>
          {handle.kind === "burner" ? "burner" : "wallet"} {short(owner!)}
        </strong>{" "}
        · {musdc === null ? "…" : musdc.toFixed(0)} mUSDC ·{" "}
        {sol === null ? "…" : sol.toFixed(3)} SOL
        <button
          className="st-btn st-btn--primary pmamm-btn pmamm-btn-primary"
          disabled={busyKey !== null}
          onClick={() => void requestFaucet()}
        >
          get devnet funds
        </button>
        {handle.kind === "burner" ? (
          <button
            className="st-btn st-btn--ghost pmamm-btn pmamm-btn-quiet"
            onClick={discardBurner}
          >
            discard burner
          </button>
        ) : (
          <button className="st-btn st-btn--ghost pmamm-btn pmamm-btn-quiet" onClick={disconnectWallet}>
            disconnect
          </button>
        )}
      </span>

      {txState.phase !== "idle" && (
        <span className={`pmamm-trade-status pmamm-status-${txState.phase}`}>
          {txState.phase === "working" ? "⏳ " : txState.phase === "error" ? "✗ " : "✓ "}
          {txState.note}
          {txState.phase === "done" && txState.sig && (
            <>
              {" "}
              <a href={explorerTx(txState.sig)} target="_blank" rel="noreferrer">
                tx ↗
              </a>
            </>
          )}
        </span>
      )}

      {commitPhase.length === 0 && liveVaults.length === 0 && settledVaults.length === 0 && (
        <span>No vaults on the desk yet — the evidence rows below show resolved ones.</span>
      )}

      {commitPhase.map((v) => {
        const pos = positions[v.vaultPda];
        const amount = amounts[v.vaultPda] ?? "10";
        const parsed = parseFloat(amount);
        const valid = Number.isFinite(parsed) && parsed > 0;
        return (
          <span key={v.vaultPda} className="pmamm-trade-vault">
            <span>
              <strong>{v.name}</strong> — committing open, closes{" "}
              {new Date(v.commitEndTs * 1000).toLocaleString("en-GB", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "UTC",
              })}{" "}
              UTC
            </span>
            <span className="pmamm-trade-actions">
              <span className="st-chips" role="group" aria-label="Preset stake amounts">
                {[10, 25, 50].map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`st-chip${parsed === s ? " is-active" : ""}`}
                    onClick={() => setAmounts((a) => ({ ...a, [v.vaultPda]: String(s) }))}
                  >
                    {s}
                  </button>
                ))}
              </span>
              <input
                className="pmamm-amount"
                type="number"
                min="1"
                step="1"
                value={amount}
                onChange={(e) =>
                  setAmounts((a) => ({ ...a, [v.vaultPda]: e.target.value }))
                }
                aria-label="amount in mUSDC"
              />{" "}
              mUSDC on
              <button
                className="st-btn st-btn--yes pmamm-btn pmamm-btn-yes"
                disabled={!valid || busyKey !== null}
                onClick={() => void commitVault(v.vaultPda, "yes", parsed)}
              >
                YES
              </button>
              <button
                className="st-btn st-btn--no pmamm-btn pmamm-btn-no"
                disabled={!valid || busyKey !== null}
                onClick={() => void commitVault(v.vaultPda, "no", parsed)}
              >
                NO
              </button>
            </span>
            {pos?.exists && (pos.yesAmount > 0 || pos.noAmount > 0) && (
              <span className="pmamm-trade-note">
                your position: {pos.yesAmount.toFixed(0)} YES · {pos.noAmount.toFixed(0)} NO
              </span>
            )}
          </span>
        );
      })}

      {liveVaults.map((v) => {
        const pos = positions[v.vaultPda];
        return (
          <span key={v.vaultPda} className="pmamm-trade-vault">
            <span>
              <strong>{v.name}</strong> — market live, trading on the pm-AMM curve.
              Committed positions carry into the AMM at launch.
            </span>
            {pos?.exists && (pos.yesAmount > 0 || pos.noAmount > 0) && (
              <span className="pmamm-trade-note">
                your commit position: {pos.yesAmount.toFixed(0)} YES · {pos.noAmount.toFixed(0)} NO
              </span>
            )}
          </span>
        );
      })}

      {settledVaults.map((v) => {
        const pos = positions[v.vaultPda];
        const hasPosition = pos?.exists && (pos.yesAmount > 0 || pos.noAmount > 0);
        if (!hasPosition) return null;
        return (
          <span key={v.vaultPda} className="pmamm-trade-vault">
            <span>
              <strong>{v.name}</strong> — resolved{" "}
              {v.winningSide === 1 ? "YES" : "NO"} by proof. your position:{" "}
              {pos!.yesAmount.toFixed(0)} YES · {pos!.noAmount.toFixed(0)} NO
            </span>
            <span className="pmamm-trade-actions">
              <button
                className="st-btn st-btn--primary pmamm-btn pmamm-btn-primary"
                disabled={busyKey !== null}
                onClick={() => void claimVault(v.vaultPda)}
              >
                claim winnings
              </button>
            </span>
          </span>
        );
      })}
    </div>
  );
}
