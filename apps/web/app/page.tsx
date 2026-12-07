"use client";

import Link from "next/link";
import { StadiumBackdrop } from "@/components/design/StadiumBackdrop";

import { useEffect, useMemo, useState } from "react";
import { useMarkets } from "@/lib/markets/useMarkets";
import { useStoppageStore } from "@/store";
import { useFixtures } from "@/lib/match/useFixtures";
import { useAttestEvents } from "@/lib/match/useAttestEvents";
import { usePmammVaults } from "@/lib/pmamm/usePmammVaults";
import { buildUnifiedFixtures } from "@/lib/fixtures/unified";
import { FixtureCard } from "@/components/design/FixtureCard";
import { ProofHashReveal } from "@/components/design/ProofHashReveal";
import { MomentAlert } from "@/components/MomentAlert";
import { StreakCelebration } from "@/components/StreakCelebration";
import { ReminderWatcher } from "@/components/ReminderWatcher";
import { TOKEN_TICKER, tokenPageUrl } from "@/lib/campaign/token";

interface ReceiptsStats {
  settledTotal: number;
  verifiedCount: number;
}

interface LatestReceipt {
  question: string;
  matchId: string;
  outcome: string | null;
  marketId: string;
  settleSignature: string | null;
}

function useReceiptStats() {
  const [stats, setStats] = useState<ReceiptsStats | null>(null);
  const [latest, setLatest] = useState<LatestReceipt | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/receipts");
        if (!res.ok) return;
        const json = (await res.json()) as {
          receipts?: LatestReceipt[];
          stats?: ReceiptsStats;
        };
        if (cancelled) return;
        if (json.stats) setStats(json.stats);
        if (json.receipts?.length) setLatest(json.receipts[0]);
      } catch {
        /* non-fatal */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return { stats, latest };
}

const EXPLORER = "https://explorer.solana.com";

export default function Home() {
  const history = useStoppageStore((s) => s.history);
  const marketsLoading = useStoppageStore((s) => s.marketsLoading);

  const { markets } = useMarkets();
  const { fixtures } = useFixtures();
  const { byMatchId } = useAttestEvents();
  const { vaults, loading: vaultsLoading } = usePmammVaults();
  const { stats: receiptStats, latest: latestReceipt } = useReceiptStats();

  const unifiedFixtures = useMemo(
    () =>
      buildUnifiedFixtures({
        vaults,
        markets: Object.values(markets),
        fixtures,
        attestByMatchId: byMatchId,
        nowMs: Date.now(),
      }).filter((f) => !f.archived),
    [vaults, markets, fixtures, byMatchId]
  );

  // While the first vault fetch is in flight there may be no live fixture
  // yet — the hero shows a skeleton rather than a stale settled card.
  const heroPending = vaultsLoading && vaults.length === 0;
  const hero = heroPending
    ? null
    : unifiedFixtures.find((f) => f.state !== "settled") ?? unifiedFixtures[0] ?? null;
  // Desk cards prefer active vault fixtures and funded markets — never a
  // 0.00 SOL pool or a raw-code prop.
  const desk = unifiedFixtures
    .filter(
      (f) =>
        f.id !== hero?.id &&
        (f.venue === "pmamm" || f.yesAmount + f.noAmount > 0)
    )
    .sort((a, b) => (a.venue === "pmamm" ? 0 : 1) - (b.venue === "pmamm" ? 0 : 1))
    .slice(0, 3);
  const settledFixtures = unifiedFixtures.filter((f) => f.state === "settled");
  const latestProof = settledFixtures[0] ?? null;

  const verifiedCount =
    receiptStats?.verifiedCount ??
    receiptStats?.settledTotal ??
    Object.values(markets).filter((m) => m.status === "settled" && m.verifications > 0).length +
      vaults.filter((v) => v.winningSide !== 0).length;

  return (
    <main className="app-shell st-has-backdrop">
      <StadiumBackdrop scene="mancity" height="hero" />
      <MomentAlert signalType={null} signalVersion={0} snapshot={null} />
      <StreakCelebration history={history} />
      <ReminderWatcher fixtures={fixtures} />

      {/* ── Hero: proof-gated settlement, one live object ── */}
      <section className="st-home-hero">
        <div className="st-home-copy">
          <h1 className="st-headline-reveal">Settle on proof. Never on trust.</h1>
          <p className="st-home-lede">
            Football prediction markets on Solana where payout happens only
            after the result is cryptographically verified — Merkle-anchored
            stats, a pinned verifier, and a receipt you can replay forever.
          </p>
          <div className="st-home-stats">
            <span><b>{verifiedCount}</b> proofs verified on-chain</span>
            <span><b>0</b> admin keys</span>
            <span>Solana devnet</span>
          </div>
          <div className="st-home-ctas">
            <Link href="/pmamm" className="st-btn st-btn--primary">
              Trade live vault in 60s →
            </Link>
            <Link href="/markets" className="st-btn">
              Browse fixtures →
            </Link>
          </div>
        </div>

        <div className="st-home-stage">
          {heroPending ? (
            <article className="st-card st-card--hero st-fixture st-home-skeleton" aria-busy="true">
              <div className="st-fixture-meta">
                <span className="st-skel st-skel--pill" />
                <span className="st-skel st-skel--pill" />
              </div>
              <div>
                <h3 className="st-fixture-title st-skel st-skel--line">Reading live vaults…</h3>
                <p className="st-fixture-question">Fetching proof-gated markets from devnet.</p>
              </div>
              <div className="st-skel st-skel--bar" />
            </article>
          ) : hero ? (
            <FixtureCard fixture={hero} variant="hero" />
          ) : (
            <article className="st-card st-card--hero st-fixture">
              <div className="st-fixture-meta">
                <span className="st-pill st-pill--upcoming">Upcoming</span>
                <span className="st-pill st-pill--venue">Parimutuel</span>
              </div>
              <div>
                <h3 className="st-fixture-title">
                  {marketsLoading ? "Reading the board…" : "Next fixture"}
                </h3>
                <p className="st-fixture-question">
                  Live markets appear here the moment a fixture is on the desk.
                </p>
              </div>
              <div className="st-fixture-cta">
                <Link href="/markets" className="st-btn st-btn--primary">
                  Open the fixtures board →
                </Link>
              </div>
            </article>
          )}
        </div>
      </section>

      {/* ── On the desk now ── */}
      {desk.length > 0 && (
        <section className="st-home-band" aria-label="On the desk now">
          <div className="st-home-band-head">
            <h2>On the desk now</h2>
            <Link href="/markets">All fixtures →</Link>
          </div>
          <div className="st-home-grid">
            {desk.map((fixture) => (
              <FixtureCard key={fixture.id} fixture={fixture} variant="compact" />
            ))}
          </div>
        </section>
      )}

      {/* ── Latest verified proof ── */}
      <section className="st-home-band" aria-label="Latest verified proof">
        <div className="st-home-band-head">
          <h2>Latest verified proof</h2>
          <Link href="/receipts">All receipts →</Link>
        </div>
        {latestProof ? (
          <div className="st-home-proof">
            <span className={`st-fixture-verdict st-fixture-verdict--${latestProof.winningSide ?? "yes"}`}>
              Verdict · {(latestProof.winningSide ?? "yes").toUpperCase()}
            </span>
            <div>
              <p className="st-home-proof-title">{latestProof.title}</p>
              <p className="st-home-proof-sub">
                <ProofHashReveal
                  value={
                    latestProof.proofStatement ||
                    `${latestProof.question} → ${(latestProof.winningSide ?? "yes").toUpperCase()}`
                  }
                />
              </p>
            </div>
            {latestProof.explorerUrl && (
              <a href={latestProof.explorerUrl} target="_blank" rel="noreferrer">
                Verify on Solana Explorer ↗
              </a>
            )}
          </div>
        ) : latestReceipt ? (
          <div className="st-home-proof">
            <span className="st-fixture-verdict st-fixture-verdict--yes">
              Verdict · {(latestReceipt.outcome ?? "yes").toUpperCase()}
            </span>
            <div>
              <p className="st-home-proof-title">{latestReceipt.question}</p>
              <p className="st-home-proof-sub">
                <ProofHashReveal value={latestReceipt.settleSignature ?? latestReceipt.marketId} />
              </p>
            </div>
            <a
              href={`${EXPLORER}/address/${latestReceipt.marketId}?cluster=devnet`}
              target="_blank"
              rel="noreferrer"
            >
              Verify on Solana Explorer ↗
            </a>
          </div>
        ) : (
          <div className="st-home-proof">
            <p className="st-home-proof-sub">The first proof-gated settlement lands here.</p>
            <Link href="/receipts">All receipts →</Link>
          </div>
        )}
      </section>

      {/* ── How the door locks ── */}
      <section className="st-home-band" aria-label="How proof-gated settlement works">
        <div className="st-home-band-head">
          <h2>How the door locks</h2>
        </div>
        <div className="st-home-steps">
          <div>
            <span>01</span>
            <strong>Pin verifier at creation</strong>
            <p>Each market names the one validator program allowed to resolve it — written once, immutable.</p>
          </div>
          <div>
            <span>02</span>
            <strong>PDA holds market authority</strong>
            <p>No wallet can settle. A program-derived address owns the outcome until proof arrives.</p>
          </div>
          <div>
            <span>03</span>
            <strong>Proof verifies &amp; signs same tx</strong>
            <p>The Merkle receipt is checked and the payout signed in one atomic transaction.</p>
          </div>
        </div>
      </section>

      <footer className="app-footer">
        <div>
          <Link href="/" className="wordmark">STOPPAGE<span>.</span></Link>
          <span>© 2026</span>
        </div>
        <p>Built on Solana devnet · Match data from TxLINE · operator attestation (reference oracle) · <a href="https://pyth.network" target="_blank" rel="noreferrer">Pyth</a> validator deployed, devnet feed paused</p>
        <p>One settlement contract, two live proof paths on devnet: TxLINE sports + operator attestation (Pyth integrated, feed paused). <Link href="/operators">Built for operators →</Link></p>
        <p>
          <a href={tokenPageUrl() ?? "https://clawpump.tech/ansemhack/entry"} target="_blank" rel="noreferrer">
            {TOKEN_TICKER} entry ticket ↗
          </a>
        </p>
        <p className="footer-safety">Use only where permitted. Set limits and take breaks.</p>
      </footer>
    </main>
  );
}
