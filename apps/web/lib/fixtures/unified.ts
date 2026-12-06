import { formatPriceMatchId, type Market } from "@stoppage/sdk";
import { formatMarketQuestion, isPropMatchId, shortMarketRef } from "@/lib/format";
import { fixtureStartTimeMs } from "@/lib/match/fixtures";
import type { AttestEventInfo } from "@/lib/match/attest";
import type { FixtureWithMatchId } from "@/lib/match/types";
import type { PmammVaultRow } from "@/lib/pmamm/usePmammVaults";

/**
 * Unified fixture model — one canonical object across Home desk, Fixtures
 * board, Match room, and Receipts. pm-AMM vaults and parimutuel pools are
 * venues attached to a fixture, not separate products.
 */

export type FixtureLifecycle =
  | "live"        // in play right now (or pm-AMM market live post-launch)
  | "committing"  // commits open right now
  | "upcoming"    // scheduled kickoff ahead
  | "settling"    // full time / commit closed, awaiting proof anchor
  | "settled";    // proof verified on-chain — receipt IS the card

export type FixtureVenue = "pmamm" | "parimutuel";

export interface UnifiedFixture {
  id: string;
  title: string;
  competition?: string;
  question: string;
  venue: FixtureVenue;
  state: FixtureLifecycle;
  kickoffMs: number | null;
  commitEndMs: number | null;
  yesAmount: number;
  noAmount: number;
  unit: "mUSDC" | "SOL";
  seeded: boolean;
  /** False when the fixture could only be labelled by a raw id/code. */
  hasHumanName: boolean;
  /** Excluded from default views: unresolved id AND empty pot. */
  archived: boolean;
  validatorLabel: string;
  verifierPinned: boolean;
  winningSide: "yes" | "no" | null;
  href: string;
  matchRoomHref?: string;
  explorerUrl?: string;
  proofStatement?: string;
  rawVault?: PmammVaultRow;
  rawMarket?: Market;
}

const STATE_RANK: Record<FixtureLifecycle, number> = {
  live: 0,
  committing: 1,
  upcoming: 2,
  settling: 3,
  settled: 4,
};

const EXPLORER = "https://explorer.solana.com";
const CLUSTER = "?cluster=devnet";

// Pinned validator programs — the binding's validatorProgram is the only
// trustworthy signal for which oracle a vault resolves against.
const TXLINE_VALIDATOR = "6pW64gN1s2uqjHkn1unFeEjAwJkPGHoppGvS715wyP2J";
const ATTESTATION_VALIDATOR = "CJ5VvvWqFeP6MfNyyDPvZ3kNNj4h1bbQrv1iQsPF4TDp";

/** "Tottenham vs Arsenal: goals over 2" → title/question pair. */
function parseVaultName(name: string): { title: string; question: string; hasHumanName: boolean } {
  const [left, ...rest] = name.split(":");
  const tail = rest.join(":").trim();
  const title = left.trim().replace(/\s+vs\.?\s+/i, " v ");
  const hasHumanName = /\s+v\s+/i.test(title);
  let question = tail || "Outcome";
  if (/^goals over/i.test(question)) question = `Total ${question}`;
  else question = question.charAt(0).toUpperCase() + question.slice(1);
  return { title: hasHumanName ? title : name.trim(), question, hasHumanName };
}

function vaultLifecycle(vault: PmammVaultRow, nowSec: number): FixtureLifecycle {
  if (vault.winningSide !== 0) return "settled";
  if (vault.launched) return nowSec < vault.marketEndTs ? "live" : "settling";
  return nowSec < vault.commitEndTs ? "committing" : "settling";
}

function marketLifecycle(market: Market, nowMs: number): FixtureLifecycle {
  if (market.status === "settled" || market.status === "void") return "settled";
  if (market.status === "awaiting_settlement") return "settling";
  const closesMs = Date.parse(market.closesAt);
  if (Number.isFinite(closesMs)) {
    if (closesMs <= nowMs) return "settling";
    // A market closing within the fixture's in-play window still reads as
    // committing — the lifecycle stepper puts "live" on the match, not the
    // bet window; callers sort by kickoff for live ordering.
    return "committing";
  }
  return "upcoming";
}

export function buildUnifiedFixtures({
  vaults,
  markets,
  fixtures,
  attestByMatchId,
  nowMs,
}: {
  vaults: PmammVaultRow[];
  markets: Market[];
  fixtures: FixtureWithMatchId[];
  attestByMatchId: Map<string, AttestEventInfo>;
  nowMs: number;
}): UnifiedFixture[] {
  const nowSec = Math.floor(nowMs / 1000);
  const out: UnifiedFixture[] = [];

  for (const vault of vaults) {
    const parsed = parseVaultName(vault.name || `Vault ${vault.vaultId}`);
    const state = vaultLifecycle(vault, nowSec);
    const isTxline = vault.binding?.validatorProgram === TXLINE_VALIDATOR;
    const isAttest = vault.binding?.validatorProgram === ATTESTATION_VALIDATOR;
    out.push({
      id: `pmamm-${vault.vaultId}`,
      title: parsed.title,
      competition: isTxline ? "Premier League" : "Operator Prop",
      question: parsed.question,
      venue: "pmamm",
      state,
      kickoffMs: vault.marketEndTs > 0 ? vault.marketEndTs * 1000 : null,
      commitEndMs: vault.commitEndTs > 0 ? vault.commitEndTs * 1000 : null,
      yesAmount: vault.yesTotal,
      noAmount: vault.noTotal,
      unit: "mUSDC",
      seeded: true,
      hasHumanName: parsed.hasHumanName,
      archived: false,
      validatorLabel: isTxline
        ? "TxLINE Merkle-anchored stats"
        : isAttest
        ? "Operator attestation (ed25519)"
        : "Bound verifier",
      verifierPinned: !!vault.binding,
      winningSide: vault.winningSide === 1 ? "yes" : vault.winningSide === 2 ? "no" : null,
      href: "/pmamm",
      explorerUrl: `${EXPLORER}/address/${vault.vaultPda}${CLUSTER}`,
      proofStatement: vault.binding?.statement || undefined,
      rawVault: vault,
    });
  }

  for (const market of markets) {
    const matchId = String(market.predicate.matchId);
    const fixture = fixtures.find((f) => String(f.matchId) === matchId);
    const attest = attestByMatchId.get(matchId);
    const isProp = isPropMatchId(matchId);
    const isPrice = market.predicate.kind === "price_above";

    let title: string;
    let competition: string | undefined;
    let kickoffMs: number | null = null;
    let validatorLabel = "TxLINE Merkle-anchored stats";
    let hasHumanName = true;

    if (fixture) {
      title = `${fixture.Participant1} v ${fixture.Participant2}`;
      competition = fixture.Country || undefined;
      kickoffMs = fixtureStartTimeMs(fixture);
    } else if (attest) {
      title = `${attest.homeTeam} v ${attest.awayTeam}`;
      competition = attest.league;
      kickoffMs = attest.kickoffTs ? attest.kickoffTs * 1000 : null;
      validatorLabel = "Operator attestation (ed25519)";
    } else if (isProp) {
      title = formatMarketQuestion(market.predicate);
      competition = "Operator Prop";
      validatorLabel = "Operator attestation (ed25519)";
    } else if (isPrice) {
      title = formatPriceMatchId(matchId);
      competition = "Price window";
      validatorLabel = "Pyth Hermes price proof";
    } else {
      title = `Match ${shortMarketRef(matchId)}`;
      hasHumanName = false;
    }

    const seeded = market.yesPool + market.noPool > 0;
    const state = marketLifecycle(market, nowMs);
    out.push({
      id: market.id,
      title,
      competition,
      question: formatMarketQuestion(market.predicate),
      venue: "parimutuel",
      state,
      kickoffMs,
      commitEndMs: Number.isFinite(Date.parse(market.closesAt))
        ? Date.parse(market.closesAt)
        : null,
      yesAmount: market.yesPool / 1e9,
      noAmount: market.noPool / 1e9,
      unit: "SOL",
      seeded,
      hasHumanName,
      // No unseeded market ever lands in a default view; settled raw-code
      // markets stay (they're real receipts), everything else unresolved
      // and empty is archive-only.
      archived: !seeded || (!hasHumanName && state !== "settled"),
      validatorLabel,
      verifierPinned: false,
      winningSide:
        market.outcome === "yes" ? "yes" : market.outcome === "no" ? "no" : null,
      href: `/markets/${market.id}`,
      matchRoomHref: `/match?match=${encodeURIComponent(matchId)}`,
      explorerUrl: `${EXPLORER}/address/${market.id}${CLUSTER}`,
      rawMarket: market,
    });
  }

  // Strict order: live → committing → upcoming → settling → settled.
  // TxLINE-bound pm-AMM vaults lead inside live/committing; then nearest
  // timestamp wins.
  const tsOf = (f: UnifiedFixture) =>
    (f.state === "committing" ? f.commitEndMs : f.kickoffMs ?? f.commitEndMs) ??
    Number.MAX_SAFE_INTEGER;

  out.sort((a, b) => {
    const rank = STATE_RANK[a.state] - STATE_RANK[b.state];
    if (rank !== 0) return rank;
    if (a.state === "live" || a.state === "committing") {
      const aPin = a.venue === "pmamm" && a.verifierPinned ? 0 : 1;
      const bPin = b.venue === "pmamm" && b.verifierPinned ? 0 : 1;
      if (aPin !== bPin) return aPin - bPin;
    }
    if (a.state === "settled") {
      // Real proof-gated artifacts lead: pm-AMM vaults first, then bigger
      // seeded pools, then most recent.
      const aVenue = a.venue === "pmamm" ? 0 : 1;
      const bVenue = b.venue === "pmamm" ? 0 : 1;
      if (aVenue !== bVenue) return aVenue - bVenue;
      const aPool = a.yesAmount + a.noAmount;
      const bPool = b.yesAmount + b.noAmount;
      if (aPool !== bPool) return bPool - aPool;
      return tsOf(b) - tsOf(a);
    }
    return tsOf(a) - tsOf(b);
  });

  return out;
}
