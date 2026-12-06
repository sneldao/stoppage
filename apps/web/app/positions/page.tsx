"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { impliedProbability, type Market, type Position } from "@stoppage/sdk";
import { useMarkets } from "@/lib/markets/useMarkets";
import { useMyPositions } from "@/lib/markets/useMyPositions";
import { useStoppageStore } from "@/store";
import { formatSol as SOL, formatMarketQuestion, isPropMatchId } from "@/lib/format";
import { useFixtures } from "@/lib/match/useFixtures";
import { useAttestEvents } from "@/lib/match/useAttestEvents";
import { usePmammVaults, type PmammVaultRow } from "@/lib/pmamm/usePmammVaults";
import {
  fetchVaultPosition,
  loadBurner,
  type VaultPosition,
} from "@/lib/pmamm-trade";
import { StatsPanel } from "@/components/StatsPanel";
import { PositionHistory } from "@/components/PositionHistory";
import { MatchPulse } from "@/components/MatchPulse";
import { PositionsEmptyState } from "@/components/PositionsEmptyState";
import { OddsNumber } from "@/components/OddsNumber";
import { OddsSparkline } from "@/components/OddsSparkline";

function positionPayout(market: Market, position: Position): number {
  if (position.side === "yes") {
    const oppPool = market.noPool;
    const yourPool = market.yesPool;
    if (yourPool <= 0) return position.amountLamports;
    return position.amountLamports + Math.floor((position.amountLamports * oppPool) / yourPool);
  }
  const oppPool = market.yesPool;
  const yourPool = market.noPool;
  if (yourPool <= 0) return position.amountLamports;
  return position.amountLamports + Math.floor((position.amountLamports * oppPool) / yourPool);
}

function OpenPositionCard({ market, position, matchTitle }: { market: Market; position: Position; matchTitle: string | null }) {
  const odds = impliedProbability(market);
  const potentialReturn = positionPayout(market, position);
  const isSettling = market.status === "awaiting_settlement";

  return (
    <div className={`open-position-card open-position-card--${market.status}`}>
      <div className="open-position-card-head">
        <span className={`returning-hero-side returning-hero-side--${position.side}`}>
          {position.side.toUpperCase()}
        </span>
        <div className="open-position-card-meta">
          <h2>{matchTitle ?? formatMarketQuestion(market.predicate)}</h2>
          <p>
            {matchTitle ? formatMarketQuestion(market.predicate) : `${isPropMatchId(String(market.predicate.matchId)) ? "Prop" : "Match"} ${market.predicate.matchId}`} · {market.status.replace("_", " ")}
            {isSettling && <span className="open-position-card-settling"> · settling</span>}
          </p>
        </div>
      </div>
      <div className="open-position-card-stats">
        <div>
          <span>Staked</span>
          <strong>{SOL(position.amountLamports)}</strong>
        </div>
        <div>
          <span>Odds</span>
          <strong><OddsNumber value={odds[position.side]} /></strong>
        </div>
        <div>
          <span>Potential return</span>
          <strong>{SOL(potentialReturn)}</strong>
        </div>
      </div>
      <div className="open-position-card-spark" aria-label="Odds movement">
        <span>YES odds</span>
        <OddsSparkline marketId={market.id} currentYes={odds.yes} width={180} height={26} />
      </div>
      <div className="open-position-card-actions">
        <Link href={`/markets/${market.id}`} className="setup-guide-cta">
          {isSettling ? "Awaiting result" : "Watch market"} <span>→</span>
        </Link>
        <Link href={`/match?match=${encodeURIComponent(String(market.predicate.matchId))}`} className="returning-hero-link">
          Match room
        </Link>
      </div>
    </div>
  );
}

function VaultPositionRow({ vault, pos }: { vault: PmammVaultRow; pos: VaultPosition }) {
  const nowSec = Math.floor(Date.now() / 1000);
  const state =
    vault.winningSide !== 0
      ? "settled"
      : vault.launched && nowSec < vault.marketEndTs
        ? "live"
        : vault.launched
          ? "settling"
          : nowSec < vault.commitEndTs
            ? "committing"
            : "settling";
  const pill: Record<string, string> = {
    live: "st-pill--live",
    committing: "st-pill--committing",
    settling: "st-pill--settling",
    settled: "st-pill--settled",
  };
  return (
    <div className="st-card st-card--evidence keystone-receipt-row evidence-row">
      <div className="st-fixture-meta">
        <span className={`st-pill ${pill[state]}`}>
          {state === "settled" ? "Settled" : state[0].toUpperCase() + state.slice(1)}
        </span>
        <span className="st-fixture-venue">pm-AMM</span>
      </div>
      <strong className="evidence-title st-fixture-title">{vault.name}</strong>
      <div className="evidence-data st-tabular">
        committed {pos.yesAmount.toFixed(0)} YES · {pos.noAmount.toFixed(0)} NO mUSDC
        {vault.winningSide !== 0 && (
          <>
            {" "}· resolved{" "}
            <strong className={vault.winningSide === 1 ? "evidence-yes" : "evidence-no"}>
              {vault.winningSide === 1 ? "YES" : "NO"}
            </strong>
          </>
        )}
      </div>
      <div className="receipts-row-actions evidence-actions">
        <Link href="/pmamm">Manage / claim on Vaults →</Link>
      </div>
    </div>
  );
}

export default function PositionsPage() {
  useMarkets();
  useMyPositions();
  const { connection } = useConnection();
  const { publicKey } = useWallet();
  const positions = useStoppageStore((s) => s.positions);
  const markets = useStoppageStore((s) => s.markets);
  const { fixtures } = useFixtures();
  const { byMatchId: attestByMatchId } = useAttestEvents();
  const { vaults } = usePmammVaults();
  const [burnerPk, setBurnerPk] = useState<PublicKey | null>(null);
  const [vaultPositions, setVaultPositions] = useState<Record<string, VaultPosition>>({});

  // Restore any burner key so pm-AMM commits made without a wallet show up.
  useEffect(() => {
    setBurnerPk(loadBurner()?.publicKey ?? null);
  }, []);

  const activeOwner = publicKey ?? burnerPk;

  useEffect(() => {
    if (!activeOwner || vaults.length === 0) {
      setVaultPositions({});
      return;
    }
    let live = true;
    void Promise.all(
      vaults.map(async (v) => {
        try {
          const pos = await fetchVaultPosition(connection, activeOwner, new PublicKey(v.vaultPda));
          return [v.vaultPda, pos] as const;
        } catch {
          return null;
        }
      })
    ).then((rows) => {
      if (!live) return;
      const out: Record<string, VaultPosition> = {};
      for (const r of rows) {
        if (r && r[1].exists && (r[1].yesAmount > 0 || r[1].noAmount > 0)) out[r[0]] = r[1];
      }
      setVaultPositions(out);
    });
    return () => {
      live = false;
    };
  }, [connection, activeOwner, vaults]);

  const myVaults = vaults.filter((v) => vaultPositions[v.vaultPda]);

  const matchTitleFor = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of fixtures) map.set(f.matchId, `${f.Participant1} v ${f.Participant2}`);
    for (const [id, a] of attestByMatchId) {
      if (!map.has(id)) map.set(id, `${a.homeTeam} v ${a.awayTeam}`);
    }
    return (matchId: string) => map.get(matchId) ?? null;
  }, [fixtures, attestByMatchId]);

  const open = useMemo(() => {
    if (!publicKey) return [];
    const owner = publicKey.toBase58();
    return Object.values(positions)
      .filter((p) => {
        if (p.owner !== owner || p.amountLamports <= 0) return false;
        const m = markets[p.marketId];
        return m ? m.status === "open" || m.status === "awaiting_settlement" : true;
      })
      .map((p) => ({ position: p, market: markets[p.marketId] }))
      .filter((item): item is { position: Position; market: Market } => Boolean(item.market))
      .sort((a, b) => {
        // Open markets first, then by stake size
        const statusA = a.market.status === "open" ? 1 : 0;
        const statusB = b.market.status === "open" ? 1 : 0;
        if (statusA !== statusB) return statusB - statusA;
        return b.position.amountLamports - a.position.amountLamports;
      });
  }, [publicKey, positions, markets]);

  const hasOpenAction = open.some(({ market }) => market.status === "open");

  return (
    <main className="app-shell">
      <div className="market-explorer">
        <MatchPulse live={hasOpenAction} signalVersion={0} lastSignalType={null} className="match-pulse match-pulse--tape" />
        <div className="explorer-heading">
          <div>
            <p className="eyebrow">Positions</p>
            <h1>Your live calls.</h1>
            <p>Everything you have riding right now, in one place.</p>
          </div>
          <Link href="/markets" className="explorer-back">
            Markets <span>→</span>
          </Link>
        </div>

        <div className="positions-body">
          <div className="positions-list-col">
            {myVaults.length > 0 && (
              <section aria-label="pm-AMM vault positions">
                <h2 className="st-section-title">pm-AMM vault positions</h2>
                {myVaults.map((v) => (
                  <VaultPositionRow key={v.vaultId} vault={v} pos={vaultPositions[v.vaultPda]} />
                ))}
              </section>
            )}
            {open.length === 0 ? (
              publicKey || burnerPk ? <PositionsEmptyState /> : <PositionsTeaser />
            ) : (
              <div className="open-positions-grid">
                {open.map(({ market, position }) => (
                  <OpenPositionCard
                    key={positionKey(position)}
                    market={market}
                    position={position}
                    matchTitle={matchTitleFor(String(market.predicate.matchId))}
                  />
                ))}
              </div>
            )}
          </div>

          <aside className="positions-side-col">
            <StatsPanel />
            <PositionHistory />
          </aside>
        </div>
      </div>
    </main>
  );
}

function positionKey(p: Pick<Position, "marketId" | "owner">) {
  return `${p.marketId}:${p.owner}`;
}

function PositionsTeaser() {
  return (
    <section className="st-card positions-tease-hero" aria-label="What to expect">
      <h3>Your positions live here.</h3>
      <p>
        Once you place a bet, this page becomes your personal dashboard: every open call,
        its live odds, and the potential return — all updating in real time as the match moves.
      </p>
      <div className="positions-tease-steps">
        <div className="positions-tease-step">
          <span>1</span>
          <strong>Pick a market</strong>
          <small>Choose YES or NO on a live in-play outcome.</small>
        </div>
        <div className="positions-tease-step">
          <span>2</span>
          <strong>Stake with one tap</strong>
          <small>Session-key betting signs instantly, no popup.</small>
        </div>
        <div className="positions-tease-step">
          <span>3</span>
          <strong>Watch it play out</strong>
          <small>Track stake, odds, and potential return until settlement.</small>
        </div>
      </div>
      <div className="positions-tease-ctas">
        <Link href="/markets" className="st-btn st-btn--primary">
          Browse fixtures →
        </Link>
        <Link href="/pmamm" className="st-btn st-btn--ghost">
          Try a live vault in 60s →
        </Link>
      </div>
    </section>
  );
}
