"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/**
 * /pmamm — the week's build delta, made inspectable.
 *
 * Every vault listed here was created with `resolver = the Stoppage
 * pmamm_resolver PDA`. pm-AMM's own launch path then makes the vault
 * PDA the market's authority — no key can call resolve_market — so
 * the market's only resolution door is `resolve_bet_vault`, gated on
 * the resolver. Ours is a program that refuses to sign until a
 * validator proof verifies on-chain in the same transaction.
 *
 * Everything else on the row is stock pm-AMM read from chain: the
 * pot, the launched market, the winning side. The proof receipt for
 * each resolved vault comes from /api/proof/<market> — the same
 * oracle-agnostic route the sports markets use, because the vault
 * resolves emit the same MarketResolved event the settlement program
 * has always emitted.
 */

interface VaultRow {
  vaultId: string;
  vaultPda: string;
  name: string;
  resolver: string;
  resolverIsStoppage: boolean;
  yesTotal: number;
  noTotal: number;
  commitCount: number;
  launched: boolean;
  market: string | null;
  winningSide: 0 | 1 | 2; // pm-AMM encoding: 0 unresolved, 1 YES, 2 NO
  settled: boolean;
  marketEndTs: number;
}

interface VaultsResponse {
  ok: boolean;
  vaults?: VaultRow[];
  error?: string;
}

/** Same shape as /api/proof/[market] (see the receipts page). */
interface ProofResponse {
  ok: boolean;
  signature?: string;
  statement?: string;
  merkleRoot?: string;
  outcome?: string;
  resolver?: string;
  explorerUrl?: string;
  error?: string;
}

function fmtDate(ts: number): string {
  return new Date(ts * 1000).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function VaultRow({ vault }: { vault: VaultRow }) {
  const [proof, setProof] = useState<ProofResponse | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  const resolved = vault.winningSide !== 0;

  useEffect(() => {
    if (!vault.market || !resolved) return;
    let live = true;
    fetch(`/api/proof/${vault.market}`)
      .then((r) => r.json())
      .then((p: ProofResponse) => {
        if (!live) return;
        if (p.ok) setProof(p);
        else setProofError(p.error ?? "receipt not readable yet");
      })
      .catch((e: unknown) => {
        if (live) setProofError(e instanceof Error ? e.message : "proof fetch failed");
      });
    return () => {
      live = false;
    };
  }, [vault.market, resolved]);

  const pot = vault.yesTotal + vault.noTotal;
  const yesBps = pot > 0 ? Math.round((vault.yesTotal / pot) * 10000) : 5000;

  return (
    <div className="keystone-receipt-row receipts-row">
      <span>
        <strong>{vault.name}</strong>{" "}
        {vault.resolverIsStoppage ? (
          <span className="receipts-week-tag">Stoppage resolver</span>
        ) : (
          <span className="receipts-row-error">resolver is not Stoppage</span>
        )}
      </span>
      <span>
        pot {pot.toFixed(0)} mUSDC · YES {vault.yesTotal.toFixed(0)}/
        NO {vault.noTotal.toFixed(0)} · seed {yesBps} bps ·{" "}
        {vault.launched
          ? resolved
            ? `resolved ${vault.winningSide === 1 ? "YES" : "NO"}${vault.settled ? " · paid out" : ""}`
            : "market live"
          : "committing"}
        {" · closes "}
        {fmtDate(vault.marketEndTs)}
      </span>
      <span className="receipts-row-actions">
        {vault.market && (
          <a
            href={`https://explorer.solana.com/address/${vault.market}?cluster=devnet`}
            target="_blank"
            rel="noreferrer"
          >
            market ↗
          </a>
        )}
        <a
          href={`https://explorer.solana.com/address/${vault.vaultPda}?cluster=devnet`}
          target="_blank"
          rel="noreferrer"
        >
          vault ↗
        </a>
        {proof?.explorerUrl && (
          <a href={proof.explorerUrl} target="_blank" rel="noreferrer">
            resolve tx ↗
          </a>
        )}
      </span>
      {proof && (
        <span className="receipts-row">
          proof-gated resolution · claim &ldquo;{proof.statement}&rdquo; · root{" "}
          <code>{proof.merkleRoot?.slice(0, 16)}…</code> · outcome{" "}
          <strong>{(proof.outcome ?? "").toUpperCase()}</strong> · signed by the
          Stoppage resolver PDA, verified on-chain in the same transaction
        </span>
      )}
      {proofError && <span className="receipts-row-error">{proofError}</span>}
    </div>
  );
}

export default function PmammPage() {
  const [data, setData] = useState<VaultsResponse | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/pmamm/vaults")
      .then((r) => r.json())
      .then((d: VaultsResponse) => {
        if (live) setData(d);
      })
      .catch(() => {
        if (live) setData({ ok: false, error: "failed to read vaults from chain" });
      });
    return () => {
      live = false;
    };
  }, []);

  const vaults = data?.vaults ?? [];

  return (
    <main className="app-shell">
      <div className="keystone-page">
        <section className="keystone-receipts" aria-label="Proof-gated pm-AMM vaults">
          <div className="keystone-receipts-head">
            <p className="eyebrow">The week&apos;s build · pm-AMM resolution layer</p>
            <h1>Vaults only a proof can resolve</h1>
            <p className="keystone-receipts-note">
              Each vault below runs on pm-AMM (the Paradigm pm-AMM, live on Solana)
              and was created with one line of configuration: its resolver is the
              Stoppage PDA. pm-AMM&apos;s own launch flow then makes the vault PDA
              the market authority — so no admin key, multisig, or committee can
              resolve it. The only door left is our program, and it opens only
              after a validator verifies the proof on-chain, inside the same
              transaction that resolves the market. A raw key attempting the
              resolution directly is rejected Unauthorized.
            </p>
          </div>

          {!data && <p>Reading vaults from chain…</p>}
          {data && !data.ok && <p className="receipts-row-error">{data.error}</p>}
          {data?.ok && vaults.length === 0 && (
            <p>No vaults found on devnet yet.</p>
          )}
          {vaults.map((v) => (
            <VaultRow key={v.vaultId} vault={v} />
          ))}

          <p className="keystone-receipts-note">
            Devnet mock USDC only. Run the same loop yourself:{" "}
            <a
              href="https://github.com/sneldao/stoppage/tree/main/examples/pm-amm-desk"
              target="_blank"
              rel="noreferrer"
            >
              examples/pm-amm-desk
            </a>{" "}
            is the whole desk — create a vault with our resolver pinned, commit,
            launch, settle it proof-gated, claim. Operators building their own
            vaults:{" "}
            <Link href="/operators">the SDK is the product surface →</Link>
          </p>
        </section>
      </div>
    </main>
  );
}
