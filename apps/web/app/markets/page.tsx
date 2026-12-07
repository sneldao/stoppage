"use client";

import Link from "next/link";
import { StadiumBackdrop } from "@/components/design/StadiumBackdrop";

import { useMemo, useState } from "react";
import { useMarkets } from "@/lib/markets/useMarkets";
import { useMyPositions } from "@/lib/markets/useMyPositions";
import { useStoppageStore } from "@/store";
import { MatchPulse } from "@/components/MatchPulse";
import { OpenPositionsBanner } from "@/components/OpenPositionsBanner";
import { KeystoneBanner } from "@/components/KeystoneBanner";
import { FixtureCard } from "@/components/design/FixtureCard";
import { isFixtureLive } from "@/lib/match/fixtures";
import { useFixtures } from "@/lib/match/useFixtures";
import { useAttestEvents } from "@/lib/match/useAttestEvents";
import { usePmammVaults } from "@/lib/pmamm/usePmammVaults";
import { buildUnifiedFixtures, type FixtureLifecycle } from "@/lib/fixtures/unified";
import { useFlipGroup } from "@/lib/motion/useFlipGroup";

type BoardFilter = "all" | "open" | "settling" | "settled";

const FILTERS: { id: BoardFilter; label: string; states: FixtureLifecycle[] }[] = [
  { id: "all", label: "All", states: ["live", "committing", "upcoming", "settling", "settled"] },
  { id: "open", label: "Live & Open", states: ["live", "committing", "upcoming"] },
  { id: "settling", label: "Settling", states: ["settling"] },
  { id: "settled", label: "Settled", states: ["settled"] },
];

export default function MarketsPage() {
  useMarkets();
  useMyPositions();
  const markets = useStoppageStore((s) => s.markets);
  const marketsLoading = useStoppageStore((s) => s.marketsLoading);
  const { fixtures, fixturesLoading } = useFixtures();
  const { byMatchId: attestByMatchId } = useAttestEvents();
  const { vaults } = usePmammVaults();

  const [filter, setFilter] = useState<BoardFilter>("all");
  const [showArchive, setShowArchive] = useState(false);
  const { scopeRef, capture } = useFlipGroup(`${filter}-${showArchive}`);

  const unified = useMemo(
    () =>
      buildUnifiedFixtures({
        vaults,
        markets: Object.values(markets),
        fixtures,
        attestByMatchId,
        nowMs: Date.now(),
      }),
    [vaults, markets, fixtures, attestByMatchId]
  );

  const curated = useMemo(() => unified.filter((f) => !f.archived), [unified]);
  const archived = useMemo(() => unified.filter((f) => f.archived), [unified]);

  const counts = useMemo(() => {
    const c: Record<BoardFilter, number> = { all: curated.length, open: 0, settling: 0, settled: 0 };
    for (const f of curated) {
      if (f.state === "live" || f.state === "committing" || f.state === "upcoming") c.open += 1;
      else if (f.state === "settling") c.settling += 1;
      else if (f.state === "settled") c.settled += 1;
    }
    return c;
  }, [curated]);

  const visible = useMemo(() => {
    const states = FILTERS.find((f) => f.id === filter)!.states;
    const list = curated.filter((f) => states.includes(f.state));
    return showArchive ? [...list, ...archived.filter((f) => states.includes(f.state))] : list;
  }, [curated, archived, filter, showArchive]);

  const archivedInFilter = useMemo(() => {
    const states = FILTERS.find((f) => f.id === filter)!.states;
    return archived.filter((f) => states.includes(f.state)).length;
  }, [archived, filter]);

  const verifiedCount = useMemo(
    () =>
      Object.values(markets).filter((m) => m.status === "settled" && m.verifications > 0).length +
      vaults.filter((v) => v.winningSide !== 0).length,
    [markets, vaults]
  );

  const hasLive =
    useMemo(() => fixtures.some((f) => isFixtureLive(f)), [fixtures]) ||
    vaults.some((v) => v.launched && v.winningSide === 0);

  const loading = marketsLoading && fixturesLoading && vaults.length === 0;

  return (
    <main className="app-shell st-has-backdrop">
      <StadiumBackdrop scene="tailgate" height="header" />
      <div className="market-explorer markets-page">
        <MatchPulse
          live={hasLive}
          signalVersion={0}
          lastSignalType={null}
          className="match-pulse match-pulse--tape"
        />

        <div className="markets-header">
          <div className="markets-header__copy">
            <h1>Fixtures</h1>
          </div>
          <div className="markets-header__meta">
            <span className="markets-header__live" aria-live="polite">
              <i className={hasLive ? "live-dot" : "schedule-dot"} />
              {hasLive ? "Match in play · board live" : "Board updates live"}
            </span>
            <Link href="/receipts" className="markets-header__proofs">
              Verified on-chain · {verifiedCount} proofs →
            </Link>
          </div>
        </div>

        <div className="markets-toolbar">
          <div className="markets-filter-chips" role="group" aria-label="Fixture state filters">
            {FILTERS.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  className={active ? "active" : ""}
                  onClick={() => {
                    capture();
                    setFilter(item.id);
                  }}
                >
                  {item.label}
                  <span className="markets-filter-count">{counts[item.id]}</span>
                </button>
              );
            })}
          </div>
        </div>

        <OpenPositionsBanner />
        <KeystoneBanner />

        {loading && unified.length === 0 ? (
          <div className="explorer-skeleton" aria-label="Loading fixtures">
            {[0, 1, 2].map((i) => (
              <div className="explorer-skeleton-row" key={i}>
                <span className="skeleton-line skeleton-line--title" />
                <span className="skeleton-line skeleton-line--meta" />
                <span className="skeleton-line skeleton-line--bar" />
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="st-card" style={{ marginTop: 18 }}>
            <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: 13, lineHeight: 1.6 }}>
              Nothing in this state right now.{" "}
              <Link href="/pmamm" style={{ color: "var(--lime)" }}>
                The live vaults are one click away →
              </Link>
            </p>
          </div>
        ) : (
          <>
            <div className="st-board-grid" ref={scopeRef}>
              {visible.map((fixture) => (
                <div key={fixture.id} data-flip-card>
                  <FixtureCard fixture={fixture} variant="row" />
                </div>
              ))}
            </div>
            {archivedInFilter > 0 && (
              <button
                type="button"
                className="st-archive-toggle"
                onClick={() => setShowArchive((v) => !v)}
                aria-expanded={showArchive}
              >
                {showArchive
                  ? `Hide ${archivedInFilter} unseeded devnet archive markets`
                  : `Show ${archivedInFilter} unseeded devnet archive markets`}
              </button>
            )}
          </>
        )}
      </div>
    </main>
  );
}
