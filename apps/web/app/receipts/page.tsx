"use client";

import Link from "next/link";
import { StadiumBackdrop } from "@/components/design/StadiumBackdrop";

import { useCallback, useEffect, useState } from "react";
import type { Market } from "@stoppage/sdk";
import { useMarkets } from "@/lib/markets/useMarkets";
import { useStoppageStore } from "@/store";
import { oracleInfoFor } from "@/lib/oracle";
import { exportCardAsPng } from "@/lib/share/exportCardAsPng";
import { buildProofTweet, buildTweetIntent, buildWeekReceiptTweet, proofVerifyLine } from "@/lib/share/tweet";
import { operatorLabelFor } from "@/lib/desks";
import { ExpectationsStrip } from "@/components/ExpectationsStrip";
import { usePmammVaults, type PmammVaultRow } from "@/lib/pmamm/usePmammVaults";
import { PotSplitBar } from "@/components/design/PotSplitBar";
import { ProofHashReveal } from "@/components/design/ProofHashReveal";

const ATTESTATION_VALIDATOR = "CJ5VvvWqFeP6MfNyyDPvZ3kNNj4h1bbQrv1iQsPF4TDp";
const TXLINE_VALIDATOR = "6pW64gN1s2uqjHkn1unFeEjAwJkPGHoppGvS715wyP2J";

/** "prop_over:7.5:tsdb:x" → "punts over 7.5" (display only). */
function claimLabel(stmt: string): string {
  const m = /^([a-z0-9_]+?)_(over|under|above|below|equals):(-?[\d.]+):/i.exec(stmt);
  if (!m) return stmt;
  const [, stat, op, threshold] = m;
  const statLabel = stat === "prop" ? "the stat" : stat.replace(/_/g, " ");
  return `${statLabel} ${op} ${threshold}`;
}

/** Settled pm-AMM vault — proof-gated resolution, same evidence grammar. */
function SettledVaultRow({ vault }: { vault: PmammVaultRow }) {
  const verifier =
    vault.binding?.validatorProgram === TXLINE_VALIDATOR
      ? "TxLINE Merkle"
      : vault.binding?.validatorProgram === ATTESTATION_VALIDATOR
        ? "Operator Attested"
        : "Bound Verifier";
  const outcome = vault.winningSide === 1 ? "YES" : "NO";
  return (
    <div className="st-card st-card--evidence keystone-receipt-row evidence-row">
      <div className="st-fixture-meta">
        <span className="st-pill st-pill--settled">Settled</span>
        <span className="st-pill st-pill--verifier">{verifier}</span>
        <span className="st-fixture-venue">pm-AMM · proof-gated resolve</span>
      </div>
      <strong className="evidence-title st-fixture-title">{vault.name}</strong>
      <PotSplitBar
        yes={vault.yesTotal}
        no={vault.noTotal}
        unit="mUSDC"
        winningSide={vault.winningSide === 1 ? "yes" : "no"}
      />
      <div className="evidence-receipt">
        <span className="evidence-label">resolved by proof</span>
        {" "}
        <span className={vault.winningSide === 1 ? "st-stamp st-stamp--yes" : "st-stamp st-stamp--no"}>
          VERIFIED · {outcome}
        </span>
        {vault.binding && (
          <>
            {" · "}
            claim &ldquo;
            <ProofHashReveal value={claimLabel(vault.binding.statement)} />
            &rdquo;
          </>
        )}
        {" · "}the Stoppage PDA signed pm-AMM&apos;s resolve only after the bound
        verifier confirmed — same transaction.
      </div>
      <div className="receipts-row-actions evidence-actions">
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
      </div>
    </div>
  );
}

/**
 * /receipts — the cumulative Settled Week track record.
 *
 * Every proof-gated settlement on the market program (sports via TxLINE,
 * price windows, attested paths — each via its bound validator) is a settled Market account. The
 * chain is the source of truth; /api/receipts scans it and only annotates
 * settle-tx signatures from the keeper ledger. The pitch is the count:
 * N proofs, 0 admin keys, every tx inspectable.
 */

interface ReceiptRowData {
  marketId: string;
  question: string;
  kind: string;
  matchId: string;
  outcome: string | null;
  oracle: string | null;
  settlesAt: string | null;
  closesAt: string;
  verifications: number;
  yesPool: number;
  noPool: number;
  settleSignature: string | null;
  week: boolean;
}

interface ReceiptsResponse {
  receipts: ReceiptRowData[];
  stats: { settledTotal: number; verifiedCount: number; weekCount: number };
  degraded?: boolean;
}

/** Response shape from /api/proof/[market] (same as ProofPanel's). */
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

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function poolSol(row: ReceiptRowData): string {
  return ((row.yesPool + row.noPool) / 1e9).toFixed(2);
}

function ReceiptRow({
  row,
  market,
}: {
  row: ReceiptRowData;
  market: Market | undefined;
}) {
  const [proof, setProof] = useState<ProofResponse | null>(null);
  const [busy, setBusy] = useState<"card" | "tweet" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const oracle = oracleInfoFor(row.oracle);

  const ensureProof = useCallback(async (): Promise<ProofResponse | null> => {
    if (proof) return proof;
    const resp = await fetch(`/api/proof/${row.marketId}`);
    const data: ProofResponse = await resp.json();
    if (!data.ok || !data.merkleRoot || !data.explorerUrl) {
      throw new Error(data.error ?? "Receipt not readable on-chain yet");
    }
    setProof(data);
    return data;
  }, [proof, row.marketId]);

  const downloadCard = async () => {
    if (!market) {
      setError("Market still loading from chain — try again in a moment.");
      return;
    }
    setBusy("card");
    setError(null);
    try {
      const p = await ensureProof();
      if (!p) return;
      await exportCardAsPng(
        {
          kind: "proof",
          market,
          merkleRoot: p.merkleRoot!,
          settleSig: p.signature ?? row.settleSignature ?? "",
          oracleLabel: oracle.name,
          attestedBy: operatorLabelFor(p.resolver) ?? undefined,
        },
        `stoppage-proof-${row.marketId.slice(0, 8)}.png`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to build card");
    } finally {
      setBusy(null);
    }
  };

  const shareTweet = async () => {
    if (!market) {
      setError("Market still loading from chain — try again in a moment.");
      return;
    }
    setBusy("tweet");
    setError(null);
    try {
      const p = await ensureProof();
      if (!p) return;
      const explorerUrl = p.explorerUrl!;
      const text = row.week
        ? buildWeekReceiptTweet(market, explorerUrl, proofVerifyLine(oracle.name, p.resolver))
        : buildProofTweet(
            market,
            p.merkleRoot!,
            explorerUrl,
            `${window.location.origin}/markets/${row.marketId}`,
            proofVerifyLine(oracle.name, p.resolver)
          );
      window.open(buildTweetIntent(text), "_blank", "noopener,noreferrer");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to build share");
    } finally {
      setBusy(null);
    }
  };

  const verdict = (row.outcome ?? "").toLowerCase();
  return (
    <div className={`st-card st-card--evidence keystone-receipt-row receipts-row${row.week ? " receipts-row--week" : ""}`}>
      <div className="st-receipt-head">
        <span className="st-receipt-q">
          {row.week && <span className="receipts-week-tag">Settled Week</span>}
          {row.question}
        </span>
        <span className={`st-fixture-verdict${verdict === "yes" ? " st-fixture-verdict--yes" : verdict === "no" ? " st-fixture-verdict--no" : ""}`}>
          {(row.outcome ?? "—").toUpperCase()}
        </span>
      </div>
      <div className="st-receipt-meta">
        {oracle.name} · {row.verifications} verification{row.verifications === 1 ? "" : "s"} ·{" "}
        {poolSol(row)} SOL pool · settled {fmtDate(row.settlesAt)}
      </div>
      <div className="receipts-row-actions st-receipt-actions">
        <Link href={`/markets/${row.marketId}#proof`}>Verify ↗</Link>
        {row.settleSignature ? (
          <a
            href={`https://explorer.solana.com/tx/${row.settleSignature}?cluster=devnet`}
            target="_blank"
            rel="noreferrer"
          >
            settle tx ↗
          </a>
        ) : (
          <a
            href={`https://explorer.solana.com/address/${row.marketId}?cluster=devnet`}
            target="_blank"
            rel="noreferrer"
          >
            account ↗
          </a>
        )}
        <button type="button" onClick={downloadCard} disabled={busy !== null}>
          {busy === "card" ? "Building…" : "Download card"}
        </button>
        <button type="button" onClick={shareTweet} disabled={busy !== null}>
          {busy === "tweet" ? "Building…" : "Share on X"}
        </button>
      </div>
      {error && <span className="receipts-row-error">{error}</span>}
    </div>
  );
}

export default function ReceiptsPage() {
  useMarkets();
  const markets = useStoppageStore((s) => s.markets);
  const { vaults } = usePmammVaults();
  const settledVaults = vaults.filter((v) => v.winningSide !== 0);
  const [data, setData] = useState<ReceiptsResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showZeroPool, setShowZeroPool] = useState(false);

  // Funded or Settled-Week receipts lead; zero-pool devnet test receipts
  // stay inspectable behind a toggle.
  const fundedReceipts =
    data?.receipts.filter((row) => row.yesPool + row.noPool > 0 || row.week) ?? [];
  const zeroPoolReceipts =
    data?.receipts.filter((row) => row.yesPool + row.noPool === 0 && !row.week) ?? [];

  useEffect(() => {
    let live = true;
    fetch("/api/receipts")
      .then((r) => r.json())
      .then((d: ReceiptsResponse) => {
        if (live) setData(d);
      })
      .catch((e: unknown) => {
        if (live) setLoadError(e instanceof Error ? e.message : "Failed to load receipts");
      });
    return () => {
      live = false;
    };
  }, []);

  return (
    <main className="app-shell st-has-backdrop">
      <StadiumBackdrop scene="receipt" height="header" />
      <div className="keystone-page">
        <section className="keystone-receipts" aria-label="Settlement receipts">
          <div className="keystone-receipts-head">
            <h1>
              {data
                ? `${data.stats.settledTotal + settledVaults.length} proofs`
                : "Counting proofs…"}{" "}
              · 0 admin keys · devnet
            </h1>
            <p className="keystone-receipts-note">
              Every market here settled only after a validator proof verified on-chain — in the
              same transaction that released the funds. No admin key moved a lamport on any of
              them. The count also includes every 30-minute SOL/USD interval settle, which
              comes in too often to list one by one. New rows appear every weekend as the
              weekly SOL/USD window settles.
            </p>
            <ExpectationsStrip />
          </div>

          {loadError && <p className="receipts-row-error">{loadError}</p>}
          {!data && !loadError && <p>Fetching settled markets from chain…</p>}
          {data?.degraded && (
            <p className="receipts-row-error">
              RPC partially degraded — some accounts may be missing from this view.
            </p>
          )}

          {settledVaults.length > 0 && (
            <>
              <h2 className="st-section-title">Proof-gated pm-AMM settlements</h2>
              {settledVaults.map((v) => (
                <SettledVaultRow key={v.vaultId} vault={v} />
              ))}
            </>
          )}

          {fundedReceipts.map((row) => (
            <ReceiptRow key={row.marketId} row={row} market={markets[row.marketId]} />
          ))}
          {zeroPoolReceipts.length > 0 && (
            <button
              type="button"
              className="st-btn st-btn--ghost st-receipts-toggle"
              onClick={() => setShowZeroPool((v) => !v)}
            >
              {showZeroPool ? "Hide" : "Show"} {zeroPoolReceipts.length} zero-pool devnet test receipts
            </button>
          )}
          {showZeroPool &&
            zeroPoolReceipts.map((row) => (
              <ReceiptRow key={row.marketId} row={row} market={markets[row.marketId]} />
            ))}
          {data && data.receipts.length === 0 && (
            <p>No settled markets found on devnet yet.</p>
          )}

          <p className="keystone-receipts-note">
            Devnet SOL only. Verify any row yourself: the market account, the settlement
            transaction, and the anchored proof are all public.{" "}
            <Link href="/keystone">Read the keystone story →</Link>
          </p>
        </section>
      </div>
    </main>
  );
}
