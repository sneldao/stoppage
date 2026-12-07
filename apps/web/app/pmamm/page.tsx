"use client";

import Link from "next/link";
import { StadiumBackdrop } from "@/components/design/StadiumBackdrop";

import { useCallback, useEffect, useState } from "react";
import { PmammTrade } from "@/components/PmammTrade";
import { PotSplitBar } from "@/components/design/PotSplitBar";
import { LifecycleStepper } from "@/components/design/LifecycleStepper";
import { ProofHashReveal } from "@/components/design/ProofHashReveal";
import type { FixtureLifecycle } from "@/lib/fixtures/unified";

/**
 * /pmamm — the week's build delta, made inspectable.
 *
 * Framing rule (learned the hard way from an outside review): the page
 * is settlement infrastructure, not a sportsbook, and the trust model
 * of the demo artifact is stated in the first paragraph — not in a
 * footnote. The demo vault is OPERATOR-ATTESTED: a desk key signed the
 * observation, and the mechanism guarantees who could verify it and
 * that the signature checked — not that the number is true. Where the
 * claim is stronger (TxLINE's Merkle-anchored stats), the same
 * instruction takes that proof unchanged.
 *
 * What the mechanism guarantees for every vault listed here, exactly:
 *   1. The vault authority pinned the verifier AT CREATION (immutable
 *      on-chain binding: validator program + its accounts + the claim
 *      statement). No caller can substitute their own verifier,
 *      their own config, or a different question.
 *   2. The market's authority is the vault PDA — no key can resolve it.
 *   3. The only resolution door is the Stoppage program, and it signs
 *      only after the bound verifier confirms the bound claim, inside
 *      the same transaction.
 * What it does NOT guarantee: that an operator-attested observation
 * reflects reality. That's the oracle's trust model, visible above
 * the fold — the signing key is the oracle.
 */

interface PmammVaultBinding {
  vault: string;
  authority: string;
  validatorProgram: string;
  statement: string;
  createdAt: number;
}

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
  commitEndTs: number;
  binding: PmammVaultBinding | null;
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

/** The settlement program's accounts, for labelling which validator
 * resolved what. */
const ATTESTATION_VALIDATOR = "CJ5VvvWqFeP6MfNyyDPvZ3kNNj4h1bbQrv1iQsPF4TDp";
const TXLINE_VALIDATOR = "6pW64gN1s2uqjHkn1unFeEjAwJkPGHoppGvS715wyP2J";

/** Landed failed transactions — the mechanism rejecting bad input is
 * the strongest evidence, and each of these is inspectable on-chain. */
const FAILURE_CASES: { label: string; detail: string; sig: string; stamp: string }[] = [
  {
    label: "a foreign validator is rejected",
    detail:
      "a keeper hands the settlement program a verifier that is not the one the vault authority pinned — the transaction reverts with ValidatorNotBound before any CPI. This is the exploit an outside review asked us to close: a fifteen-line program returning [1] can no longer resolve anyone's vault.",
    stamp: "ValidatorNotBound · Reverted",
    sig: "4buk3Fa8UZ2of7ty6zGo9s2w4oQo8VRfZnG95WMXF8RdyWwGqEMyKX5pWzJQZ7SyNMw8w4WTrR9mWGbL7Nn3RsSV",
  },
  {
    label: "a proof that contradicts the claim is rejected",
    detail:
      "the observation verified true (YES) but the caller asked for the NO side — the program refuses to sign a resolution its own proof contradicts. The operator's key cannot lie about the side, only attest the number.",
    stamp: "ProofOutcomeMismatch · Reverted",
    sig: "5Qmiq22uEowL2WbzTx9kc1v5CyyfENaikV6vtv4wVwZT6aH8d2RsPjqdt1sWmwJd3VgP7cuqXwkA1Fg8cMC3e5my",
  },
];

function validatorLabel(p: string | undefined): string {
  if (p === ATTESTATION_VALIDATOR) return "operator attestation (ed25519, desk key)";
  if (p === TXLINE_VALIDATOR) return "TxLINE Merkle-anchored stats";
  return p ? `${p.slice(0, 8)}…` : "unknown";
}

function fmtDate(ts: number): string {
  return new Date(ts * 1000).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** "prop_over:7.5:tsdb:x" → "punts over 7.5" (display only). */
function claimLabel(stmt: string): string {
  const m = /^([a-z0-9_]+?)_(over|under|above|below|equals):(-?[\d.]+):/i.exec(stmt);
  if (!m) return stmt;
  const [, stat, op, threshold] = m;
  const statLabel = stat === "prop" ? "the stat" : stat.replace(/_/g, " ");
  return `${statLabel} ${op} ${threshold}`;
}

/** Same lifecycle rules as lib/fixtures/unified — kept local so the page
 * doesn't pull the full unified model just to badge a vault. */
function vaultLifecycle(vault: VaultRow, nowSec: number): FixtureLifecycle {
  if (vault.winningSide !== 0) return "settled";
  if (vault.launched && nowSec < vault.marketEndTs) return "live";
  if (vault.launched) return "settling";
  if (nowSec < vault.commitEndTs) return "committing";
  return "settling";
}

const VAULT_PILL: Record<FixtureLifecycle, { cls: string; label: string }> = {
  live: { cls: "st-pill--live", label: "Live" },
  committing: { cls: "st-pill--committing", label: "Committing" },
  upcoming: { cls: "st-pill--upcoming", label: "Upcoming" },
  settling: { cls: "st-pill--settling", label: "Settling" },
  settled: { cls: "st-pill--settled", label: "Settled" },
};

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

  const lifecycle = vaultLifecycle(vault, Math.floor(Date.now() / 1000));
  const pill = VAULT_PILL[lifecycle];
  const bindingOk =
    vault.binding !== null &&
    vault.resolverIsStoppage &&
    proofOkStatement(vault.binding.statement, proof?.statement);

  const outcome = vault.winningSide === 1 ? "YES" : "NO";
  return (
    <div className="st-card st-card--evidence keystone-receipt-row evidence-row">
      <div className="st-fixture-meta">
        <span className={`st-pill ${pill.cls}`}>{pill.label}</span>
        {vault.binding && (
          <span className="st-pill st-pill--verifier">
            {vault.binding.validatorProgram === TXLINE_VALIDATOR
              ? "TxLINE Merkle"
              : vault.binding.validatorProgram === ATTESTATION_VALIDATOR
                ? "Operator Attested"
                : "Bound Verifier"}
          </span>
        )}
        <span className="st-fixture-venue">
          {!vault.resolverIsStoppage && "resolver is not Stoppage · "}
          {!vault.binding && "no verifier binding · "}
          {vault.commitCount} commit{vault.commitCount === 1 ? "" : "s"} · pm-AMM
        </span>
      </div>
      <strong className="evidence-title st-fixture-title">{vault.name}</strong>
      <PotSplitBar
        yes={vault.yesTotal}
        no={vault.noTotal}
        unit="mUSDC"
        winningSide={vault.winningSide === 1 ? "yes" : vault.winningSide === 2 ? "no" : null}
      />
      <LifecycleStepper state={lifecycle} />
      <div className="evidence-data">
        {vault.launched ? (
          resolved ? (
            <>
              resolved{" "}
              <strong className={vault.winningSide === 1 ? "evidence-yes" : "evidence-no"}>
                {outcome}
              </strong>
              {vault.settled ? " · paid out" : ""} · {fmtDate(vault.marketEndTs)}
            </>
          ) : (
            `market live · closes ${fmtDate(vault.marketEndTs)}`
          )
        ) : (
          `committing · closes ${fmtDate(vault.commitEndTs)}`
        )}
      </div>
      {vault.binding && (
        <div className="evidence-binding">
          <span className="evidence-label">pinned at creation</span>
          verifier{" "}
          <strong>{validatorLabel(vault.binding.validatorProgram)}</strong> · claim
          &ldquo;<ProofHashReveal value={claimLabel(vault.binding.statement)} />&rdquo; · immutable on-chain
          binding — no caller can substitute another verifier, config, or question
        </div>
      )}
      {proof && (
        <div className="evidence-receipt">
          <span className="evidence-label">decoded receipt</span>
          verifier {validatorLabel(vault.binding?.validatorProgram)}; claim &ldquo;
          <ProofHashReveal value={claimLabel(proof.statement ?? "")} />&rdquo;;{" "}
          <span className={(proof.outcome ?? "") === "yes" ? "st-stamp st-stamp--yes" : "st-stamp st-stamp--no"}>
            VERIFIED · {(proof.outcome ?? "").toUpperCase()}
          </span>
          ; the Stoppage PDA signed pm-AMM&apos;s resolve only after the proof
          verified — same transaction.{" "}
          {vault.binding?.validatorProgram === ATTESTATION_VALIDATOR && (
            <span className="evidence-scope">
              Honest scope: operator-attested — the desk key{" "}
              <code>{proof.resolver?.slice(0, 8)}…</code> signed the observation.
              The mechanism guarantees who could verify and that the signature
              checked; it does not certify the number reflects reality.
            </span>
          )}
        </div>
      )}
      {proofError && <div className="receipts-row-error">{proofError}</div>}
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
        {proof?.explorerUrl && (
          <a href={proof.explorerUrl} target="_blank" rel="noreferrer">
            resolve tx ↗
          </a>
        )}
        <a
          href={`https://explorer.solana.com/address/${vault.vaultPda}?cluster=devnet`}
          target="_blank"
          rel="noreferrer"
        >
          check it yourself ↗
        </a>
      </div>
    </div>
  );
}

function proofOkStatement(bindingStmt: string, proofStmt: string | undefined): boolean {
  return !!proofStmt && bindingStmt === proofStmt;
}

export default function PmammPage() {
  const [data, setData] = useState<VaultsResponse | null>(null);

  const refresh = useCallback(() => {
    fetch("/api/pmamm/vaults")
      .then((r) => r.json())
      .then((d: VaultsResponse) => setData(d))
      .catch(() => setData({ ok: false, error: "failed to read vaults from chain" }));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const vaults = data?.vaults ?? [];

  return (
    <main className="app-shell st-has-backdrop">
      <StadiumBackdrop scene="handoff" height="header" />
      <div className="keystone-page">
        <section className="keystone-receipts" aria-label="Proof-gated pm-AMM vaults">
          <nav className="st-breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Desk</Link> <span aria-hidden="true">/</span>{" "}
            <Link href="/markets">Fixtures</Link> <span aria-hidden="true">/</span>{" "}
            <span aria-current="page">Vaults</span>
          </nav>
          <div className="keystone-receipts-head">
            <h1>Vaults only a proof can resolve</h1>
          </div>

          {data?.ok && <PmammTrade vaults={vaults} onRefresh={refresh} />}

          <div className="keystone-receipts-head">
            <p className="keystone-receipts-note">
              pm-AMM — the open-source implementation of Paradigm&apos;s pm-AMM
              design — lists its own top risk as &ldquo;centralized admin-only
              resolution.&rdquo; These vaults remove it: the verifier is pinned at
              creation (immutable on-chain — program, accounts, and the exact claim),
              the market&apos;s authority is the vault PDA so no key can resolve it,
              and the only resolution door signs solely after the bound verifier
              confirms the bound claim in the same transaction. The two live vaults
              resolve from <strong>TxLINE&apos;s Merkle-anchored stats on real
              fixtures</strong> — no operator key anywhere in the loop.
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
            <strong>The failure cases are the evidence.</strong> These transactions
            are landed on-chain, reverted by the settlement program:
          </p>
          {FAILURE_CASES.map((f) => (
            <div key={f.sig} className="keystone-receipt-row evidence-row">
              <div className="evidence-head">
                <strong className="evidence-title">{f.label}</strong>
                <span className="evidence-tags">
                  <span className="st-stamp st-stamp--reverted">{f.stamp}</span>
                  <a
                    href={`https://explorer.solana.com/tx/${f.sig}?cluster=devnet`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    reverted tx ↗
                  </a>
                </span>
              </div>
              <div className="evidence-receipt">{f.detail}</div>
            </div>
          ))}

          <p className="keystone-receipts-note">
            If the proof never arrives, pm-AMM&apos;s void grace period opens after
            the close and every stake is refunded — a resolver that disappears
            cannot trap funds.
          </p>

          <p className="keystone-receipts-note">
            Devnet mock USDC only; the settlement program&apos;s upgrade authority
            is still our deployer key on devnet, and none of this is audited. Run
            the same loop yourself:{" "}
            <a
              href="https://github.com/sneldao/stoppage/tree/main/examples/pm-amm-desk"
              target="_blank"
              rel="noreferrer"
            >
              examples/pm-amm-desk
            </a>{" "}
            is the whole desk — create a vault (resolver + verifier pinned), commit,
            launch, settle it proof-gated, claim. Operators building their own
            vaults:{" "}
            <Link href="/operators">the SDK is the product surface →</Link>
          </p>
        </section>
      </div>
    </main>
  );
}
