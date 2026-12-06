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

import { useCallback, useEffect, useMemo, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { Keypair, PublicKey } from "@solana/web3.js";
import {
  buildClaimTx,
  buildCommitTx,
  clearBurner,
  createBurner,
  fetchMusdcBalance,
  fetchSolBalance,
  fetchVaultPosition,
  loadBurner,
  sendTx,
  signerPubkey,
  type SignerHandle,
  type VaultPosition,
} from "@/lib/pmamm-trade";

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

type TxState =
  | { phase: "idle" }
  | { phase: "working"; note: string }
  | { phase: "done"; note: string; sig?: string }
  | { phase: "error"; note: string };

function short(pk: PublicKey): string {
  const s = pk.toBase58();
  return `${s.slice(0, 4)}…${s.slice(-4)}`;
}

function explorerTx(sig: string): string {
  return `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
}

export function PmammTrade({
  vaults,
  onRefresh,
}: {
  vaults: TradeVault[];
  onRefresh?: () => void;
}) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const walletModal = useWalletModal();

  const [burner, setBurner] = useState<Keypair | null>(null);
  const [musdc, setMusdc] = useState<number | null>(null);
  const [sol, setSol] = useState<number | null>(null);
  const [positions, setPositions] = useState<Record<string, VaultPosition>>({});
  const [txState, setTxState] = useState<TxState>({ phase: "idle" });
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Restore a burner on first client render.
  useEffect(() => {
    setBurner(loadBurner());
  }, []);

  // Wallet wins when connected; otherwise the burner signs.
  const handle: SignerHandle | null = useMemo(() => {
    if (wallet.publicKey && wallet.sendTransaction) {
      return {
        kind: "wallet",
        publicKey: wallet.publicKey,
        sendTransaction: wallet.sendTransaction,
      };
    }
    if (burner) return { kind: "burner", keypair: burner };
    return null;
  }, [wallet.publicKey, wallet.sendTransaction, burner]);

  const owner = handle ? signerPubkey(handle) : null;

  const refreshBalances = useCallback(async () => {
    if (!owner) return;
    const [m, s] = await Promise.all([
      fetchMusdcBalance(connection, owner),
      fetchSolBalance(connection, owner),
    ]);
    setMusdc(m);
    setSol(s);
  }, [connection, owner]);

  const refreshPositions = useCallback(async () => {
    if (!owner) return;
    const out: Record<string, VaultPosition> = {};
    await Promise.all(
      vaults.map(async (v) => {
        try {
          out[v.vaultPda] = await fetchVaultPosition(
            connection,
            owner,
            new PublicKey(v.vaultPda)
          );
        } catch {
          /* position may not exist yet */
        }
      })
    );
    setPositions(out);
  }, [connection, owner, vaults]);

  useEffect(() => {
    void refreshBalances();
    void refreshPositions();
  }, [refreshBalances, refreshPositions]);

  async function runTx(key: string, note: string, build: () => Promise<Parameters<typeof sendTx>[2]>) {
    if (!handle) return;
    setBusyKey(key);
    setTxState({ phase: "working", note });
    try {
      const ixs = await build();
      const sig = await sendTx(connection, handle, ixs);
      setTxState({ phase: "done", note: "confirmed", sig });
      await Promise.all([refreshBalances(), refreshPositions()]);
      onRefresh?.();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "transaction failed";
      setTxState({
        phase: "error",
        note: msg.includes("User rejected") ? "declined in wallet — nothing sent" : msg.slice(0, 180),
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function onFaucet() {
    if (!owner) return;
    setBusyKey("faucet");
    setTxState({ phase: "working", note: "requesting devnet mUSDC + SOL…" });
    try {
      const res = await fetch("/api/pmamm/faucet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: owner.toBase58() }),
      });
      const body = await res.json();
      if (!body.ok) {
        setTxState({
          phase: "error",
          note:
            res.status === 429
              ? "faucet is rate-limited to one claim per hour per wallet"
              : `faucet: ${body.error ?? "failed"}`,
        });
      } else {
        setTxState({ phase: "done", note: "faucet drip landed — wait a beat for confirmation" });
        setTimeout(() => void refreshBalances(), 4000);
      }
    } catch {
      setTxState({ phase: "error", note: "faucet request failed" });
    } finally {
      setBusyKey(null);
    }
  }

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
            onClick={() => setBurner(createBurner())}
          >
            quick start — burner wallet
          </button>
          <button className="st-btn pmamm-btn" onClick={() => walletModal.setVisible(true)}>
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
          onClick={() => void onFaucet()}
        >
          get devnet funds
        </button>
        {handle.kind === "burner" ? (
          <button
            className="st-btn st-btn--ghost pmamm-btn pmamm-btn-quiet"
            onClick={() => {
              clearBurner();
              setBurner(null);
            }}
          >
            discard burner
          </button>
        ) : (
          <button className="st-btn st-btn--ghost pmamm-btn pmamm-btn-quiet" onClick={() => void wallet.disconnect()}>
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
                onClick={() =>
                  void runTx(v.vaultPda, `committing ${amount} mUSDC YES…`, () =>
                    buildCommitTx(connection, owner!, new PublicKey(v.vaultPda), "yes", parsed)
                  )
                }
              >
                YES
              </button>
              <button
                className="st-btn st-btn--no pmamm-btn pmamm-btn-no"
                disabled={!valid || busyKey !== null}
                onClick={() =>
                  void runTx(v.vaultPda, `committing ${amount} mUSDC NO…`, () =>
                    buildCommitTx(connection, owner!, new PublicKey(v.vaultPda), "no", parsed)
                  )
                }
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
                onClick={() =>
                  void runTx(v.vaultPda, "claiming…", () =>
                    buildClaimTx(connection, owner!, new PublicKey(v.vaultPda))
                  )
                }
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
