"use client";

import Link from "next/link";
import { StadiumBackdrop } from "@/components/design/StadiumBackdrop";

import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { impliedProbability, type Market } from "@stoppage/sdk";
import { useMarkets } from "@/lib/markets/useMarkets";
import { useMyPositions } from "@/lib/markets/useMyPositions";
import { useStoppageStore } from "@/store";
import { MatchkeeperStatus } from "@/components/MatchkeeperStatus";
import { ProofPath } from "@/components/ProofPath";
import { MarketWindow } from "@/components/MarketWindow";
import { formatSol as SOL, formatMarketQuestion, isPropMatchId } from "@/lib/format";
import { LiveMatchBar, type MatchPhaseState } from "@/components/LiveMatchBar";
import { ReplayLauncher } from "@/components/ReplayLauncher";
import { OddsSparkline } from "@/components/OddsSparkline";
import { MatchSignal } from "@/components/MatchSignal";
import { JevMind } from "@/components/JevMind";
import { useJevMind } from "@/lib/jev/useJevMind";
import { MatchPulse } from "@/components/MatchPulse";
import { MomentAlert } from "@/components/MomentAlert";
import { MatchFixturePicker } from "@/components/MatchFixturePicker";
import { MatchSlate } from "@/components/MatchSlate";
import { ReminderWatcher } from "@/components/ReminderWatcher";
import { useMatchSignals } from "@/lib/match/useMatchSignals";
import { isFixtureLive, isFixtureScheduled, fixtureStartTimeMs } from "@/lib/match/fixtures";
import { safeStartTime, useCountdown } from "@/lib/time/useCountdown";
import { useFixtures, useFixtureScore } from "@/lib/match/useFixtures";
import { useAttestEvent } from "@/lib/match/useAttestEvent";
import { useAttestEvents } from "@/lib/match/useAttestEvents";
import { isAttestMatchId } from "@/lib/match/attest";
import { isFixtureGatedMarket, useBettingGate } from "@/lib/match/useBettingGate";
import { useMatchRoomReplay } from "@/lib/replay/useMatchRoomReplay";
import { snapshotIsFresh, type LiveMatchSnapshot } from "@/lib/match/types";
import { usePmammVaults } from "@/lib/pmamm/usePmammVaults";
import { buildUnifiedFixtures, type UnifiedFixture } from "@/lib/fixtures/unified";
import { PotSplitBar } from "@/components/design/PotSplitBar";
import { LifecycleStepper } from "@/components/design/LifecycleStepper";
import { usePmammSigner } from "@/components/PmammSignerProvider";

const VAULT_STATE_PILL: Record<UnifiedFixture["state"], { cls: string; label: string }> = {
  live: { cls: "st-pill--live", label: "Live" },
  committing: { cls: "st-pill--committing", label: "Committing" },
  upcoming: { cls: "st-pill--upcoming", label: "Upcoming" },
  settling: { cls: "st-pill--settling", label: "Settling" },
  settled: { cls: "st-pill--settled", label: "Settled" },
};

function vaultCountdown(targetMs: number | null): string {
  if (!targetMs) return "";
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

function VaultClock({ targetMs }: { targetMs: number }) {
  const [label, setLabel] = useState(() => vaultCountdown(targetMs));
  useEffect(() => {
    const id = window.setInterval(() => setLabel(vaultCountdown(targetMs)), 1000);
    return () => window.clearInterval(id);
  }, [targetMs]);
  return <strong className="st-tabular">{label}</strong>;
}

/** pm-AMM vault stage — keeps the room alive when no fixture is in play. */
function VaultStage({ fixture }: { fixture: UnifiedFixture }) {
  const { openTradeDrawer } = usePmammSigner();
  const pill = VAULT_STATE_PILL[fixture.state];
  const countdownTarget = fixture.state === "committing" ? fixture.commitEndMs : fixture.kickoffMs;
  const countdownLabel = fixture.state === "committing" ? "Commits close in" : fixture.state === "upcoming" ? "Kicks off in" : fixture.state === "live" ? "Market ends in" : null;
  return (
    <article className="st-card st-card--hero st-fixture" aria-label="Featured proof-gated vault">
      <div className="st-fixture-meta">
        <span className={`st-pill ${pill.cls}`}>{pill.label}</span>
        <span className="st-pill st-pill--verifier">
          {fixture.validatorLabel.includes("Operator") ? "Operator Attested" : fixture.validatorLabel.includes("Bound verifier") ? "Bound Verifier" : "TxLINE Merkle"}
        </span>
        <span className="st-fixture-venue">
          {fixture.competition ? `${fixture.competition} · ` : ""}pm-AMM
        </span>
      </div>
      <div>
        <h3 className="st-fixture-title">{fixture.title}</h3>
        <p className="st-fixture-question">{fixture.question}</p>
      </div>
      {countdownLabel && countdownTarget ? (
        <div className="st-fixture-clock">
          {countdownLabel} <VaultClock targetMs={countdownTarget} />
        </div>
      ) : fixture.state === "settling" ? (
        <div className="st-fixture-clock">Full time · awaiting proof anchor</div>
      ) : null}
      <PotSplitBar yes={fixture.yesAmount} no={fixture.noAmount} unit={fixture.unit} winningSide={fixture.winningSide} />
      <LifecycleStepper state={fixture.state} />
      <div className="st-fixture-cta">
        {fixture.rawVault && fixture.state === "committing" ? (
          <>
            <button
              type="button"
              className="st-btn st-btn--primary"
              onClick={() => openTradeDrawer(fixture.rawVault!.vaultId)}
            >
              Commit YES / NO on pm-AMM →
            </button>
            <Link href="/pmamm" className="st-fixture-cta-alt">
              Vaults →
            </Link>
          </>
        ) : (
          <Link href="/pmamm" className="st-btn st-btn--primary">
            Commit YES / NO on pm-AMM →
          </Link>
        )}
      </div>
    </article>
  );
}

function MatchRoomContent() {
  const searchParams = useSearchParams();
  const { markets } = useMarkets();
  useMyPositions();
  const { publicKey } = useWallet();
  const positions = useStoppageStore((state) => state.positions);
  const feed = useStoppageStore((state) => state.feed);
  const { fixtures } = useFixtures();
  const { vaults } = usePmammVaults();
  const [replaySnapshot, setReplaySnapshot] = useState<LiveMatchSnapshot | null>(null);
  const replayStatus = useStoppageStore((state) => state.replayStatus);

  const orderedMarkets = useMemo(
    () => Object.values(markets).sort((a, b) => a.closesAt.localeCompare(b.closesAt)),
    [markets]
  );
  const matchIds = useMemo(
    () => [...new Set(orderedMarkets.map((market) => String(market.predicate.matchId)))],
    [orderedMarkets]
  );

  // Operator-attested plane: matches like "tsdb:2406978" (the Orlando City
  // vs FC Cincinnati keystone) have no TxLINE fixture — labels come from
  // the tsdb event list.
  const attestList = useAttestEvents();

  const requestedMatchId = searchParams.get("match");
  // Selection: an explicit ?match= wins — for a market OR any known
  // fixture/attested event, so slate links can pre-focus a room before
  // its markets exist; otherwise the first match with real context
  // (TxLINE fixture or attested event), live ones first.
  // Price-feed and custom /launch markets never auto-focus the room —
  // their raw ids ("SOL/USD:<ts>", "DEMO-…") used to drown it.
  const selectedMatchId = useMemo(() => {
    if (requestedMatchId && (
      matchIds.includes(requestedMatchId)
      || fixtures.some((f) => f.matchId === requestedMatchId)
      || attestList.byMatchId.has(requestedMatchId)
    )) return requestedMatchId;
    const contextIds = matchIds.filter(
      (id) => fixtures.some((f) => f.matchId === id) || attestList.byMatchId.has(id)
    );
    const liveId = contextIds.find((id) => {
      const f = fixtures.find((fx) => fx.matchId === id);
      return (f && isFixtureLive(f)) || (attestList.byMatchId.get(id)?.inPlay ?? false);
    });
    return liveId ?? contextIds[0] ?? null;
  }, [requestedMatchId, matchIds, fixtures, attestList.byMatchId]);

  // Void-state killer: the nearest scheduled kickoff. The room always
  // has a subject — a live match, a replay, or the next kickoff — so it
  // never reads as stale. Falls back to legacy first-fixture behaviour
  // only when nothing is scheduled ahead.
  const nextFixture = useMemo(() => {
    const now = Date.now();
    const upcoming = fixtures
      .filter((item) => isFixtureScheduled(item) && fixtureStartTimeMs(item) > now)
      .sort((a, b) => fixtureStartTimeMs(a) - fixtureStartTimeMs(b));
    return upcoming[0] ?? null;
  }, [fixtures]);

  const fixture = useMemo(() => {
    if (selectedMatchId) return fixtures.find((item) => item.matchId === selectedMatchId) ?? null;
    return fixtures.find((item) => isFixtureLive(item)) ?? nextFixture ?? fixtures[0] ?? null;
  }, [fixtures, selectedMatchId, nextFixture]);

  const attest = useAttestEvent(selectedMatchId);
  const attestFixture = attest?.fixture ?? null;
  const attestInPlay = attest?.inPlay ?? false;
  const attestSnapshot = attest?.snapshot ?? null;

  const live = isFixtureLive(fixture) || attestInPlay;

  // pm-AMM vault fixtures — when no TxLINE match is in play and nothing was
  // explicitly requested, the nearest active vault keeps the room alive.
  const vaultFocus = useMemo(() => {
    if (requestedMatchId) return null;
    const list = buildUnifiedFixtures({
      vaults,
      markets: [],
      fixtures,
      attestByMatchId: attestList.byMatchId,
      nowMs: Date.now(),
    });
    return list.find((f) => f.state !== "settled") ?? null;
  }, [requestedMatchId, vaults, fixtures, attestList.byMatchId]);
  // Only auto-replay when there's genuinely no match context to focus — a
  // scheduled (or live) real match shows its own board, not a replay.
  const deadTime = !live && !fixture && !attestFixture && !requestedMatchId;
  const { isReplay, launching: launchingReplay } = useMatchRoomReplay({
    enabled: deadTime,
    fixtures,
  });
  const polledSnapshot = useFixtureScore(live && fixture ? fixture.FixtureId : null);
  const snapshot = live ? (attestSnapshot ?? polledSnapshot) : replaySnapshot;

  const { signalVersion, lastSignalType, scoringTeam, handleMatchEvent, setLastSignalType } = useMatchSignals({
    snapshot,
    detect: live,
  });

  const onMatchEvent = useCallback((evt: { type: string; team?: unknown }) => {
    handleMatchEvent(evt);
    if (!live && (evt.type === "corner_awarded" || evt.type === "card_shown")) {
      setReplaySnapshot((prev) => prev ? {
        ...prev,
        stats: {
          corners: prev.stats.corners + (evt.type === "corner_awarded" ? 1 : 0),
          cards: prev.stats.cards + (evt.type === "card_shown" ? 1 : 0),
        },
      } : prev);
    }
  }, [handleMatchEvent, live]);

  const onReplayPhase = useCallback((phase: MatchPhaseState) => {
    setReplaySnapshot((prev) => ({
      updatedAt: Date.now(),
      score: { home: phase.score.home ?? 0, away: phase.score.away ?? 0 },
      stats: prev?.stats ?? { corners: 0, cards: 0 },
    }));
  }, []);

  const matchMarkets = useMemo(
    () => selectedMatchId
      ? orderedMarkets.filter((market) => String(market.predicate.matchId) === selectedMatchId)
      : [],
    [orderedMarkets, selectedMatchId]
  );

  const ownedPositions = useMemo(() => {
    if (!publicKey) return [];
    const marketIds = new Set(matchMarkets.map((market) => market.id));
    return Object.values(positions).filter(
      (position) => position.owner === publicKey.toBase58() && marketIds.has(position.marketId)
    );
  }, [matchMarkets, positions, publicKey]);

  const phase = matchMarkets.find((market) => market.status === "open")?.status ?? matchMarkets[0]?.status ?? "open";

  const matchActivity = useMemo(() => {
    if (!selectedMatchId) return [];
    const seen = new Set<string>();
    return feed
      .filter((event) => event.matchId === selectedMatchId)
      .filter((event) => {
        const key = event.signature ?? event.id;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => b.occurredAt - a.occurredAt);
  }, [feed, selectedMatchId]);

  const fresh = snapshotIsFresh(snapshot);

  // The match the scoreboard is actually showing: a TxLINE fixture or an
  // operator-attested (tsdb) synthetic one.
  const effectiveFixture = fixture ?? attestFixture;

  // Empty-room honesty with direction: a scheduled fixture points at
  // kickoff instead of a generic void.
  const emptyKickoff = effectiveFixture && isFixtureScheduled(effectiveFixture)
    ? safeStartTime(effectiveFixture)
    : null;
  const emptyCountdown = useCountdown(emptyKickoff);

  // Operator-attested matches have no TxLINE SSE stream, and price-feed /
  // custom markets never carry match events — only render the live bar for
  // a matchId the TxLINE fixture plane actually knows about (or a replay).
  const barMatchId = (isReplay && replayStatus?.matchId)
    ? replayStatus.matchId
    : selectedMatchId && fixtures.some((f) => f.matchId === selectedMatchId)
    ? selectedMatchId
    : undefined;
  const scoreboardMode = live
    ? fresh ? "live" : "delayed"
    : isReplay
    ? "replay"
    : effectiveFixture
    ? "scheduled"
    : "idle";

  // Betting-open moment: gate allow + an open market = the highest-value
  // seconds in the room. A pulsing chip carries straight to the slip.
  const roomGate = useBettingGate(selectedMatchId ?? "");
  const firstOpenMarket = matchMarkets.find((m) => m.status === "open");
  const gateOpen = roomGate.canBet && Boolean(firstOpenMarket);

  // Advisory Jev reads: snapshot + pool context in, animated bars out.
  // Display only — never gates betting, creation, or settlement.
  const jevInput = useMemo(() => {
    if (!selectedMatchId) return null;
    const open = matchMarkets.filter((m) => m.status === "open");
    const yes = open.reduce((t, m) => t + m.yesPool, 0);
    const no = open.reduce((t, m) => t + m.noPool, 0);
    return {
      matchId: selectedMatchId,
      home: effectiveFixture?.Participant1 ?? null,
      away: effectiveFixture?.Participant2 ?? null,
      scoreHome: snapshot?.score.home ?? 0,
      scoreAway: snapshot?.score.away ?? 0,
      corners: snapshot?.stats.corners ?? 0,
      cards: snapshot?.stats.cards ?? 0,
      openMarkets: open.length,
      yesShare: yes + no > 0 ? yes / (yes + no) : null,
    };
  }, [selectedMatchId, effectiveFixture, snapshot, matchMarkets]);
  const { data: jevMind, pending: jevPending } = useJevMind(jevInput, signalVersion);

  return (
    <main className="app-shell st-has-backdrop">
      <StadiumBackdrop scene="derby" height="header" />
      <div className="match-room">
        <MatchPulse live={live || isReplay} signalVersion={signalVersion} lastSignalType={lastSignalType} className="match-pulse match-pulse--match" />
        {/* Same honesty rule as the home hero: the full-bleed overlay is for
            real live signals. During replays the score flash + badged event
            ticker keep the room lively without impersonating a live feed. */}
        <MomentAlert
          signalType={isReplay ? null : lastSignalType}
          signalVersion={signalVersion}
          snapshot={snapshot}
          scoringTeam={scoringTeam}
          onDismiss={() => setLastSignalType(null)}
        />
        <header className="match-room-header">
          <div>
            <p className="eyebrow">Match room</p>
            {/* Never dump a raw market/feed id here — price and custom markets
                live behind the picker's summary link instead. */}
            <h1>{effectiveFixture ? `${effectiveFixture.Participant1} v ${effectiveFixture.Participant2}` : vaultFocus ? vaultFocus.title : "Waiting for the next match"}</h1>
          </div>
          <Link href="/markets" className="explorer-back st-header-link">Fixtures <span>→</span></Link>
        </header>

        <MatchFixturePicker fixtures={fixtures} matchIds={matchIds} selectedMatchId={selectedMatchId} attestByMatchId={attestList.byMatchId} />
        <ReminderWatcher fixtures={fixtures} />

        {/* display:contents when the vault stage renders — the hero card is
            already the frame; a .control-scoreboard box would double it. */}
        <section
          className={vaultFocus && !live && !isReplay ? "st-vault-stage" : "control-scoreboard"}
          aria-label={vaultFocus && !live && !isReplay ? "Featured vault scoreboard" : "Live match scoreboard"}
        >
          {vaultFocus && !live && !isReplay ? (
            /* No fixture in play and nothing explicitly requested — the
               pm-AMM vault IS the matchday stage. Never a dead room. */
            <VaultStage fixture={vaultFocus} />
          ) : isPropMatchId(selectedMatchId) ? (
            /* Operator prop rooms have no fixture and no feed — say so
               plainly instead of falling through to "TxLINE" + an empty
               scoreboard. The desk's attestor IS the evidence source. */
            <>
              <div className="control-scoreboard-top">
                <span className="match-next"><i /> Operator prop</span>
                <span>Desk-settled · attestor-signed</span>
              </div>
              <p className="control-scoreboard-idle">
                No live feed for props — the operator&apos;s attestor signs the
                observation and the signature is verified on-chain before payout.
              </p>
            </>
          ) : (
          <>
          <div className="control-scoreboard-top">
            <span className={
              scoreboardMode === "live" ? "match-live"
              : scoreboardMode === "replay" ? "match-replay"
              : scoreboardMode === "scheduled" ? "match-next"
              : "match-next"
            }>
              <i /> {
                scoreboardMode === "live" ? (fresh ? "Live feed" : "Feed delayed")
                : scoreboardMode === "replay" ? (launchingReplay ? "Starting replay…" : "Replay · live pipeline")
                : scoreboardMode === "scheduled" ? "Awaiting kickoff"
                : "No live match right now"
              }
            </span>
            <span>{isAttestMatchId(selectedMatchId) ? "TheSportsDB · operator-attested · not TxODDS-verified" : (fixture?.Country ?? (isReplay ? "Replay" : "TxLINE"))}</span>
          </div>
          {effectiveFixture || snapshot ? (
            <>
              <div className="control-scoreline"><strong>{effectiveFixture?.Participant1 ?? "Home"}</strong><b key={snapshot ? `${snapshot.score.home}-${snapshot.score.away}` : "vs"} className={snapshot ? "score-flash" : ""}>{snapshot ? `${snapshot.score.home}—${snapshot.score.away}` : "vs"}</b><strong>{effectiveFixture?.Participant2 ?? "Away"}</strong></div>
              {/* Scheduled context counts down — the room always has time. */}
              {!live && !isReplay && effectiveFixture && emptyCountdown && (
                <div className="control-stats">
                  <span>Kicks off in {emptyCountdown} · betting opens 2h before</span>
                </div>
              )}
              {(snapshot || live) && (
                <div className="control-stats">
                  {snapshot ? <span>Corners {snapshot.stats.corners} · Cards {snapshot.stats.cards}</span> : <span>Awaiting first feed update</span>}
                  {snapshot?.updatedAt && <span>Updated {new Date(snapshot.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>}
                  {live && !fresh && <span>Do not rely on delayed data</span>}
                </div>
              )}
            </>
          ) : (
            <p className="control-scoreboard-idle">No fixture data right now — <Link href="/markets">browse markets →</Link></p>
          )}
          {barMatchId && (
            <LiveMatchBar
              matchId={barMatchId}
              onNewEvent={onMatchEvent}
              onPhase={onReplayPhase}
              snapshotFresh={snapshotIsFresh(snapshot)}
            />
          )}
          {deadTime && <ReplayLauncher />}
          </>
          )}
        </section>

        {/* Idle room becomes the matchday hub: slate links pre-focus a
            fixture (?match=) even before its markets exist. */}
        {!live && !isReplay && <MatchSlate fixtures={fixtures} />}

        <MatchSignal markets={matchMarkets} />

        {/* Live Jev reads sit beside the proof path — narrating momentum,
            never gating anything. Hidden until a match is in focus. */}
        {selectedMatchId && (
          <JevMind mind={jevMind} pending={jevPending} status={phase as Market["status"]} oracle={matchMarkets[0]?.oracle} lastSignal={lastSignalType} />
        )}

        {/* Positions only make sense once a wallet is connected — hide the
            whole block (not just the list) until then. */}
        {publicKey && (
          <section className="match-ownership" aria-label="Your match position">
            <div><p className="eyebrow">Your positions</p><h2>{ownedPositions.length ? `${ownedPositions.length} open ${ownedPositions.length === 1 ? "bet" : "bets"}` : "No bets yet."}</h2></div>
            {ownedPositions.length ? <div className="ownership-list">{ownedPositions.map((position) => <Link href={`/markets/${position.marketId}`} key={position.marketId}><strong>{position.side.toUpperCase()} · {SOL(position.amountLamports)}</strong><span>{position.openedViaSessionKey ? "One-tap" : "Wallet signed"} →</span></Link>)}</div> : <Link className="ownership-action" href={matchMarkets[0] ? `/markets/${matchMarkets[0].id}` : "/markets"}>Place a bet <span>→</span></Link>}
          </section>
        )}

        <section className="match-live-reads" aria-labelledby="match-live-reads-title">
          <div className="section-heading"><div><p className="eyebrow">Live markets</p><h2 id="match-live-reads-title">Markets for this match.</h2></div><span>{matchMarkets.length} active</span>{gateOpen && firstOpenMarket && (<Link className="gate-open-chip" href={`/markets/${firstOpenMarket.id}`}>Betting open · one-tap ready →</Link>)}</div>
          {matchMarkets.length ? <div className="match-market-list">{matchMarkets.map((market) => {
            const odds = impliedProbability(market);
            
            // Determine betting gate state for this market
            let bettingBlocked = false;
            let blockedReason = "";
            // Operator-attested/price markets resolve outside a TxLINE fixture
            // gate — bettable whenever open (same rule as useMarketBettingState).
            if (market.status === "open" && !isFixtureGatedMarket(market)) {
              // no fixture gate
            } else if (market.status === "open" && fixture) {
              // Match ended
              if (fixture.GameState > 4) {
                bettingBlocked = true;
                blockedReason = "Match ended";
              }
              // Pre-match: kickoff > 2h away
              else if (isFixtureScheduled(fixture)) {
                const startTime = fixtureStartTimeMs(fixture);
                const hoursUntilKickoff = (startTime - Date.now()) / (1000 * 60 * 60);
                if (hoursUntilKickoff > 2) {
                  bettingBlocked = true;
                  blockedReason = "Opens in 2h";
                }
              }
            } else if (market.status === "open" && !fixture) {
              // No fixture data available
              bettingBlocked = true;
              blockedReason = "Awaiting data";
            }
            
            return <Link className={`match-market-row match-market-${market.status}`} href={`/markets/${market.id}`} key={market.id}><div><span>{market.status.replace("_", " ")}{bettingBlocked && <span className="market-tape-row__blocked" title={blockedReason}>⚠</span>}</span><strong>{formatMarketQuestion(market.predicate)}</strong><small>Closes {new Date(market.closesAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small></div><MarketWindow closesAt={market.closesAt} status={market.status} compact /><div className="match-market-odds"><OddsSparkline marketId={market.id} currentYes={odds.yes} />{market.yesPool + market.noPool > 0 ? (<><b>YES {Math.round(odds.yes * 100)}%</b><b>NO {Math.round(odds.no * 100)}%</b></>) : (<b>unseeded</b>)}</div><i>→</i></Link>;
          })}</div> : <div className="match-room-empty">{emptyCountdown ? `Betting opens 2h before kickoff · starts in ${emptyCountdown}.` : "Markets will appear here when the match context supports them."}</div>}
        </section>

        {/* System chrome (Matchkeeper + proof path) only when there's a real
            match to explain — an empty room shouldn't narrate its plumbing. */}
        {(effectiveFixture || matchMarkets.length > 0) && (
          <div className="match-proof-grid">
            <MatchkeeperStatus updatedAt={snapshot?.updatedAt} marketPhase={phase} events={matchActivity} oracle={matchMarkets[0]?.oracle} />
            <ProofPath status={phase} oracle={matchMarkets[0]?.oracle} />
          </div>
        )}
      </div>
    </main>
  );
}

export default function MatchPage() {
  return (
    <Suspense fallback={<main className="app-shell" />}>
      <MatchRoomContent />
    </Suspense>
  );
}
