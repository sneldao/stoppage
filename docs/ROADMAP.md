# Roadmap

Target: **Perps and Prediction Markets hackathon (Solana Foundation,
hackathons.solana.com)** — the pm-AMM resolution layer as the Dec 1–8
build delta. **Submissions close Tuesday Dec 8, 2026 at 4pm ET (21:00
UTC); judging through Dec 15.** Judges score only work built Dec 1–8;
all prior dev is disclosed open-source foundation. Fit, window rules,
and plan: docs/hackathons.md §5. Pitch: docs/PITCH-PERPS-PM.md.

This file is the single status ledger. If something is deployed, broken,
or descoped, it's recorded here and nowhere else.

## Strategic direction

**The product is the settlement primitive, not the betting app.**

The reference UI proves the loop end-to-end (delegate → bet → settle →
prove). The settlement program + SDK are the product surface for
operators. The creative monopoly is narrow: the first settlement
primitive where fund release is cryptographically gated on an on-chain
proof verification for sports markets. Own that market of one, then
expand.

**Expansion path:** more TxLINE stat types (card_shown — proof mapping
proven 2026-08-24, template deferred one soak cycle; next_goal_within —
blocked on proof shape, see "Predicate expansion status") → more oracle
types (the CPI pattern is oracle-agnostic in principle) → more chains.
Each step is a schlep (borsh encoding, proof alignment, CPI path).
The schlep is the moat — if it were easy, Polymarket would already
have proof-gated settlement.

**Identity decided (2026-08-24): Stoppage is settlement infrastructure.**
The product is the proof-gated settlement primitive — program + SDK that
operators bring their markets and their oracles to. The betting app is
the reference implementation and the proof-of-use-case: it exists to
demonstrate the loop end-to-end (delegate → bet → settle → prove) on
real fixtures, and it stays on **devnet** — real-money betting is a
legal question the infrastructure path doesn't need answered. Ordering
follows the identity: make the settlement program + SDK consumable by a
third party (integration guide = docs/OPERATORS.md, kept current), keep
the app settling real matches as the living demo, and let one operator
pilot pull the B2B thread. The Aug 3 interim decision (betting-app path
first, infrastructure on hold) is superseded — it was a hedge while the
keystone was unproven; the keystone is now proven (staked settle paid,
corners proven, two-stat totals hardened), so the infrastructure side
carries the roadmap.

**Distribution is woven into the product:**
- The proof is the primary marketing artifact. Every settled market
  should produce a shareable proof card (Merkle root, CPI verification,
  settlement tx, fund release — all atomic). This is the thing no
  competitor can produce. Future: "share this proof" feature.
- The `/operators` page is the B2B distribution channel — developer-facing
  pitch with SDK integration snippets and a clear "your markets settle
  like this" demo.
- Blinks make every market a shareable Solana Action. Someone posts a
  market on X, someone else bets without leaving Twitter.
- The "Verify this price" button is a demonstration that doubles as
  marketing — when the price reproduces, the differentiator is felt
  viscerally, not explained abstractly.
- The global ticker is a retention loop — SOL price, live scores,
  on-this-day sports history, and a WEB-badged press rail (ungrounded
  headlines, never a verified result) keep the page open, increasing
  the probability of conversion.

**Things that don't scale (and should):**
- Matchkeeper as a single PM2 process on one VPS. Proves the loop;
  decentralizing the keeper comes after the CPI path is battle-tested.
- Hand-seeded devnet markets. One real user loop on a real match is
  worth more than 50 seeded markets. Target: one real match in the
  KeeperHub hackathon window (through Aug 13) with real bets and real
  proof-gated settlement. (Amended 2026-08-10: free-tier TxLINE has no
  live coverage until Sept 23, so this window is served by the
  attestation oracle instead — Orlando City vs FC Cincinnati, Aug 15.
  Operator-attested, not TxODDS-verified; say so wherever it's shown.
  Amended 2026-08-13: free/devnet TxLINE now includes MLS — see Current
  state below. Aug 15 is dual-oracle: TxLINE + attestation on the same
  fixture.)
- Hardcoded launch templates (corners_over, total_goals_over). Don't
  build a general predicate system until two specific predicates have
  settled real markets.

**AnsemHack entry decided (2026-09-19): Stoppage enters the Clawrena —
ClawPump × pump.fun track.** Fit notes and caveats:
docs/hackathons.md §3. The ClawPump token is scoped as the hackathon
entry ticket and a distribution artifact, **not protocol equity** — no
promised in-protocol utility (no fee share, governance, staking). That
boundary is what keeps the settlement-infrastructure identity and the
devnet legal posture unchanged; the infra path continues in parallel.
Rationale: infra traction has been distribution-limited, and the
Clawrena's streams and judge panel (Solana Foundation, Helius,
pump.fun, Colosseum) are the best available operator-funnel surface.
All marketing states devnet status honestly — receipts over volume
claims. Eligibility: registered 2026-09-20 as `stoppage` / `@sportwarren`
/ `$STOPPAGE` (ClawPump × pump.fun + Inference Markets); X post +
follow + tokenize due **by 1 Oct 2026** per the confirmation screen
(earlier is better — judging runs Sept 21–30).

**Jev live reads shipped in web (2026-09-20).** The match room renders
advisory momentum reads (goal/corners/chaos/anomaly — one request, four
parallel questions) beside the proof path: fast guesses on the left,
slow proof on the right. Precedence is Vercel AI Gateway (free promo
till 2026-09-25) → direct TypeSafe key → labeled heuristic, always
badged in the UI. Co-branded proof cards (Stoppage · TxLINE · Jev via
Vercel) are the partnership surface. Advisory only: no agent, SDK, or
program changes, nothing in the settle path. Agent-side Jev (pre-flight
template selection) stays in the Icebox.

**Next after AnsemHack decided (2026-09-25): Colosseum Crypto World's
Fair, submissions due Oct 12, 2026.** Fit notes, judging factors, open
questions and the plan: docs/hackathons.md §4. It is a startup
competition judged by Colosseum's fund, so it rewards the
infrastructure identity directly — and scores traction, which is the
gap: the Oct 12 target is the existing milestone (one real operator
settling one real market), with in-window product work aimed at
operator self-serve. Work is judged only if done Sep 14 – Oct 12;
prior hackathon work must be disclosed. Stocklana (tokenized stocks,
closed Sept 25) was assessed and skipped as off-identity.

## Interactive desk shipped + TxLINE judging-week vaults live (2026-12-05/06)

The reprioritization's items 1–2 landed same-night:

**Interactive trade loop on /pmamm, verified end-to-end in-browser.**
One-click burner wallet (or Phantom/Solflare on devnet) → in-app
faucet → commit YES/NO → position display → claim. The faucet is a
proxy (`/api/pmamm/faucet`): the official pm-AMM faucet usually
returns `solSkipped: "reserve"` — mUSDC but no SOL, stranding visitors
at the fee line — so the proxy tops up 0.02 SOL server-side from a
drip wallet (`PMAMM_DRIP_SECRET`) when the burner is dry. Burner keys
stay in browser localStorage; nothing custodial server-side. Verified
with a real browser session: faucet → 1000 mUSDC + 0.02 SOL → commit
10 YES on Manchester City vs Chelsea (pot moved 20 → 30 mUSDC
on-chain) → position renders. Parsing correctness matters: the first
version of the vault API hand-rolled the account layout and rendered
garbage state — fixed to decode through the SDK's canonical decoder;
the wrong front-end data was likely half the visitor confusion.

**Two TxLINE-bound vaults on real upcoming fixtures** — real
prediction markets (outcome unknown at commit time), no operator key
anywhere in the loop. New desk mode `create-fixture` builds them from
the snapshot: commit window runs now → kickoff, binding pins the
TxLINE validator + the daily-scores roots PDA for the fixture's epoch
day + the exact claim; `settle-txline` resolves the final seq from the
scoreline at settle time. Coverage verified live on devnet same-day:
today's Chelsea vs Liverpool produced 1,031 score entries with a
finished state (snapshot GameState metadata lags — trust the scores
endpoint). Proof availability follows the known ~6h post-FT anchor
lag.

| Vault | Fixture | Commit window closes | Resolution ETA |
|---|---|---|---|
| 257785854495155 | Tottenham vs Arsenal: goals over 2 (Sun 6 Dec 16:30 UTC) | Sun 6 Dec ~16:24 UTC | Mon 7 Dec early UTC |
| 101799339721026 | Manchester City vs Chelsea: goals over 2 (Sat 12 Dec 17:30 UTC) | Sat 12 Dec ~17:24 UTC | Sun 13 Dec early UTC |

Both seeded 12 YES / 8 NO by the desk. The derby vault is the video
artifact — resolve it Monday morning and the video shows a real
TxLINE-proof resolution, not a retread of the operator vault. The
City–Chelsea vault is the judging-week theater: commits open for any
judge any time Dec 6–12, resolution lands mid-judging.

**Ops schedule (time-critical, exact commands):**
- Sun 6 Dec after 16:25 UTC: `npx tsx examples/pm-amm-desk/vault.ts launch 257785854495155`
- Mon 7 Dec morning UTC: `npx tsx examples/pm-amm-desk/vault.ts settle-txline 257785854495155` then `finalize 257785854495155`
- Sat 12 Dec after 17:25 UTC: `launch 101799339721026`; Sun 13 Dec: `settle-txline 101799339721026` + finalize
- If a settle 404s, the proof hasn't anchored yet — retry hourly; the ~6h post-FT window is approximate.

## Frontrunner reprioritization — interaction before video (2026-12-05)

Mid-window reset after two independent signals: (a) visitor feedback
that the frontend makes the hackathon's primitives hard to interact
with, (b) a competition scan (docs/hackathons.md §5 — 220+ submissions,
consumer apps with burner wallets, in-app faucets, sub-90-second
trades, judging-week-open markets). The /pmamm surface was a read-only
evidence museum; the mechanism was landable but untouchable. Winner
evidence (Stocklana same-platform results + the Colosseum corpus) is
unambiguous: usable consumer-facing products win, read-only
infrastructure does not — even when the infrastructure is real.

**Decision: invert the remaining plan. Interaction first, video last.**

1. Interactive trade loop on /pmamm: burner-or-wallet start, in-app
   faucet, commit YES/NO, positions, claim — every primitive in
   browser, no CLI. Build tonight (Dec 5–6).
2. Judging-week vaults timed Dec 8–15: one TxLINE-verified real
   fixture resolving during judging, one attested crypto-native
   question, one long-horizon commit-phase vault. (Dec 6–7)
3. Demo video recorded only after 1–2 land (Dec 7), submission edited
   until close (Dec 8 4pm ET).
4. Distribution during judging week: Spark Telegram, hackathon
   Discord, X — traction is the bounty's biggest weight.
5. Open: mainnet resolution-layer deployment (~2 SOL rent) — see
   hackathons.md §5 for the trade-off.

## Perps & PM hackathon entry decided + pm-AMM delta (2026-12-01)
**Next entry: Solana Foundation's Perps and Prediction Markets
hackathon, submissions due Dec 8, 2026 4pm ET.** Landscape research
(2026-12-01, Colosseum Copilot precedents + live-market web survey)
recorded in docs/hackathons.md §5. Brief names our wedge twice
("resolution and oracles"; "settlement"); judges (World, Phoenix,
Solflare) score one question — "a real product people will actually
use" — and **only work built Dec 1–8**, so the repo's prior state
(TxODDS/Superteam Jul, KeeperHub Aug, AnsemHack Sept, World's Fair
draft Oct; last commit Oct 23) is disclosed foundation, not the
submission.

**Build delta decided: the pm-AMM resolution layer.** Stoppage becomes
the proof-gated resolver for pm-AMM outcome-token markets. pm-AMM
(github.com/EwanSpark/pm-amm, MIT, live on devnet + mainnet, program
`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`, SDK `@pm-amm/sdk`
0.2.0) lists its top knowingly-accepted risk as "centralized
admin-only resolution (no oracle/timelock/dispute)" —
`resolve_market`/`resolve_group` are signer-gated on
`market.authority`. Mechanism, validated against their source this
session (no pm-AMM code changes):

- Our settlement program CPIs `initialize_market` with a **resolver
  PDA** as the authority signer (`invoke_signed`) — resolution
  authority is a Stoppage PDA from birth.
- Deposit/swap/LP-residual/`claim_winnings` are already
  permissionless; liquidity and trading stay open.
- New `resolve_pmamm_market`: CPI bound validator → verified proof →
  CPI `resolve_market(winning_side)` signed by the resolver PDA, all
  atomic. Failed proof reverts; no other resolution path exists.

pm-AMM source cloned to `/tmp/pm-amm` (4.4MB) for reference; its IDL
is the integration surface. **Refined the same day after reading
their Bet Vault v2 source:** vaults take a configurable
`resolver: pubkey`, and `launch_bet_vault` sets
`market.authority` = the vault PDA — "resolve_market needs the PDA
to sign, which no key can." The chosen seam is therefore
`resolve_bet_vault` (gated on `vault.resolver`): operators create
vaults with our resolver PDA via the pm-AMM SDK alone; our program
grows one instruction, `resolve_pmamm_vault` (proof-verify CPI →
signed `resolve_bet_vault` CPI, atomic). The binary-market
initialize-market path is the recorded fallback. Risks and
mitigations (CU budget 400k mutative-ix rule, World/Chainlink judge
tension, bounty traction weighting) in hackathons.md §5. Pitch
skeleton: PITCH-PERPS-PM.md.

**Built day one (commits 5cedf4e..e3392d5):** `resolve_pmamm_vault`
in the settlement program (proof-verify CPI → in-program-built
`resolve_bet_vault` CPI signed by the `pmamm_resolver` PDA — SBF
build green); SDK builders `buildResolvePmammVaultIx` +
`buildResolvePmammVaultIxFromOracle` (same adapter contract, any
oracle plugs in); `examples/pm-amm-desk/vault.ts` — the full runnable
desk (create/commit/launch/status/settle/finalize/claim against
pm-AMM devnet, mock USDC). `@pm-amm/sdk@0.2.0` added as an SDK dep;
node_modules install on this machine is scoped and light (75MB).
tsc clean on all new code. **Not yet done (next session):** deploy
the upgraded settlement program to devnet (additive, existing
instructions untouched), get mock USDC (their faucet app URL or
t.me/sparkdotfun/4496), run the vault-desk e2e on devnet and record
tx sigs here, then UI surface + demo video per the §5 plan.

**Devnet e2e LANDED (2026-12-01, evening):** the upgraded settlement
program is deployed (`resolve_pmamm_vault` + `init_pmamm_resolver`,
IDL synced; program data extended 254928→265168 after the CLI
under-requested — Solana requires ≥10240-byte extension chunks).
The full pm-AMM vault loop ran proof-gated on devnet, vault
`197132333095470` (`Cticx6hq…`), market
`FkXJrbcmHwYWD6bhsskcYTn1Wxa13JuySs1n9Cye5PjA`:

- Create (resolver = `pmamm_resolver` PDA `35Pay49vk…`):
  `5mqYeUV3BZAQ4Yzb2n8WCAEzH4VUhfU7L1oBdqG79qZg85xcWT8KYnPuNHvbsXFPoLt1vMLWHduEwGuKknbdB9PR`
- Commits: 12 mUSDC YES + 8 mUSDC NO (sig in desk console output).
- Launch (pm-AMM's own flow, vault PDA becomes market authority):
  `5FyhWsEZTnreF35ccXhLLwwJenR9dHEd8mVSJTk5LurymxRnZbw8L9WKV3aHNH7pfz2XCHxn72uS3rNVh6nN2CfE`
- **Negative test:** raw key calling `resolve_bet_vault` directly →
  pm-AMM `0x1778` Unauthorized. No key can resolve this market.
- **Proof-gated resolve (the primitive, atomic):** validator log
  `validate_attestation stat_key=3 value=90 op=0 threshold=75 -> true`,
  then the PDA signed `resolve_bet_vault`:
  `5vwmpQyNUBFBJyUHGk3CMPWBoUWi8yXbL2Mt8uF8ozsvE9nURigKwVzwDtRYqdQ8CZX676RUjxxsYFGqWJQ2PeF1`
- Finalize (`settle_bet_vault`, permissionless):
  `3KkWvqYP3rW7pzUeGZWKp2TEsuBWZCdC6SrmiL2qfmp9A5JPRNiJp7iFqV1rCyp8FxFwKqQMn4e16omYzBRHAod1`
- Claim: `3cXAoCxiJ5DQpovso8aBMNuePyMksjQXBvLXEfR7pGpcWKw6NfRVX6Q1Jo1ThuwGFR5DHdNu1bjnfK7XGGtqj2hZ`
- Desk: `CafBfgku4hLvwdzJHXAq23u9zwZHgYyZEbPjFudpzbs` (keypair
  examples/pm-amm-desk/desk-keypair.json, gitignored).

**Fixes shipped during the e2e (all in this window's commits):**
`init_pmamm_resolver` (the runtime rejects txs carrying the
nonexistent resolver PDA — now a one-time rent-exempt marker,
auto-created in settle); the pm-AMM program account now rides in
the instruction (invoke_signed needs the CPI target's own info);
SDK key order matches the Rust struct (Anchor is positional);
the CPI metas mark vault/market writable-not-signer and the PDA
readonly-signer (`AccountMeta::new(key, is_signer)` — not writable);
vault.ts scales fractional thresholds to integer tenths (i64 claims)
and defaults FAUCET_URL to the official pm-AMM devnet faucet
(pm-amm-devnet.vercel.app/api/faucet, body `{wallet}`, 1000 mUSDC).
Housekeeping: dead vault `FhTXj8qCy…` (short market window) holds
20 mUSDC — `refundBet` when bored; deploy wallet note: public devnet
RPC flakes on buffer writes, the Helius devnet endpoint in
apps/web/.env.local is the reliable path (already deploy.sh's
DEPLOY_RPC_URL override).

**Remaining for the submission:** UI surface (vault desk page +
proof panel on the receipts board), the ≤3 min demo video
(PITCH-PERPS-PM.md act structure), prior-work disclosure, and the
hackathons.solana.com submission itself (edits allowed until Dec 8
4pm ET — submit early, keep editing).

## Outside review → verifier-binding fix + honest /pmamm (2026-12-01, night)

The first user feedback round caught a real hole. **resolve_pmamm_vault
took its verifier from remaining_accounts with nothing binding it to
the vault** — the market program binds its oracle at creation and
cross-checks at settle, but a pm-AMM vault has no oracle field, so
that half of the contract was never recreated. Two exploits: (a) a
trivial program returning [1] as return data; (b) the attestation
validator against an attacker's own permissionless config. First
caller after close would decide the outcome permanently. The review
also called the /pmamm copy overclaiming vs ATTESTATION-ORACLE.md's
own honest scope note, and the sports-ticker/TVL shell arguing
against the infra pitch.

**Fix shipped (commits same session): `bind_pmamm_vault`.** The vault
authority pins, once and immutably (init-only PDA
["pmamm_bind", vault]), ONE validator program, up to four readonly
anchor accounts (e.g. the desk's attestation config), and the exact
claim statement. resolve_pmamm_vault checks validator + anchors +
statement against the binding BEFORE the proof CPI — both exploits
fail `ValidatorNotBound` / `AnchorAccountsNotBound` / statement
mismatch. Bettors can read the pin before committing.

**Re-ran the full e2e on the bound program, vault
`262160250825507` (market `5vmBJYfojX5TNfUYfuCWoC7Lu7HwK1jSfKBpbg5xrSas`):**
create+bind (`54GfLb6k…`, `363X9Jah…`), commits 12/8, launch
(`5AHAKfZM…`), then the failure cases as landed reverted txs —
foreign verifier `ValidatorNotBound`
(`4buk3Fa8UZ2of7ty6zGo9s2w4oQo8VRfZnG95WMXF8RdyWwGqEMyKX5pWzJQZ7SyNMw8w4WTrR9mWGbL7Nn3RsSV`),
proof-contradiction `ProofOutcomeMismatch`
(`5Qmiq22uEowL2WbzTx9kc1v5CyyfENaikV6vtv4wVwZT6aH8d2RsPjqdt1sWmwJd3VgP7cuqXwkA1Fg8cMC3e5my`)
— then the valid proof-gated resolve (`3FGyzh2e…`), finalize
(`5uxGk4cM…`), claim (`3p3Uoc4B…`); status `resolved YES · settled`.
The pre-binding vault `197132333095470` is superseded and delisted
from /pmamm.

**/pmamm honesty pass:** first paragraph is settlement-layer framing
with the demo vault's trust model up front (operator-attested, signing
key visible, "guarantees who could verify and that the signature
checked — not that the number reflects reality"); EwanSpark MIT
implementation attribution; decoded on-page receipt (verifier,
attestor, claim, digest labeled SHA-256-of-the-signed-message, not a
Merkle root); both failure-case txs linked; resolved vaults show
resolved, not a close date; ticker suppressed on /pmamm, /receipts,
/operators; upgrade-authority + unaudited limits stated. Desk
settle gained `--claim-side` / `--with-validator` hooks so the
failure cases are reproducible one-liners.

**Reviewer points still open (decide before the video):** lead the
demo with a TxLINE Merkle-anchored vault (real fixture, real proof)
instead of an operator-attested one — the vault desk takes the same
instruction unchanged; upgrade authority hardening (multisig) is
post-hackathon; "would you bet here" framing retired in favor of
"settlement layer + what it enables" (also recorded in
PITCH-PERPS-PM.md).

## Colosseum Copilot landscape research (2026-10-07)

First actual use of the Copilot evidence API for this repo — the §4
fit table had been hand-reasoned. Findings recorded in
docs/PITCH-WORLDSFAIR.md "Competitive landscape": prediction markets
win consistently as *apps* (Capitola, Melee, Pregame, Mentioned — all
potential customers, resolution is their weak link); the
settlement/oracle-infra shape has a ~15-project Frontier graveyard of
unawarded, mostly-conceptual submissions that re-skin the committee
trust model; infra wins when it names a failing downstream customer
(Autonom, 1st RWAs). Our differential: deployed + exercised + the CPI
removes the trust step rather than re-skinning it.

**Account check (`/me`):** registered for World's Fair, but the draft
project on the account is **"claflin"** (voice-first trading desk), not
Stoppage — and "Proof Of Ship" (builder-credit platform) shows
submitted. Open question raised in session: which entry is Stoppage
entering under?

## Fresh-desk e2e + World's Fair pitch skeleton (2026-10-05)

**Fourth tenant on the shared validator.** A key generated this
afternoon (`8BiEYkby…` — `.runtime/freshdesk/`, house-funded 0.15
devnet SOL, otherwise a stranger) ran the whole loop: `list` → own
config PDA `4as5wjGK…` auto-initialized at first settle → two props
created → `watch --espn 401872972` proposed the feed-backed one →
`watch --yes` settled it proof-gated (`31fSaSuV…`) → the feed-free
prop `recap_names_player` (ESPN recap headline names Monangai — a
statement no stat feed indexes, the desk's word is the observation)
settled YES via `--value` (`51d8jXBQ…`) → bonds swept (`4XJFhyMK…`).
~90s wall time; transcript `.runtime/freshdesk/TRANSCRIPT.txt` is
the raw footage for the demo video. `desk.ts` gained
`DESK_REGISTRY_PATH` so a second desk runs isolated from Punt Desk's
book.

**Pitch skeleton: docs/PITCH-WORLDSFAIR.md.** 2:30 act structure
(problem → primitive → oracle-agnostic → self-serve → verifiable
pricing → vision), GTM section naming the one metric (one external
operator, one settle), the honest-asterisks list (house-run desks,
devnet legality, paused Pyth feed, $STOPPAGE framing, unwritten team
section), drafted outreach copy for X + operator DMs, and the assets
checklist. Remaining open decisions for Oct 12 are all in there.

## Desk settle-assist + overdue pager (2026-10-05)

The Oct 4 slate's ~20h open-past-close gap had two causes, now both
fixed in `examples/prop-desk/desk.ts`:

- **No pager.** `desk.ts pending` exits 1 when a desk market is open
  past `closes_at`, honors `ALERT_WEBHOOK_URL` (same shape as
  pyth-health). Cron it during a slate.
- **No source wiring.** `settle --espn <eventId>` and
  `watch --espn <eventId> [--yes]` observe pinned ESPN summaries via
  `ESPN_EXTRACTORS` (`total_punts`, `sacks`, `fourth_down_conv`,
  `pick_six` — player-stats, team-stats, and scoring-play shapes).
  `watch` is dry-run by default, printing the evidence detail the
  operator would sign; `--yes` settles each open prop atomically.

Trust model unchanged and documented: the desk key still signs every
claim — the adapter means the desk attests to a number from a pinned
public endpoint watchers can re-check, not a number read by eye. Props
without an extractor get a `--value` pointer; feed-free claims are the
feature. Fixed a runbook lie along the way: PDA-as-slug settle needs a
registry entry (it carries op/threshold/referenceTs) — the on-chain
market is truth for state, not for the claim.

Verified e2e on devnet against NYJ@CHI (event 401872972): three props
created (verify-punts/sacks/pick6), `pending` fired overdue at
closes_at (exit 1), `watch` dry-run proposed 5→NO / 4→YES / 0→NO,
`watch --yes` settled all three proof-gated (`4awGHf2k…`, `2R868FRc…`,
`4WQ9ngc1…`), `pending` green, bonds reclaimed in one sweep
(`4stSd6Bn…`).

**Deferred:** the agent-side prop keeper (an `attest/espn.ts` adapter +
config mapping) is only useful if a desk runs unattended on the VPS —
that's a deploy decision, not missing code. Cron `pending` + `watch
--yes` covers attended operation; revisit if desk volume justifies
unattended settling.

## Punt Desk Sunday slate settled (2026-10-05)

All four pre-staged props settled proof-gated, one day after their Oct 4
23:00 UTC betting close — post-window settling is by design
(`settle_from_proof` has no closes gate). Reference game pinned before
observing: **NY Jets @ Chicago, Oct 4 (ESPN event 401872972, final
12–23)**; the desk's word is the scope, per the runbook.

| slug | statement | observed | outcome | settle tx |
|---|---|---|---|---|
| sun-punts | total punts over 7 | 5 (NYJ 5, CHI 0) | NO | `64x1ck3S…` |
| sun-sacks | sacks over 3 | 4 (NYJ 3, CHI 1) | YES | `5qr1CusU…` |
| sun-4dc | 4th-down conv ≥1 | 2 (CHI 2-for-3) | YES | `aooaHcf3…` |
| sun-pick6 | pick-six ≥1 | 0 | NO | `3yqjWSXS…` |

Each tx is the full atomic bundle: ed25519 observation → `resolve_market`
CPI → `settle_from_proof` → `attest_verification`, attested by Punt Desk
(`DEBUEWK6…`) as a third tenant on the shared validator. Bond sweep
reclaimed all four bonds in one tx (`5z6gSqoJ…`). Markets stay open until
the 7-day claims window lapses, then `close_market` escheats — including
the losing 0.05 SOL YES smoke bet on sun-punts, which sits in the vault
unclaimable (correct: it lost).

This is the Colosseum traction artifact exercised end-to-end: a
non-house desk settling arbitrary real-world statements with no code,
no house signature, and a co-branded proof card per settle.

**Open:** (1) Punt Desk follow-up post with the four proof cards —
the operator-side viral hook the Oct 2 audit built attribution for;
(2) the late settle means Sunday's stream beat was missed — for the
next slate, pre-stage props *and* pre-watch the box score so settles
land inside the window as the demo intends.

## close_market: rent recovery + deploy-size fix (2026-10-02)

**The gap.** The bond sweep recovered creator bonds but left ~0.0016 SOL
of account rent locked per dead market — 393 past-due accounts on the
keeper wallet alone. `close_market` closes the loop.

**Design.** Creator-signed; allowed only after `settles_at +
MARKET_CLOSE_GRACE_SECONDS` (7d claims window — a market cannot vanish
while claimants still need it readable). `close = creator` sweeps the
account's full balance to the creator: rent, unclaimed bond, and any
residue left by unclaimed positions (window lapsed → escheat). No
layout change, backward compatible with every existing account.

- Program: `close_market` ix, `MarketClosed` event, `ClaimWindowOpen`.
- SDK: `buildCloseMarketIx` + `MARKET_CLOSE_GRACE_SECONDS`.
- Sweep: `sweepCreatorBonds` now prefers `close_market` for past-window
  markets (subsumes `claim_bond`), `claim_bond` inside it; one batched
  ledger event per pass reports both. `sweep-bonds.ts` prints closable
  vs bond-only counts. Same command serves operator desks.
- Tests: guards covered on localnet (open market → NotSettled, inside
  window → ClaimWindowOpen, non-creator → NotCreator); positive path
  exercised on devnet backlog.
- Fixed stale `attestation_validator` tests along the way: config seeds
  are `[b"config", authority]` since multi-tenant; second-init now
  reuses the same authority + added a foreign-seed rejection test.

**Deployed.** `market.so` grew past its programdata allocation
(523,920B — upgrade failed `invalid program argument`); extended +100KB
via `solana program extend`, redeployed via `deploy.sh`. Live e2e: 393
dead market accounts closed on devnet in ~49 batched txs, 0 failures —
keeper wallet +0.63 SOL rent back. Tape drops ~400 dead rows; proofs
survive (tx-log based); receipts board reads the ledger, unaffected.
187 dead markets remain inside the window — the periodic sweep closes
them as they age out.

**Also this pass.** `desk.ts create` now requires `--slug`/`--prop` and
`--help` prints usage — it used to mint a junk `unnamed_prop` market.
`next` 16.2.6 → 16.3.6 clears the critical advisories (≥7d published);
remaining criticals are transitive-only: `minimist` under mocha
(dev-only) and `protobufjs` under @trezor adapters (Trezor path only) —
both need breaking wallet-adapter major bumps, deferred.

## Keeper bond bleed → chain-state sweep (2026-10-02)

**The bleed.** Only live-mode `stoppage-agent` ran housekeeping, and only
over its in-memory `knownMarketPdas` set. The price keeper had no claim
path at all — every settled 30-min market stranded its creator bond plus
account rent. Observed drain ~0.03 SOL/hr: wallet hit 0.0007 SOL twice
and was manually refilled both times; caught at 0.0023 SOL, minutes from
`create_market` failing outright. Not adversarial — self-inflicted burn;
the lamports sit in PDAs releasable only under program rules — but on
mainnet it is a real cost leak, and on devnet it is a liveness cliff.

**The fix (`c48702f`).** `apps/agent/src/claims.ts` — a chain-state sweep:
`getProgramAccounts` filtered on `creator`, `claim_bond` on every
settled/void market with `bondClaimed=false`, batched 8/tx. Covers
interval + week + sports markets alike (shared keeper wallet) and every
restart gap, since nothing depends on process memory. `runPriceKeeper`
runs it at boot and every 15 min, emitting one batched `bond_claimed`
ledger event per pass. `scripts/sweep-bonds.ts` exposes the same sweep
to any operator keypair (Punt Desk reclaimed its two bonds in one tx,
`3xDYnwFr…`); OPERATORS.md documents it.

**Verified live on deploy:** the boot sweep reclaimed 461 stranded bonds
in ~58 batched txs — keeper wallet 0.0023 → 6.10 SOL (incl. a 1.5 SOL
house top-up). Market account *rent* stayed locked at that point — the
`close_market` instruction landed later the same day (see entry above).

**Same pass, web/agent copy:** ledger events that carried raw signed
statements ("price: sol_above:118:1790971200 -> NO") now render human
labels via SDK `formatStatement`/`formatPriceMatchId` — at emit (agent),
at render (web `eventLabel` covers toasts, ticker, MatchkeeperStatus
timeline, and already-persisted rows), and in ProofPanel (formatted
statement up top, raw signed bytes under a disclose). `7c8c855`.

**Sunday pre-staged:** four Punt Desk props live on devnet, all closing
Sun Oct 4 23:00 UTC — `total_punts over 7`, `sacks over 3`, `4th-down
conversion ≥1`, `pick-six ≥1` (`sun-punts`/`sun-sacks`/`sun-4dc`/
`sun-pick6`). Smoke bet verified: 0.05 SOL YES into sun-punts through the
newly-exempted fixture gate (`wDJCGrKn…`). Settle runbook:
`docs/RUNBOOK-PUNT-DESK.md`.

## Prop markets, Punt Desk, and the self-serve audit (2026-10-02)

**Prop markets shipped as an operator convention.**
`scripts/prop-market.ts` creates arbitrary attestation-bound statements —
`PROP:<prop>:<slug>:<ts>` matchIds, `prop_count`/`prop_bool` stat keys,
`referenceTs` = window-open (creation) time. The subtlety worth
recording: `settle_from_proof` has no `closes_at` gate, so `referenceTs`
must precede the observation or `BeforeReference` reverts mid-game.
First live prop: `total_punts_over:7` (`6457fsjC…`), created and settled
by the quickstart operator key — a *second* tenant on the shared
validator, settling mid-window on stream semantics.

**`examples/prop-desk/` — the third-party operator artifact.** ~200
lines importing only `@stoppage/sdk` + web3.js — the demonstration that
a desk needs nothing but the SDK and a keypair. Punt Desk (attestor
`DEBUEWK6…`, config PDA `8c5QyRnq…`) created and settled
`desk_smoke_over:1` end-to-end (`3F2soKyM…`), auto-initializing its own
config on first settle — a *third* tenant. Desk keypair lives in the
example dir, gitignored; `ATTESTOR.txt` publishes its identity.

**Self-serve campaign + landing surface.** The "Hold the board" kit ran
through the existing Runware/GPT Image 2 pipeline
(`generate-campaign.ts selfserve`) — same navy/lime zine language,
$0.08. `/operators` now leads with the runnable path (visible
clone/install/quickstart commands, not a collapsed details block),
links prop-desk, and carries OG/Twitter metadata on the campaign art.
Social traffic lands on the site; GitHub is the implementation handoff.

**Three-pass consistency audit (`5272f1f`, `5b64846`, `0bbaee2`).** The
prop surface was inconsistent in ways a demo would expose: props
rendered as price contracts on tape/receipts/tweets; the tx-layer
validator rejected prop bets with "Awaiting match data" where the UI
showed them bettable; the blinks route duplicated the exemption as a raw
kind check; proof cards labeled attestation settles "TxLINE" and
footered `stoppage.fun`; Pyth claimed "live" in six places while its
devnet feed is paused; pricing panels awaited Matchkeeper quotes that
can never exist on desk markets; the match room labeled prop rooms
"TxLINE"; the empty state promoted a keystone fixture six weeks past.
Fixes routed through the single-source classifiers —
`isFixtureGatedMarket`, `isPropMatchId` (lib/format), `oracleInfoFor`
(which gained `openActivity`) — not per-page string matching. Operator
attribution added to proof cards + share tweets via `lib/desks.ts`
(resolver → desk name) — a desk's settle now produces a co-branded
receipt, which is the operator-side viral hook.

**Next:** (1) live smoke bet through the newly-exempted prop path —
the exemption is consistent by construction but has never carried a
real bet on devnet; (2) Sunday props pre-staged under the Punt Desk
key so markets exist before the stream; (3) `pm2 status` health check
on the VPS keepers (no deploy needed — audit commits were web-only,
keeper changes shipped earlier); (4) the Punt Desk follow-up post once
markets exist. Per-desk filtering (`?desk=` / a `/desks` index) is
Icebox unless Sunday produces real volume.

## Multi-tenant attestation + operator quickstart (2026-10-02)

**The attestation validator is now multi-tenant.** Config seeds moved
from singleton `[b"config"]` to `[b"config", authority]` — any operator
pins their own attestor key on the same deployed program (`CJ5Vvv…`)
and settles observations signed by their key. Without this, every
attested settle needed our signature — a service dependency, not
self-serve. ProgramData extended +64KiB (new ELF outgrew the deployed
allocation by 448 bytes — `solana program extend`, then `deploy.sh`
upgrade). Our price keeper's attestor migrated transparently via
`ensureAttestationConfig`; VPS pulled and settled the backlog
immediately (`5F1NK8Q3…`, `42Rzh889…`).

**Attested-settle staleness fix:** the price keeper's `unresolvable`
cutoff reused Pyth's `MAX_STALENESS_SECONDS` (120s), but Coinbase
publishes the reference candle minutes after the bucket closes — and
the attested claim window is dynamic (obs signed at settle time), so a
laggy fetch is `pending`, not a gap. Cutoff moved to just inside the
void grace.

**`scripts/operator-quickstart.ts` — the Oct 12 milestone, runnable.**
Fresh third-party wallet → `initialize_config` (own config PDA) →
create attestation-bound `price_above` market → stake both sides →
sign a Coinbase observation → one-tx proof-gated settle → winner
claims + bond reclaimed. Verified end-to-end on devnet with non-house
key `Du28nfpc…`: settle `2jvSE3yD…`, claim `51syh8W6…`. Documented in
docs/OPERATORS.md "The loop to run first". This is the Colosseum
traction artifact: the SDK alone is sufficient to run the primitive.

## $STOPPAGE tokenized + Colosseum-week plan (2026-10-01)

**Tokenized at the extended deadline.** `$STOPPAGE` live on
ClawPump/pump.fun — mint `13EDbdEC35pM8GHBxmrHsAtVWbjQuDSn2kKeLtQVh27Q`
(Token-2022, 1B supply, mint/freeze/update authorities all null).
Scoped as the entry ticket per docs/hackathons.md §3: no utility, no
promises; site strip flips to "is live" via `TOKEN_MINT` in
`apps/web/lib/campaign/token.ts`. Judging closed Sept 30 — the launch
preserves eligibility and starts the stewardship clock; it does not
score token activity. Minimum stewardship: launch post + one update;
tonight's LUT-packed NFL settle (BRO-STE-18041420, proof window ~6h
post-FT) is the follow-up artifact if it lands.

**Promo plan (week of Oct 1):** stream the Sunday NFL slate watching
markets settle live — match room + Jev reads + receipts on screen.
Novelty markets (arbitrary statements: props, announcer calls) settle
through the **attestation validator** — the attestation path shipped
today generalizes to any `{statKey, value, obsTs}` observation, which
demos oracle-agnosticism in a way TxLINE/Pyth can't. Explicitly
labeled operator-attested. Streams double as the operator funnel and
produce Colosseum clips; audience is judges/operators, not bettors
(devnet onboarding friction rules out consumer participation).

**Colosseum headline decided: operator self-serve.** A third party
must be able to clone → install → `create → bind validator → settle →
receipt` without us — that IS the Oct 12 traction metric ("one real
operator settling one real market"). Build: SDK audit (what's exposed
vs. what a third party needs), quickstart doc + runnable script, then
one external (or locally-third-party) end-to-end settle as proof.
Consumer "create your own market" UI stays in the Icebox — a consumer
surface is the wrong build for this week; stream chat-request markets
use the same SDK path an operator would.

## Pyth paused → attested price settles + oversized-proof LUT fix (2026-10-01)

**What broke:** Hermes (all endpoints, including Benchmarks) requires
Bearer auth since the Pyth Core upgrade; the trial `PYTH_API_KEY` lapsed
and every price-market settle has failed since ~Sept 25. Interval
markets were also orphan-creating (~3h cadence, zero settle attempts)
because a create/Hermes failure threw before the settle pass, and the
settle path polled `/latest` waiting for `publish_time` to re-enter a
closed window — it never can. Separately, BEA-EAG's two-stat Merkle
proof exceeded the 1232-byte packet limit even split (14 fails → void).

**Fixes shipped:**
- `buildSettleTransactions` packs oversized bundles as v0 transactions
  against a per-keeper Address Lookup Table, extended on demand with
  the settle's dynamic metas (market/resolution PDAs, daily roots) —
  invoked program ids are never LUT-eligible under web3.js, so the
  statics alone were insufficient. The real BEA-EAG proof (1281B fail)
  now packs as a single 1205B v0 tx.
- Price keeper: create/settle loops isolated, settle probes Hermes'
  timestamped endpoint (`/v2/updates/price/{ts}`) so late orphans still
  resolve if an in-window observation exists; boot recovery adopts
  on-chain open markets; no-in-window markets void after the program's
  grace; post-tx on-chain errors are now checked (a reverted
  PriceUpdateV2 post was the Custom 6000 root cause — the settle then
  CPI'd an account the receiver didn't own).
- **`PRICE_ORACLE=attestation` mode**: new price markets bind the
  attestation validator and settle on an operator-signed observation of
  Coinbase's public minute candles (`apps/agent/src/attest/coinbase.ts`
  — free, unauthenticated, permanent history). Settle dispatch is on
  the market's *bound* oracle, so pyth-bound legacy markets void past
  grace instead of looping. Verified end-to-end: `SOL/USD-ATTEST:…`
  market settled YES proof-gated on devnet. Trust downgrade is honest:
  operator-signed, not guardian-verified — the receipt labels it.
- `scripts/pyth-health.ts` (`npm run pyth:health`): Hermes Bearer-auth
  probe mirroring txline-health — a lapsed key now pages, doesn't
  silently orphan markets.
- `pm2` config sets `PRICE_ORACLE=attestation` on stoppage-price and
  stoppage-week. **VPS needs `secrets/attestor-keypair.json`** (pinned
  on-chain authority `AeEfbMQm…`) and the deploy.

**Open:** fresh Pyth Terminal key restores the guardian-verified path
(`PRICE_ORACLE=pyth` + key in `.env.agent`); self-hosted Hermes is the
key-free alternative if the trial path stays closed.

## agent_authority PDA missing — attest_pricing bricked, fixed (2026-09-25)

**Root cause:** the Jul 17 `InitializeProtocol` tx ran under a binary that
predated the `agent_authority` account, so the PDA was never created on
this deployment. Once `attest_pricing` required it, every quote
attestation reverted with `AccountNotInitialized` (misread in logs as
market-program Custom 3012 — it's Anchor's framework code). Neither
`initialize_protocol` (`init` on existing `protocol_config` fails) nor
`set_agent_authority` (required the account already initialized) could
create it — the deployment had no path to one.

**Fix:** `SetAgentAuthority` gained `init_if_needed` (payer=authority) +
`system_program`; the handler now stores `ctx.bumps.agent_authority`.
`init-protocol.ts` became a convergence script: creates config when
missing, creates/re-points `agent_authority` via `set_agent_authority`
when absent or different from the target arg/env.

**Deployed (2026-09-25):** market `92TmrM…` upgraded on devnet
(`46ZsH1iM…`); `agent_authority` created and pointed at the VPS keeper
wallet `28nQV9M…` via init-protocol (`4MgTFAzb…`). PricingReceipts now
land on new markets — first live attest expected at the next
`match_started`.

**Deploy notes:** `deploy.sh` gained `DEPLOY_RPC_URL` (public devnet RPC
flaked on buffer writes; Helius worked). The market upgrade needed
`solana program extend 92TmrM… 10240` first — Agave's ExtendProgram
rejects growth <10KiB, and the new binary needed +9,784B. Local
toolchain: platform-tools v1.48 had been wiped again; reinstall via
`…/sbf/scripts/install.sh` inside the 2.3.0 release dir.

**Judging-window keystone staged (2026-09-25):** Montreal v FC
Cincinnati, fixture 17615237 (MLS comp 33), kickoff 2026-09-26T23:30Z —
Cincinnati storyline continuity with the Aug 15 keystone. Goals-over-3
market pre-created with the keeper's exact template so the agent adopts
it at `match_started` (dedup): PDA
`9kncQURug17LCaAQTi1GfSvMSUNxLugqvgS8ki5bbRC4`, create tx
`n8jx6QDUUvbbD3xFdGw75DYHkvaScVNrRbCYEAUfEydHWTkUDdZonBi49HTAyp5tviZ6mGZpgKhXyv7ToAtZk8H`,
closes_at 2026-09-27T01:30Z. Both sides staked 0.01 via
stage-keystone: deployer YES `63SNwaNi…`, opponent `EgWC985X…` NO
`3Her8eJ1…`. First live `attest_pricing` since the agent_authority fix
lands at quote time — watch agent logs for "Attested pricing" at
23:30Z; corners market is keeper-created at match start as usual.

**Amended 2026-09-27 — MON-CIN could not settle; coverage gap is
TxLINE's published schedule, not a keeper fault.** Empirically verified:
heartbeat-only SSE for all fixtures, `[]` snapshots for the entire Sept
26–27 slate (MLS, EPL, comp 430 alike), while Sept-20 FUL-UTD history
still serves 40 records. TxLINE's public scores schedule shows MLS
coverage ended Aug 16–17 and EPL ended Sept 20 — **NFL (comp 500001) is
the only sport covered Sept 25–29**. The market ran to its close and was
voided (tx `4oVm1jeDuS9ZkTqCTRhPcBzjVjrQ5jGzwnk4okRrxVuM1ksCzKjU5NVXpnkAYcFvtVmSuYW3SrRUoTUKqFdHzTBt`);
stakes reclaim via the claim path.

**NFL wired (2026-09-27).** US football records share the soccer
StatusId layout (2 = in play, 100 = `game_finalised`) and total-score
stat keys 1/2 carry points — so `total_goals_over` (kind 3) proves an
NFL points total with zero program changes; `params.unit="points"` is
metadata for labels only (not in PDA seeds or ix encoding).
`templatesForCompetition(500001)` → `NFL_TEMPLATES` (total points over
44, no corners); the normalizer detects score changes via stat diff
(scoring plays add 1/2/3/6/8 — the event carries real totals), maps
quarters to minutes, and suppresses quarter-break status transitions
that collide with soccer phase IDs. `match_started` now carries
`competitionId`; `/api/fixtures` serves NFL via `FREE_BUNDLE_COMPETITIONS`;
the market page labels "Total points over" when the fixture's
competition is NFL. VPS agent runs `TXLINE_COMPETITIONS=33,8,500001`.

**Split-settle fallback (2026-09-27).** High-record fixtures (~1900
updates) produce Merkle proofs that push the resolve+settle bundle over
the 1232-byte packet limit — first hit live on GB-ATL (1262 > 1232).
`settleMarket` now measures the serialized tx and splits
`resolve_market` / `settle_from_proof` into two transactions when
needed; the resolution receipt is a persistent PDA verified on read, so
the proof gate is identical, and the split is retry-safe (receipt-exists
check skips re-resolve). `fixtureIdForMatch` also falls back to parsing
the fixture ID off the matchId suffix so pending settlements rehydrated
after a restart can still fetch proofs for rotated-out fixtures.

**Replay artifact (2026-09-27):** GB Packers v Atlanta Falcons, fixture
18041422 (final 14–35, 1,873 records), replayed at 20× through the live
pipeline via `/replay/start` on the VPS agent. `match_started` →
"Total points over 44 — PAC-FAL-18041422" market
`BjtzF4PZqePuyQpkhKEdb7v6YdnjjVz3c65rn4fuV8CU` (create tx `32ktK2Qw…`),
on-chain `Attested pricing` receipts every scoring play through the
healed `agent_authority` PDA — first live attests since July — then
split settle at `match_ended` (proof 6+6 stat nodes + 3 subtree + 2
main, value=14+35, epoch_day 20721): resolve `4Sv8Z9yi…WZLmJqea`,
settle `qZy8YxuWAfGoz15D7TsnomD6TVWWobULUxqiaE6QGmqjVK3mA98MPHKaQas8kWqvXFPTgrhNv85mHTQkU5hf9D2`,
outcome YES confirmed on-chain. ReplayManager now wires `quoteTracker`
(quotes/attests flow through `/quotes`) and `registerTeams` (score
tracking), and synthetic past fixtures carry finished `GameState` +
competition so the `isFixtureFinished` gate and NFL template routing
work.

## Current state (2026-08-13)

**TxLINE free/devnet now includes MLS — the Aug 10 "MLS is 403" finding
was a wrong-ID false negative.** Live probe against `txline-dev` with
project credentials: MLS is competitionId **33**, not 1480 (1480 still
403 "not in your bundle" — it is not MLS). Snapshot: 415 fixtures. MLS
77 fixtures, first kickoff 2026-08-15 23:30 UTC (Orlando City vs FC
Cincinnati, fixtureId **17615188**, plus four simultaneous MLS
kickoffs). Premier League is competitionId **8** with 280 fixtures,
earliest Arsenal vs Coventry 2026-08-21 19:00 UTC. Friendlies (430, 26
fixtures) unchanged. Free service levels 1 and 12 list "MLS, World Cup
& Int Friendlies". The schedule docs page is slightly stale against the
API — trust the API. Competition IDs live in
`packages/txline` `Competition` enum (single source of truth).

**Repo wired for MLS (2026-08-13).** `Competition` enum +
`fetchFixturesForCompetitions` / free-bundle `/api/fixtures` filter;
fixture-scoped matchIds (`City-Cincinnati-17615188` shape);
`TXLINE_COMPETITIONS` / `--competitions=` agent filter (dry-run
confirmed `Loaded 77/415 fixtures (filtered): MLS=77`); MLS templates
goals-only until corners proven (proven 2026-08-24 — see "MLS corners
verdict" below); settlement retry queue for the ~6h proof window;
homepage prefers TxLINE league countdown. No finished MLS fixture in the
rolling replay window yet (expected pre-Aug-15) — corners verdict
deferred to post-match capture of 17615188 (captured 2026-08-24).

**Keystone reset: the soonest third-party-verified live settle is Aug 15
MLS via TxLINE**, not Sept 23 Friendlies. Planned: goals-over-3 market
on fixture 17615188, oracle = TxLINE devnet validator, real second-wallet
session-key bet, settle from Merkle proof (retry queue — validation
often opens ~6h after FT). Tx signatures recorded here after the run.

**Keystone market created (2026-08-13).** Fixture confirmed via TxLINE
devnet API: Orlando City vs FC Cincinnati, FixtureId 17615188,
CompetitionId 33 (MLS), kickoff 2026-08-15 23:30 UTC,
matchId `CIT-CIN-17615188` (matchIdFromFixture). Market created with
the agent's exact MLS template (`total_goals_over`, threshold 3,
`team: ""`) so the deterministic PDA matches and Matchkeeper adopts it
at `match_started` instead of creating a duplicate (loop.ts dedup):
- Market PDA: `6yCQDodZwwnLX9zXVYjjuUt4LSazBvcWZvzWrWvjSX3W`
- Oracle: `6pW64gN1s2uqjHkn1unFeEjAwJkPGHoppGvS715wyP2J` (TxLINE devnet validator)
- closes_at: 2026-08-16T01:30:00Z (kickoff + 2h)
- Create tx: `4QXf5eRjw5M35kVgiQw86UrrehVqg1ps4h9UsqAigEwU6JcQD3jGtqFn8gLEEE3piQptxzW6UaPhM32ofjgmEN2s`
- Creator: `G33naaudTAyEWFnfLET51aWGNLry5BwUtZt6KwcniFoj` (0.01 SOL bond,
  claimable post-settle)
Betting opens ~2h before kickoff per the fixture gate; settlement runs
recorded after the Aug 15 settle.

**Keystone campaign surface live (2026-08-14).** `/keystone` is the
public campaign page for the Aug 15 match: dual-oracle comparison
(TxLINE Merkle path vs operator attestation, honest labeling),
phase-aware timeline (countdown → betting open → in play → receipts),
lead capture via Formspree (`NEXT_PUBLIC_FORMSPREE_ID` env — unset
falls back to an .ics calendar CTA), and a receipts section that fills
in on settlement. All facts (predicates, PDAs, timestamps) live in one
place: `lib/campaign/keystone.ts`; PDAs are derived, never hardcoded.
`KeystoneBanner` surfaces the match on the tape and the home hero.

**Same match, two oracles (deliberate, one weekend only).** The existing
attestation market (`tsdb:2406978`, PDA
`5Ji2788zjyk5jC2JxSWcCxDFA2vtqJMQqgDHjmiBLryL`, real 0.005 SOL YES) is
settled as planned via the Aug 10 attest runbook; a separate
TxLINE-oracle market on the same fixture settles from a TxODDS Merkle
proof. Two oracles, one match, two receipts — comparison artifact, not
a permanent dual plane.

## Keeper ops: TxLINE lapse crash-loop fixed, renewal automated (2026-09-21)

**The TxLINE free subscription lapsed Sept 15 and crash-looped the
keeper for ~4 days** (`Fixtures snapshot failed: 401` on boot; 55,022
pm2 restarts, ~2s uptime). The ledger kept emitting a trickle of
`txline_observed` events, which masked the failure as "flaky" rather
than "dead." Renewed via `scripts/txline-renew.ts --deploy`, synced
creds to `.env.agent` on nuncio-vultr, redeployed to current main.

**Renewal is now automated:** launchd job `com.stoppage.txline-renew`
on the wallet host, daily 09:00, `--days=10 --deploy` (launchd fires
missed runs on wake). Also fixed the `syncToVps` stdin bug — `stdio:
"inherit"` makes Node drop `input`, so the remote script previously
never ran; stdin is now `pipe`.

**`stoppage-price` restored.** It was absent from the pm2 dump — now
running from `deploy/ecosystem.agent.config.cjs`. Pyth's Aug 26 Core
upgrade made Hermes auth mandatory; the keeper sends `PYTH_API_KEY`
(Bearer) to `pyth.dourolabs.app/hermes`. Key is the Claflin Pyth
Terminal trial key, granted All Access by Pyth until trial end —
**shared across both projects; lapsing = price keeper 401s again**
(calendar check Sept 30).

**Web resilience:** `/api/match-events` serves the last-good ledger
snapshot flagged `stale` when the agent is unreachable (warm-instance
module cache). Homepage gained a public `AgentStrip` (tape stats, last
keeper action, UsePod advisory verbatim) and `ExpectationsStrip`
(devnet/token boundary). Tape groups `price_above` markets into one
collapsed `SOL/USD price contracts` section, sports first.

## EPL keystone settled + claimed — M2 acceptance ticked (2026-08-24)

**The Aug 21 EPL keystone (Arsenal v Coventry, fixture 18146819) settled
from a live TxLINE proof WITH real opposing stakes, and the full claim
sequence ran — M2 acceptance is finally met end-to-end on devnet.**

- Market `F1qU5vZ6ssoK3t8hJzoKcnXuGBEjKrm4G3JQbfN97QEj` (goals-over-3,
  matchId `ARS-COV-18146819`) — **`settled`, outcome `no`,
  settlesAt 2026-08-21T21:02:10Z, verifications 1**. Both sides staked
  0.01 SOL each (deployer `G33naaud…` YES, opponent `EgWC985X…` NO,
  staged via `scripts/stage-keystone.ts`).
- **Settle tx `ccFfZDHL4H9afcvTgKBiqXHKGHng2Nn6iEphyfPUniEWHFyx5i9Tpva4Bh8vRKxnkj1useZA1Kj1iUfZedkVd6A`**
  landed  21:02 UTC after **~12 minutes of keeper retry attempts**
  (~25 failed settles 20:50–20:59 while the TxLINE validation window
  opened) — the settlement retry queue absorbed the proof-window delay
  exactly as designed; no human intervention.
- **Claim sequence (2026-08-24, via `scripts/claim-market.ts`):**
  - Loser claim (YES, deployer) — clean zero payout, position zeroed:
    `bUkKR9ohdcmJxfaGfEydTHLajw7SHS1cv74VTBDhUJave4UhDFwofSKjzJ9xFGnYFUrpFwn4jxNX8Luf51nJikL`
  - Winner claim (NO, opponent) — gross 0.02 SOL, 25 bps protocol fee
    (0.00005) skimmed to treasury, net +0.019945 after tx fee:
    `2vfAtd9p2jzLAfMNarieYR3kMqtG6zTefeRHTqHHCVdoyihGCu4jEPwgjT9axWoj3mpgPU3eV74UzxKC9SxvQ9Qm`
  - Creator bond claimed (+0.01):
    `o2351rbjynksaMRiUXRdTzWMLeZEuMSZohGbczBHi81YChghk5GZewthFLnvaEZfphwbbYs8yaenET2mwUvw2SZ`
- **Vault drained to exactly the rent-exempt minimum** (2,081,040
  lamports for 171 bytes) — verified on-chain. Treasury holds the
  skimmed fee. Every lamport that entered the vault left through the
  proof-gated payout path or the bond refund.
- `scripts/claim-market.ts` extended in the same pass: `--wallet=`
  (claim from any keypair, not just the deployer) and `--no-bond` /
  `--bond-only` step selection; default behavior unchanged.
- **M2 acceptance is now: two wallets joined opposite sides ✓, settled
  from a TxLINE proof receipt ✓, winner claimed ✓, vault drained to
  zero (rent) ✓, loser's claim failed cleanly (zero payout, position
  zeroed) ✓.**
- `/keystone` Chapter 2 receipts filled from these facts
  (`NEXT_KEYSTONE_OUTCOME` in `lib/campaign/keystone.ts`).

**Next live window:** EPL season is covered from Aug 21 (comp 8 in
`TXLINE_COMPETITIONS`). The keystone story is complete and the identity
decision is made (settlement infrastructure — see Strategic direction).
Open threads: predicate expansion (`card_shown` proven + deferred one
soak cycle; `next_goal_within` blocked on proof shape — see "Predicate
expansion status"), the MLS corners verdict is DONE (see below), and the
operator-consumability push (integration guide current, one pilot
operator to find).

## MLS corners verdict: PROVEN (2026-08-24)

**The deferred corners verdict is resolved: TxLINE MLS coverage includes
proof-verifiable corner stats.** Post-match capture of fixture 17615188
(Orlando City vs FC Cincinnati, the Aug 15 keystone) via
`scripts/capture-replayable-fixture.ts`: 1033 score updates in the
rolling replay window, goals proof ✓ (value=1 — consistent with the
on-chain goals-over-3 NO settle), **corners proof ✓ (stat keys 7/8,
value=10)**.

- Full replay dry-run (`replay 17615188 --speed=1000000`) exercised the
  complete strategy path: `Total corners over 9 — CIT-CIN-17615188`
  created at match_started and settled **YES from a fetched Merkle proof
  (5 stat nodes + 2 subtree + 4 main, value=10)** at match_ended; the
  goals market settled NO (value=1), matching the on-chain keystone.
  TxLINE free-tier 429s were retried and absorbed.
- Fixture added to `PAST_FIXTURES` (`apps/agent/src/index.ts`) with the
  real team names (reproduce matchId `CIT-CIN-17615188`), so replay
  auto-discovery has a known-good MLS fixture while it stays in window.
- **MLS corners enabled:** the `templatesFor` MLS exception
  (`cornersOver: null`, "until a finished MLS fixture proves stat keys
  7/8") is deleted — MLS now uses `DEFAULT_TEMPLATES` (goals 3 + corners
  9) like every other competition. The now-dead `templatesFor` config
  seam and its `matchIdToCompetition` map were removed in the same
  commit (rule 6); `decideActions` keeps its `templates` parameter.
- **First live MLS corners settle LANDED (2026-08-24):** market
  `FZ8L6pEvvjE1VPeZSa5fGVwEQsbvjj8hS8wJNLnWRo9E` (corners_over 9,
  `CIT-CIN-17615188`) created (`4fYhBXMn…`), **settled YES from a
  two-stat Merkle proof — P1 corners 10 + P2 corners 5, added
  on-chain** (`43uj1nqM…`), attested (`5bMX8j5f…`, verifications 1).
  This is also the first live validation of TxLINE's `stat_b + op=Add`
  encoding through the devnet validator CPI.

## Settlement correctness fix — totals now proven as totals (2026-08-24)

**Building the corners path exposed a real bug in the settle path: total
markets (goals, corners) computed their outcome from P1+P2 but proved
only ONE stat key on-chain (`statB: null, op: null`).** Nothing on-chain
ties the proven predicate to the market's predicate — `resolve_market`
checks the receipt outcome matches the *encoded* predicate, and
`settle_from_proof` trusts the receipt. Consequences of the P1-only
proof: NO settlements always sound (agent computes totals; P1 ≤ total),
but **YES settlements on away-heavy matches revert** (`ProofOutcomeMismatch`
or worse, the encoded predicate disagrees with the market) — the market
stalls and eventually voids. The Aug 15 and Aug 21 keystone settles were
consistent by luck of the scorelines (proved values: goals P1=1 of total
2; corners P1=10 of total 15).

- **Fix:** settle actions carry `statKey2`; the proof fetch passes it to
  TxLINE (`statKey2` → `statToProve2`/`statProof2`), and the validator ix
  encodes `statB` + `op=Add`, so the on-chain predicate evaluates the
  same total the outcome uses. Verified live on devnet (corners settle
  above: `value=10+5`).
- **Tx-size split:** with two stat proofs the old 3-instruction bundle
  (resolve + settle + attest) exceeds the 1232-byte tx limit (measured
  1242). `attest_verification` moves to a best-effort follow-up tx; the
  atomic pair (resolve_market + settle_from_proof) stays in one tx, so
  the proof→settle guarantee is unchanged.
- **Consolidated (rule 6):** the proof→instruction construction lived in
  two places (`loop.settleMarket` and a "mirrors loop" copy in
  `scripts/housekeep.ts`). Extracted to `apps/agent/src/settle.ts`
  (`buildSettleFromProofIxs` + `attestVerification`); both call sites now
  use it. housekeep gains `--stat-key2` for manual total-market settles.
- **Integrity fix:** `submitSignedTx` (and the attest helper) now check
  `getSignatureStatuses` after confirmation — confirmation alone doesn't
  surface program errors, so reverted txs were logged as successes and
  dropped from the retry queue (observed live during this pass: a
  re-settle attempt on an already-settled market logged ✅ while the tx
  reverted). housekeep's `submit` already checked.
- Known harmless artifact: the keystone goals market's verification
  counter reads 2 (the second attestation landed from the Aug 24 pass —
  attest only requires status=settled).
- **The bug bit in production before the fix deployed (2026-08-23).**
  Live EPL fixture 18146832 (NEW-LIV): the keeper settled corners NO
  cleanly (sound path), then logged ✅ on the goals YES settle — but the
  tx reverted on-chain with `ProofOutcomeMismatch` (6002): the P1-only
  proof carried value=2, and 2 > 3 is false even though the real total
  exceeded the line. The market stalled and was voided by housekeep at
  2026-08-24T04:00Z (bond reclaimed; void refunds any stakers). This is
  the exact away-heavy failure mode, observed live — and the reason the
  fix was deployed to the VPS keeper the same day (2026-08-24, via
  `scripts/agent-deploy.sh`).

## Predicate expansion status (2026-08-24)

- **`card_shown` — proof mapping PROVEN, build deferred one soak cycle.**
  Card stat keys validate with full Merkle proofs on fixture 17615188:
  P1YellowCards(3)=1, P2YellowCards(4)=2, P1RedCards(5), P2RedCards(6)
  all return proof nodes. A total-cards market is now a small increment
  on the proven two-stat infrastructure (statKey 3 + statKey2 4, op=Add,
  same create-at-start/settle-at-end shape as goals/corners; the
  `card_shown` kind is already u8=2 on-chain and in the SDK). Deferred
  deliberately: the two-stat settlement fix must soak on the live VPS
  keeper first — a third template shipping before the fix is deployed
  piles risk on risk. Also needs a label decision: PREDICATE_LABEL
  renders "Card shown N" today; a total-cards market wants "Total cards
  over N".
- **`next_goal_within` — NOT expressible with the current TxLINE proof
  shape; stays inactive.** The validator's TraderPredicate is
  `{threshold, comparison}` over stat VALUES at one seq — timestamps are
  not stats, so "a goal within N seconds" cannot be encoded as a
  predicate over the proven value alone. It needs a settle-on-event path
  (settle mid-match when the goal lands or the window expires) and a
  proof that binds the goal update's timestamp — new validator support
  or a new proof mapping, not just a new template. Revisit with TxLINE
  when the season gives a match worth it.

## Aug 15–18 keystone settlement record (2026-08-18)

**The Aug 15 keystone (Orlando City vs FC Cincinnati) DID settle — earlier
"account gone / getAccountInfo null / nothing settled" reports were a stale
or mis-routed devnet RPC, not state loss.** Verified live on devnet
(2026-08-18):

- **TxLINE keystone market** `6yCQDodZwwnLX9zXVYjjuUt4LSazBvcWZvzWrWvjSX3W`
  (goals-over-3, fixture 17615188) — **`settled`, outcome `no`,
  settlesAt 2026-08-16T01:48:28Z, verifications 1**. Settle tx
  `4VH87BkRf…` shows `ResolveMarket` → **CPI into the TxLINE devnet
  validator `6pW64gN1s2uqjHkn1unFeEjAwJkPGHoppGvS715wyP2J` → success** —
  a genuine proof-gated settlement produced by the live keeper, the
  on-chain proof-is-the-authority moment the roadmap was waiting for.
  **Caveat:** yesPool/noPool = 0 → no real stakes landed, so the full M1/M2
  acceptance (two wallets join opposite sides, winner claims, vault drains
  to zero, loser's claim fails) is **still unmet**. Creation bond claimed
  (creator wallet) 2026-08-18 (`6aW2Y1uN…`).
- **Attestation market (same fixture)** (`5Ji2788zjyk5jC2JxSWcCxDFA2vtqJMQqgDHjmiBLryL`) —
  stayed **`open`**, 0 verifications, settlesAt null through match day; the
  Aug 15 attest runbook was never run. Since the attestation observation
  window (kickoff+105m+4h) has long expired, late settle was impossible;
  it was **voided** 2026-08-18 (`4TAu73Hs…`) and its creation bond claimed
  (`2RVGttkVq…`). The 0.005 YES stake is a stuck refund for position owner
  `MMFsiGn5eE…` (a key not in our possession) — left, negligible devnet
  amount.
- **Root cause for "keeper silent on match day": it wasn't silent — it was
  blocked by an expired TxLINE free subscription.** `subscribedAt` was
  2026-07-18; the free tier is 4 weeks, so it lapsed around 2026-08-15.
  `stoppage-agent` logs (Aug 16–17) show `Proof fetch/build failed: Stat
  validation failed: 401` retrying every 30m. The keystone settle that DID
  land (01:48 Aug 16) beat the credential lapse; everything afterwards
  couldn't fetch a proof.
- **4 keeper-created MLS markets from the Aug 15 kickoffs never settled**
  (SOU-WHI-17615192, FC-DAL-17615274, CIT-UNI-17615276, FIR-TIM-17615190):
  all `open`, zero stakes, stuck on the same 401. **Voided manually
  2026-08-18** (each creation bond refundable to the keeper wallet).
- **Subscription renewed 2026-08-18** (on-chain subscribe tx via
  `scripts/subscribe-txline.ts`) and the refreshed credentials were synced
  to the VPS `.env.agent`; `stoppage-agent` restarted with `--update-env`.
  Probe confirms API auth is healthy (no 401): MLS (comp 33) 62, EPL
  (comp 8) 290. `TXLINE_COMPETITIONS` set to `33,8` so EPL is covered from
  Aug 21.
- **Next: keystone EPL re-attempt (Aug 21, Arsenal v Coventry, EPL comp
  8)** — now unblocked. Recreate the keystone market for an EPL fixture
  under TxLINE, and drive a real **staked** settle so the M2 acceptance
  finally ticks.

**Housekeeping automated (2026-08-18, Phase 1).** `scripts/housekeep.ts`
is an idempotent cleanup/claim housekeeper (`npm run housekeep`):
settle-or-void stale markets (void only past closes_at + grace **and**
`--min-stale-hours`, default 8h, so it can't preempt the keeper's ~8h proof
window), claim creator bonds + held positions (refund on void, payout on
settled), and append `housekeep_void` / `bond_claimed` / `claim_refund`
facts to the match ledger. Defaults to reading candidate market IDs from
the ledger; pass `--market=<PDAs>` to target specific ones. `MatchEvent`
kind/source union extended with the housekeep events. Reuses the same SDK
+ TxLINE proof path as the keeper (`loop.settleMarket`). The **same logic now
also runs inside the live `stoppage-agent` loop (Phase 2)**: a 15-min
housekeeping pass gives up on pending settlements after their 8h retry
window (`SETTLE_RETRY_GIVE_UP_MS`) — final settle attempt, then void — and
sweeps creator-bond + position claims for every market the process made,
appending `bond_claimed` / `claim_refund` facts to the ledger. VPS cron
(Phase 1) still runs daily for markets the loop didn't touch. **Phase 3
(2026-08-18):** `scripts/txline-health.ts` (`npm run txline:health`) probes
TxLINE auth with a real authenticated call and fails loudly (exit 1 + alert
log + optional `ALERT_WEBHOOK_URL` post); VPS cron runs it every 6h.
`scripts/txline-renew.ts` (`npm run txline:renew`) computes the 4-week expiry
from the creds file and, when within `--days` (default 7) or the probe fails,
re-runs the subscribe flow; `--deploy` ships fresh creds to the VPS
`.env.agent` and restarts the agent. Renewal must run where the subscriber
wallet lives (the devnet deployer host). macOS LaunchAgent
`com.stoppage.txline-renew` runs it daily 09:10 with `--days=5 --deploy`.

**Frontend / product (2026-08-18).** `/keystone` was repointed from a
pre-match MLS-lead page to a two-chapter story reflecting reality:
**Chapter 1 — "the proof is the authority, it held"** (Aug 15 receipts: TxLINE
path settled NO by CPI, attested path voided + bond reclaimed) and
**Chapter 2 — the next keystone, the first staked settle** (Arsenal v Coventry,
EPL comp 8, Sat 2026-08-21 19:00 UTC) with a live countdown and "place your
stake on match day". An operational-trust strip surfaces the self-healing
keeper + 6h credential health guard — reliability presented as product.
`KeystoneBanner` (home + tape) now hangs on `NEXT_KEYSTONE`; page metadata
mirrors the new story. `MatchEventKind` housekeeper kinds surface in the
Matchkeeper Status rail.

**Next keystone pre-opened + guided flow (2026-08-18).** The Arsenal v Coventry
keystone market (FixtureId **18146819**, kickoff **2026-08-21 19:00 UTC**) was
pre-opened on devnet at **`F1qU5vZ6ssoK3t8hJzoKcnXuGBEjKrm4G3JQbfN97QEj`**
(create tx `42wHW184…`, goals-over-3, matchId `ARS-COV-18146819`), via the new
idempotent `scripts/prep-epl-keystone.ts`. The /keystone Chapter 2 CTA now links
straight to that market, and a "four steps" guided strip (delegate → fund →
stake → settle & claim) is on the page. The full walkthrough lives in
`docs/GUIDED_FLOW.md`. **Rehearsed + staged (2026-08-18):** the full M2 loop
(fund → two opposing stakes → settle from a TxLINE proof → winner claim →
vault drains) was replayed end-to-end on a fresh devnet market
`8kGrM5wNJhKkLk6hYsFSLxydzzYXBUWvXkVNKTyMmBFs` (settled, outcome yes,
verifications 1). The real keystone market now holds **both opposing sides**
(deployer YES + opponent NO, 0.01 each) via `scripts/stage-keystone.ts`.
**Remaining to check off: M2 acceptance — the Aug 21 EPL market settles from
a proof, winner claims, vault drains to zero.
**
**Done 2026-08-24 — see the EPL keystone record below. M2 acceptance ticked.**

**Attestation oracle → reference custom oracle (after TxLINE settle).**
Remains deployed and documented (docs/ATTESTATION-ORACLE.md,
docs/OPERATORS.md) as the worked "operators bring their own oracle"
example. No longer the primary path for MLS/EPL once one TxLINE MLS
market settles; homepage dual plane (`useAttestHero`) demotes then.

**Product-assessment response pass (2026-08-13).** Four UX/positioning
gaps from the internal assessment are addressed in the web app (no
program changes): (1) bet-slip error recovery — failures are classified
(`lib/markets/betErrors.ts`) into a structured card
(`components/SlipErrorCard.tsx`) with the one recovery action that
applies (forced wallet path for expired/revoked grants, refresh for
closed markets, honest "nothing was submitted" for wallet rejection);
rule-9 caps get enforcement copy, not a bypass button; the mobile dock
points at the card instead of blindly re-submitting. (2) Nav clarity —
"Live"/"Match" renamed to "Home"/"Match room" with tooltips on all six
routes; `/match` eyebrow matches. (3) Visual restraint — the full-bleed
MomentAlert fires only on real live signals: suppressed during replays
on `/match` (matching the existing preview suppression on home), and
dismissible via an explicit × on all three pages. (4) Proof as pre-bet
trust signal — the oracle registry (`lib/oracle.ts`) gained per-validator
`preBetLine`/`instrumentLine` copy; the bet slip shows the settlement
guarantee before the stake is placed, the home market face and the
oracle badge use validator-aware copy, the tape's `operator-attested`
chip shows even when live (with the atomicity-vs-epistemic-truth
tooltip), and the hero lede leads with the proof-gated guarantee.
Follow-ups not addressed (scoped out by choice): globals.css
decomposition, homepage hero simplification, session-fund sweep, CI.

**Telegraph Hackathon assessed → Icebox (2026-08-14).**
hackathon.telegraphprotocol.com — intelligence marketplace, not
settlement infrastructure. Track 1 (Miners) and Track 2 (eval scripts)
run Aug 17–31; Track 3 (apps on *their* miners) opens Aug 31–Sep 7.
H1 prize pool is $5k USD, not the $15k series figure. The only
transferable asset is `packages/txline` wrapped as a `SPORTS_SCORE` /
`GAME_RESULT` miner — same sports-data edge as Delphi, settlement
primitive unused. Track 3 would consume Telegraph API answers, not
Merkle proofs, and opens after the Aug 15 keystone. Window collides
with the first live MLS week and EPL start (Aug 21). Not entering.

Free subscriptions are still 28-day and lapse silently — re-run
`scripts/subscribe-txline.ts` every ~3.5 weeks. Paid tiers remain
mainnet-only (useless for the devnet CPI path). Mainnet still needs
legal review. Renewal is three surfaces, not one: the repo-root creds
file self-renews (daily LaunchAgent), the VPS gets `--deploy`, and the
**Vercel dashboard vars (`TXLINE_JWT` / `TXLINE_API_TOKEN`) are manual**
— stale pasted values shadow everything and 401 the fixture feed (bit
2026-09-20; pasted env beats the renewed file). Current sub started
2026-09-19 → renew by **2026-10-15**, lapses ~2026-10-17.

## Previous state (2026-08-10)

**Attestation oracle shipped: proof-gated sports settlement no longer
waits for TxLINE coverage.** New validator program
`attestation_validator` (devnet, deployed via `scripts/deploy.sh`,
first-deploy slot 482742825) verifies an operator-signed sports
observation via the ed25519 precompile in the same transaction as
settlement (precompile ix immediately precedes `resolve_market`; signer
pinned in the Config PDA; message bound byte-for-byte; window bounded).
Trust model documented honestly in docs/ATTESTATION-ORACLE.md: 1-of-1
operator attestation — the *atomicity* guarantee is unchanged, epistemic
truth is the operator's. Sept 23 TxLINE Friendlies remain the
third-party-verified milestone. 10 program tests + 4 SDK tests green;
existing 27 market/SDK tests unaffected.

**First attestation market live on devnet.** Orlando City vs FC
Cincinnati (MLS, TheSportsDB event 2406978, kickoff 2026-08-15 23:30
UTC): `total_goals_over:2`, oracle = attestation_validator, market PDA
`5Ji2788zjyk5jC2JxSWcCxDFA2vtqJMQqgDHjmiBLryL`, real second-wallet YES
position 0.005 SOL (join tx
`nZrn16nzaGxhS5N2jQqQo2YQVzS8dVd3FdrbvwMCZ5atjHtZAr3zvT5Gz36eRfD7hXeCoitScUKfiQsBE1AzpCr`).
**Match-day runbook:** after kickoff, rerun
`OTEL_EXPORTER_OTLP_ENDPOINT=http://144.202.117.160:4318 npx tsx apps/agent/src/index.ts attest --event=2406978 --line=2 --live-tx`
(OTL endpoint = VPS SigNoz, so the first attestation settle lands in
the `Matchkeeper Ops` dashboard) — the keeper resumes ("market exists"
branch), polls TheSportsDB until full-time, signs, submits the atomic
bundle. Then claim from the opponent wallet and verify the receipt
digest. This is the KeeperHub-
window real match, delivered via operator attestation instead of
TxLINE (see the amended note under "Things that don't scale").

**TxLINE access: probed live Aug 10 + docs reviewed.** Bundle contains
exactly competition 430 (Friendlies, 26 fixtures, earliest Sept 23);
`competitionId=1480` → 403 "not in your bundle" (we thought 1480 was
MLS — it is not). Docs (subscription-tiers + quickstart) confirm:
**paid tiers are mainnet-only** ($500+/28d) and useless for the
devnet CPI path even if purchased — TxLINE proofs must verify against
the same cluster's program. Free subscriptions are 28-day and **lapse
silently** — standing reminder: re-run `scripts/subscribe-txline.ts`
every ~3.5 weeks. **Amended 2026-08-13:** free/devnet bundle includes
MLS as competitionId **33** (see Current state 2026-08-13). The Aug 10
probe was a wrong-ID false negative, not a coverage gap.

**Deployer wallet thin; full redeploy deferred.** Deployer
(~/.config/solana/id.json) holds ~1.24 devnet SOL; the faucet rate-limit
hit mid-deploy. attestation_validator (the only changed program)
deployed; market/pyth/settlement bytecode is semantically unchanged and
was NOT redeployed. Next full `deploy:programs` run needs ~3 SOL —
retry the airdrop or top up first.

**Local environment note.** The Solana CLI had been wiped AGAIN
(~/.local/share/solana was absent). Reinstalled Agave 2.3.0 (pinned);
`cargo-build-sbf` re-downloaded platform-tools and self-healed the
rustup `solana` link. Also: `node_modules` was absent; `npm ci` restored
from the lockfile.

**Delphi Agent Arena (Gensyn) assessed → Icebox.** Wrong chain (EVM
testnet), wrong role (price taker on their markets, not settlement
infrastructure), and its Aug 10–24 window collides with the attestation
keystone's first live week. The one asset that would transfer
(packages/txline as a sports-data edge) only covers the sports slice.
Not entering.

## Previous state (2026-08-03)

**Hackathon result: did not place.** The TxODDS World Cup track
winners were announced July 29 (Touchline, Onyx, Proofline in
Prediction Markets & Settlement; TouchLine MM, LineWatch, TxAgent
in Trading Tools & Agents; Ticker, Mundial, Battlefield in Consumer).
Stoppage was not among them. The codebase and devnet deployment remain
intact and the settlement primitive is unchanged in value — the
post-hackathon identity decision below is now the live question.

**TxLINE data access confirmed live post-hackathon.** The winners'
announcement stated free data access continues into the season; verified
Aug 3 2026 against `txline-dev.txodds.com`: guest JWT renewal works
(no wallet needed, 30-day tokens), fixtures snapshot returns 16
International Friendlies (Sept–Nov 2026, the post-World-Cup coverage
window), scores/historical/validation/SSE endpoints all respond. The
historical-replay window is **rolling** (~2 weeks to ~6 hours ago): the
World Cup fixtures we demoed against (e.g. `18237038`, FRA-SPA
semi-final) now return empty from `/scores/historical` and 404 from
`/scores/stat-validation` — expected, not a regression. MLS is live at
~50% coverage; full Premier League begins Aug 21.

**Replay default no longer rots.** The agent's `replay` command dropped
its hardcoded `18237038` default (which silently fails now that the
fixture is out of window). With no fixtureId argument it auto-discovers
the most recent replayable fixture inside the rolling window — finished
fixtures in the current snapshot first, then known past fixtures in
`PAST_FIXTURES` (reverse-chronological), exiting with a clear message
if nothing is in window. See `docs/DEVELOPMENT.md` → "TxLINE data access
& the replay window". The settlement primitive, CPI path, and proof
encoding are unaffected — they consume whatever proof the API returns
for a fixture in window.

## Post-hackathon plan (2026-08-03)

The hackathon is over (did not place). The ongoing TxLINE data access
is the open opportunity — a season of real matches to prove the
primitive on, not just a one-off tournament. This section records the
plan so it isn't relitigated each session.

**Identity decision: run the betting-app path as proof-of-primitive,
hold on the infrastructure/operator push.** *(Superseded 2026-08-24 by
the settlement-infrastructure decision in Strategic direction.)* The
data runway (Int'l
Friendlies → MLS 50% → full Premier League Aug 21) makes the demo path
viable for months. A working demo with real users is a stronger pitch
to operators than a devnet-only one. Let operator interest pull, don't
push cold.

**The keystone: one real market settled end-to-end on a live match.**
No real match has gone delegate → bet → settle → prove with real
(non-seeded) positions on a live fixture. The roadmap has said this
verbatim under "things that don't scale." The data access unblocks it.

Ordered work:

1. **Capture the first in-window fixture** (Sept 23, first covered
   Friendly: Azerbaijan vs Tajikistan, fixtureId 18272873). Run
   `scripts/capture-replayable-fixture.ts` the day it finishes to grab
   a known-good fixture + seq + statKey into `PAST_FIXTURES`, so the
   replay demo is never dead on a stale ID again.
2. **First real live run.** Run the agent in `live --live-tx` on a live
   covered match; get one market to settle from a real TxLINE proof with
   a real position. This is the single most useful artifact for any next
   step.
3. **Expand predicate coverage** (deferred from the hackathon sprint):
   `next_goal_within` and `card_shown` are scaffolded in the strategy
   but inactive. `next_goal_within` is a time-windowed predicate (settles
   mid-match when a goal is scored or the window expires), structurally
   different from the over/under predicates that settle at match end —
   it needs a settle-on-event path, not just settle-on-match-end. Build
   it against live matches over the season while the borsh/proof schlep
   is fresh. Each new predicate that settles from a verified proof
   extends the moat.
4. **Hold on operator onboarding docs** until an operator asks.
   OPERATORS.md is solid; the missing piece is a second party actually
   using it, not more documentation. Demand-pulled, not speculative
   (CLAUDE.md → "audit before adding").
5. **Hold on mainnet** (hard rule — legal review first). Devnet data
   access is sufficient to keep developing and demonstrating.

**Soonest covered match (as of Aug 3):** Sept 23, 2026 (Azerbaijan vs
Tajikistan, fixtureId 18272873). **Superseded 2026-08-13:** free/devnet
TxLINE includes MLS (competitionId 33) from Aug 15 and EPL fixtures
(competitionId 8) from Aug 21 — see Current state 2026-08-13. The Aug 3
belief that free tier was Friendlies-only used the wrong MLS competition
ID (1480).

## Previous state (2026-07-28)

**Pyth price oracle — the "oracle-agnostic" claim is now demonstrated live.**
A third program, `pyth_validator`
(`73co8qb1DPiQP9zphReVNdsUPsHJZ5EoD3RpfKWUoQQG`, deployed via
`scripts/deploy.sh`), verifies a guardian-signed Pyth PriceUpdateV2 account
(owner, discriminator, feed id, `[closes_at, closes_at + max_staleness]`
window, threshold) and returns a bool over CPI — the exact `SettlementOracle`
contract. The market program now accepts `price_above` (kind 4). The agent
gained a `price` mode (`npx tsx apps/agent/src/index.ts price --live-tx
--interval=N`) that creates interval SOL/USD markets from free Hermes data
and settles them through the identical resolve → settle_from_proof →
attest bundle. End-to-end on devnet: market
`FEG8wYtZkGJUVTbWEKoJkpQ5XFNSQTMA7bz9FmGFFwDb` (sol_above:74 @ 19:45 UTC)
joined 0.005 YES
(`3C5MFYM3pJCyQb5RbpLnBQatvFiNY6vymL7gCMV2g9uVjvUF6727REEbYWsbKdZ7UjpafRkcpX9DfoozWDvRZu3a`),
settled YES via validator CPI
(`4TQfzkhS6ydo9pLd1iMMocjxMBRg49dpQWCPgx5hCEZsSuQUYYAbH2xv4b4JfjxCYbEEG2v6x5KuQT98LLMMa5na`,
logs show `validate_price price=7411500000 threshold=7400000000 -> true`),
claimed + bond refunded
(`5N9pRn55rw2WZaTHR3XkRPcdhHEsh98FQ7Fsw5pHXKwJwW6LbvGHSjroAWdXrKBWs2v2DHmiShmp3XGhTsL44b6S`).
Receipt `merkle_root` carries a digest of the verified observation (no
Merkle root exists for price oracles — digest semantics documented in
OPERATORS.md). Web UI: price markets are bettable without fixtures (they
resolve against a price window, not a match), and render
`Price above $X on SOL/USD`. PM2 config adds `stoppage-price` for the VPS.
npm `overrides` pins jito-ts's bundled web3.js to 1.98.4 (its old chain
breaks ESM module loading on Node 24); the keeper loads the receiver CJS
entry explicitly (`createRequire`) because pyth's ESM entry imports a
jito-ts deep path without an extension.

**Proof board root cause fixed.** The degraded board (2 players / 1
market) was a `dataSize` filter mismatch: the oracle-agnostic pivot added
the 32-byte `oracle` field (139 → 171 bytes), and the 14 legacy pre-pivot
markets were silently dropped from scans. The board now scans both
layouts (`upgradeLegacyMarketData` normalizes legacy buffers; parseMarket
stays single), retries with backoff, falls back Shyft → Helius → public
RPC, variants return `degraded: true` instead of partial data. Verified
locally against devnet: 15 markets / 5 players / 6 verified.

**Toolchain reinstall.** The Solana CLI install dir had been wiped;
Agave CLI 2.3.0 was reinstalled (matches DEVELOPMENT.md pin) and the
rustup `solana` toolchain link was repointed at platform-tools v1.48
(rustc 1.84, consistent with the Cargo.lock pins).

## Previous state (2026-07-24)

**Strategic pivot: settlement primitive for operators.** The product is no
longer positioned as a betting app; it's a proof-gated settlement
infrastructure where operators bring their markets and their own oracles.
World Cup data access ended July 19; the creative monopoly is the first
settlement primitive where fund release is cryptographically gated on an
on-chain proof verification. The /operators page, OPERATORS.md, and
OPERATOR_PITCH.md now lead with this positioning.

- **Oracle-agnostic settlement deployed on devnet.** Settlement program
  accepts any validator program via remaining_accounts[0], with anchor
  accounts in remaining_accounts[1..]. No hardcoded TxLINE program IDs or
  account owners on the contract. Market program stores `oracle: Pubkey`
  on the Market account at creation and cross-checks the resolution
  receipt's `validator_program` against it in `settle_from_proof` — a
  market cannot be settled by a foreign proof. Resolution struct now carries
  validator_program; MarketResolved event carries it too. Added
  `ResolutionOracleMismatch` error.
- **SDK oracle adapter layer.** `packages/sdk/src/oracle.ts` exports
  `txlineOracle` (reference, prepends the 8-byte validate_stat
  discriminator) and `genericOracle` (custom validator, caller supplies
  complete instruction data). `SettlementOracle` interface and
  `buildResolveMarketIxFromOracle` are the operator integration surface.
  `DEFAULT_ORACLE` (TxLINE devnet program id) used by the web app, agent,
  and demo scripts.
- **All call sites updated.** Agent loop, web useMarketActions, and both
  demo scripts pass `oracle: DEFAULT_ORACLE` to buildCreateMarketIx and
  use the new oracle-agnostic buildResolveMarketIx signature
  (validatorProgram + validatorAccounts array + complete validatorIxData).
  buildValidateStatData renamed internally; buildTxlineValidateStatData
  is the public builder (discriminator + args, complete).
- **Operator docs created.** `docs/OPERATORS.md` (integration guide) and
  `docs/OPERATOR_PITCH.md` (one-pager) document the settlement primitive
  positioning, code examples for both TxLINE and custom oracles, and
  current limitations.
- **TypeScript typecheck green.** `npm run typecheck` passes.
- **Anchor build green.** `npm run anchor:build` passes locally; the
  Solana Rust toolchain is installed and working.
- **Both programs have stable devnet IDs.** Market:
  `92TmrM6wKEUWnnH9QAo7VNjzHhTFeAxz8MB7v2wQzjLG`, settlement:
  `5vCo4bXgUJrDiYLs8Lg4s5CGp1D9CBCBr5WsKCUnkLcF`.
  Upgrade authority: `********************************************`.
- **ProtocolConfig initialized on devnet** (fee_bps=25, 0.25%).
  Config PDA: `6zVA5T6ioGfCmPV76bz4mTDUpQSJDAA4zUUMs9PXf9EC`,
  treasury PDA: `5D1G4vg2yPQxZrAFwXb2sR1QLJTjFWSPjUt9d8eSJAxs`.
- **Public devnet deployment live.** Web app:
  `https://stoppage.sportwarren.com` (Vercel, auto-deploys on push to
  main). Autonomous keeper runs as PM2 process `stoppage-agent` on the
  VPS `nuncio-vultr`, connected to live TxLINE SSE.
- **M1 (session-key delegation) and M2 (market vault) contract logic
  code-complete**, M2 program test suite passes against local validator
  (17 passing, 1 pending). M3 on-chain CPI verified against TxLINE
  fixture 17952170 pre-pivot (devnet tx
  `En879uAi8pGPoUDs6tAhvG6hFLAqMg4XHBXHQrYLpUAoGwkqxFAi3ZHUY6gb8mDN8VNMXgQ5TJYwNeU2C2x8hm1`).
- **TxLINE free-tier subscription** active on devnet; World Cup access
  ended July 19. Mainnet service levels 1 (60s delay) and 12 (real-time)
  available for World Cup & International Friendlies only.

**Remaining before operator-ready:**

1. **Operator pilot.** Find one prediction-market protocol or fantasy
   platform to integrate with a custom validator. The milestone is one real
   operator settling one real market through their own validator, not
   fifty seeded devnet markets.
2. **Mainnet deployment.** Requires legal review (see README compliance
   note) before any funds move to mainnet.
3. **Operator onboarding expansion.** Flesh out `docs/OPERATORS.md` with a
   full integration guide: validator requirements, account layout,
   testing checklist, example validator program.
- **Both programs have stable devnet IDs.** Market:
  `92TmrM6wKEUWnnH9QAo7VNjzHhTFeAxz8MB7v2wQzjLG`, settlement:
  `5vCo4bXgUJrDiYLs8Lg4s5CGp1D9CBCBr5WsKCUnkLcF`. Upgrade authority:
  `G33naaudTAyEWFnfLET51aWGNLry5BwUtZt6KwcniFoj`.
- **Settlement proof-receipt upgrade confirmed on devnet.** Deployment tx:
  `39yH8bz6SJbTTqGMfshKqeeYFUFMJYBRdJkpJXjwEr5LFamsf6GmsLNrp2DW6AMDBRrPuSMwSxQFupqS8bARSYjd`.
  Latest redeploy to match the current SDK/IDL landed in slot `477127963`
  with tx `MX6Mtwtp7aANQHhEE6DpBdX4wyaJXAJMoraKSKfuqKtsTyHaDNVywzfJeyiomBsDrWcQoCv67kSZeBeMu1x1ohB`.
- **Matching market upgrade confirmed on devnet.** The devnet program account
  reports a later deployment slot (`477002674`) than the settlement program
  (`477000686`), under the expected upgrade authority, with the extended
  program-data account required by `settle_from_proof`.
  Latest redeploy landed in slot `477128144` with tx
  `RZpxvUuiy1UHSVzzdNTF3acxbDHmDrBS9g67FNaVB5T2pbe8pxeFibCAF9pYURkMHZ7J3WkzpzKG2hRpXkYfjFt`.
- **ProtocolConfig initialized on devnet** (fee_bps=25, 0.25%).
  Config PDA: `6zVA5T6ioGfCmPV76bz4mTDUpQSJDAA4zUUMs9PXf9EC`, treasury
  PDA: `5D1G4vg2yPQxZrAFwXb2sR1QLJTjFWSPjUt9d8eSJAxs`.
- **M3 on-chain CPI verified on devnet.** The settlement program's
  `resolve_market` instruction CPIs into TxLINE's `validate_stat` and
  the proof verifies on-chain. Verified with fixture 17952170, seq 941,
  statKey 1002: fixture-level validation passes, stage-1 stat proof
  passes, predicate evaluates to `true`, return data `AQ==` (0x01).
  Devnet tx
  `En879uAi8pGPoUDs6tAhvG6hFLAqMg4XHBXHQrYLpUAoGwkqxFAi3ZHUY6gb8mDN8VNMXgQ5TJYwNeU2C2x8hm1`.
  The settlement program reads the bool return, emits `MarketResolved`
  with the full proof (statement, merkle root, outcome, resolver,
  timestamp), and returns the data to the caller.
- **M1 + M2 contract logic is code-complete and the M2 program test
  suite passes against a local validator (17 passing, 1 pending).** The
  market program implements 12 instructions across session-key
  delegation, market lifecycle, and protocol economics. The settlement
  program's `resolve_market` instruction performs real on-chain CPI
  into TxLINE `validate_stat`, reads the boolean return, and emits a
  proof-carrying `MarketResolved` event.
- **M4 UI is built and redesigned around the live match instrument**:
  home now puts a live TxLINE-backed match snapshot and actionable market
  above the mobile fold; market detail is a continuous match -> stake ->
  receipt flow with session-key timing feedback; market list separates
  local "My form" from the public board. HeliusMonitor hook wires live
  updates into the store. Blinks GET/POST return real market metadata and
  a real unsigned join transaction.
- **@stoppage/txline package complete**: TxLINE API client with auth,
  SSE streaming, historical scores, fixture list, validation proofs,
  and event normalizer. Devnet free-tier subscription refreshed and
  activated with the deployer wallet. Current subscription tx:
  `5spVf6ZmpArg2qwWfLkQGhhxQffUqBpUMtjXjryKpM728gGtRYMUxpm67vjYUKpW14cAE8N1p4KUC9msjArdgwKX`.
  Credentials are stored only in ignored local env/credential files.
- **TxLINE data is now visible in the product surface**: `/api/fixtures`
  powers the home match board, `/api/fixtures/[fixture]/score` exposes
  score/corner/card snapshots, and the local dev server verified both
  endpoints against activated devnet TxLINE credentials.
- **Public proof board route added**: `/api/board` derives a public
  leaderboard from settled/void on-chain positions and market accounts,
  using `SHYFT_API_KEY` server-side when available with public devnet RPC
  fallback. Devnet demo market
  `ABwKxVtpjUDSchiXQca3dieEurXaXaVN5ZsiiYwDHFLj` anchors the board:
  YES/NO positions created, settled from TxLINE proof tx
  `3mgA3vpM5oXZTQb9KDuXkqYujTocx7dpuJg7SgPEcBgVZF7DVqwFcxg8e3FFZ3BoagzDzHT67d3GhhnWzEGzXybD`,
  and winning claim tx
  `3vwzwCH7XsSRKtKs9P65SpxzD27Ha7ZRPKH696YYu6yoo8DFfGprapYmCDrWd9ndRyncmYc9mUHfsgmLbab4nkYx`.
  Additional seeded devnet proof markets bring the deployed board to
  5 players, 3 verified markets, and 3 attestations.
- **Autonomous agent (apps/agent) complete**: connects to TxLINE (live
  SSE or historical replay), normalizes events, creates/settles markets
  on-chain. Fetches TxLINE Merkle proofs before settlement, builds
  `validate_stat` instruction data, includes `resolve_market` (CPI) +
  `settle_from_proof` + `attest_verification` in a single transaction with
  1.4M compute budget. Dry-run replay against the France vs Spain
  semi-final now constructs the proof-gated resolution path for the
  supported total goals and total corners templates; templates without a
  deterministic TxLINE stat-proof mapping are left inactive.
- **Public devnet deployment live.** Web app (frontend):
  `https://stoppage.sportwarren.com`, served by Vercel (auto-deploys from
  `git push` to `main`). `/api/fixtures` returns TxLINE fixture data
  publicly. The autonomous keeper runs as PM2 process `stoppage-agent` on
  the VPS `nuncio-vultr`, using a dedicated funded
  devnet wallet, and is connected to live TxLINE SSE with `--live-tx`. The
  agent exposes an internal HTTP API on port 18766 that Vercel serverless
  functions reach over the public internet.
- **Viral mechanics complete**: ShareBar component (tweet generation,
  Blink URL copy, direct link copy), referral tracking via URL params
  + localStorage, tweet generation with market odds + pool size.
- **Retention features complete**: StatsPanel now clearly represents local
  device history as "My form" (W/L record, PnL, streaks), PositionHistory
  (last 10 settled bets), MatchCalendar (upcoming fixtures from TxLINE),
  public ProofBoard, and history slice with localStorage persistence.
- **User delight features complete**: bounded event-driven signal-grid
  animation, visual odds bar (proportional YES/NO bar with transitions),
  LIVE pulse indicator on open markets, mobile-responsive layouts,
  polished proof panel.
- **Navigation depth pass complete**: persistent instrument nav shared across
  the match desk, market tape, and focused market views; route transitions
  are short, state-preserving, and keep the live instrument context intact.
- **Frictionless/delight pass complete**: the "no popup" promise now holds
  across tabs — the session keypair persists in `localStorage` and the hook
  resumes a live on-chain `SessionGrant` with zero popups. Onboarding
  collapses from three popups to two by bundling delegation with the first
  wallet-signed bet (opt-in checkbox on the slip). Two distinct opt-outs:
  **Pause** (disable one-tap locally, no popup, reversible) and **End
  session** (on-chain `revoke_session_key`, self-exclude — rule 9). The
  0.1 SOL session fund transfer is disclosed inline on both the bet-slip
  opt-in and the homepage step-3 prompt; the suggested `max_total_stake`
  cap (rule 9) is surfaced as a real nudge with an explicit "No limit"
  opt-out pill, not a silent default. Pause keeps the keypair persisted
  so `revoke` remains reachable from the paused state — the self-exclude
  path is no longer orphaned when one-tap is paused (the previous
  behavior locked the grant's rent until the 6h expiry). `revoke` closes
  the grant and refunds **rent**; the 0.1 SOL `fund_lamports` lives in
  the session keypair's System Program account and is not swept back
  (rule 4 — the market program cannot debit it); a client-side sweep
  signed by the session key is a follow-up, trivial on devnet.
  Bet-slip errors
  moved inline with Retry; claim carries an honest "owner-signed" note
  (the deployed program has no session-claim instruction and the toolchain
  is pinned). Live feed replaces polling for the moments that matter —
  Helius account events push the affected market into the store
  immediately so settlement and odds appear without the 12s poll, and the
  monitor now runs on the market detail page too. The fake "Live data
  connected" text is now a real feed-state badge (Live / Polling / Offline)
  in both the nav and the market detail header. Open-positions banner on
  home and `/markets`; first-fetch skeletons on the tape and the hero
  instrument (replacing ambiguous "no markets" copy during load); match
  sounds get a persisted mute toggle in the nav.
- **Onboarding and system-actor pass complete**: the match desk now leads
  first-time users through wallet -> scoped Fast Session -> first market read.
  Matchkeeper is exposed as the constrained autonomous system actor, with live
  activity plus explicit proof and authority boundaries in the UI.
- **Instrument depth pass complete**: the Fast Session envelope is visible
  before activation, Matchkeeper shows a derived event sequence, focused
  markets retain their proof path, and the tape is filterable/grouped by match.
- **Match control room complete**: `/match` brings the live fixture feed,
  owned positions, fixture-scoped reads, Matchkeeper state, and proof path into
  one operational view. The match desk remains the fast entry surface.
- **Operational confidence pass complete**: market windows now show lifecycle
  state/countdown, proof panels link to the devnet market account, and an open
  position can return directly to Match context.
- **Canonical Matchkeeper activity stream complete**: shared `MatchEvent`
  contract, append-only PM2 keeper ledger, read-only web mount, bounded
  `/api/match-events`, and Explorer-linked real activity in `/match`.
- **Canonical match identity + user activity complete**: fixture API emits the
  same `matchId` used by the agent and market predicates; confirmed local wallet
  positions persist as signature-backed personal activity, distinct from the
  public Matchkeeper ledger.
- **DRY audit complete**: PREDICATE_LABEL consolidated to SDK, SOL
  formatter consolidated to lib/format.ts, loadCredentials consolidated
  to packages/txline/src/credentials.ts.
- **Verifiable quant market-maker layer implemented**: `packages/quant`
  delivers a deterministic, seeded Monte Carlo fair-value engine plus
  confidence-interval market-maker quoting. The model is open-source,
  versioned, and reproducible — the "no black box" keystone.
- **On-chain pricing attestation wired**: `programs/market` stores
  `PricingReceipt` accounts with snapshot hash, model version, fair value,
  bid/ask, agent signature, and timestamp. SDK parses receipts and builds
  `attest_pricing` / `verify_pricing` instructions.
- **Agent publishes verifiable quotes**: `apps/agent` re-prices open markets
  on every TxLINE tick, streams `quote_updated` facts, and attests pricing
  on-chain. The placeholder signature was replaced with a real Ed25519
  signature over the quote fields.
- **Web UI surfaces the no-black-box loop**: `PricingReceiptPanel`
  displays the anchored snapshot hash and model version; the
  "Verify this price" button re-hashes the snapshot, re-runs the open model,
  and confirms the attested fair value reproduces.
- **Tier 1 contract evolution applied** (pre-deploy design review):
  - Protocol fee (25bps default, capped at 5%) skimmed on claim to a
    treasury PDA — investor story.
  - Cumulative spend cap on SessionGrant = loss limit (rule 9) — the
    responsible-design differentiator. UI surfaces it as a feature.
  - Market creation bond (0.01 SOL, refundable on settle/void) — spam
    filter.
  - Settlement event carries the full proof — "proof is the product"
    made literal in the contract.
  - `void_market` (permissionless after grace period) + `attest_verification`
    (permissionless validation counter) — judge-visible.
- Remaining before submission: record the M1 acceptance capture (delegate ->
  close wallet -> ping -> no-popup clip), record the deployed app + TxLINE
  fixture/API walkthrough, record the new "Verify this price" quant flow,
  publish the demo video, confirm the public GitHub repository visibility,
  and complete the submission writeup/feedback.
- **UI/UX consistency pass complete**: the home page's signal-detection
  logic (score-diff → goal/card/corner → `signalVersion` /
  `lastSignalType`) is extracted into a shared `useMatchSignals` hook and
  `MomentAlert` component in `apps/web/lib/match` + `apps/web/components`,
  and now drives event drama across every page that shows a live match.
  `/match` gets real signals into `MatchPulse`, the moment-flash overlay,
  and a compact `LiveInstrument` scoreboard. `/markets` renders odds via
  `OddsNumber` + `OddsSparkline`, flashes rows on odds/pool delta, shows
  live context in match-group headings, and drops the manual "Refresh"
  button. `/markets/[market]` picks up live signals + event flashes.
  `/positions` `OpenPositionCard` uses `OddsNumber` + `OddsSparkline` so
  potential returns feel alive. `/calibration` subscribes to
  `/api/quotes/stream` instead of fetching once, with a flash on fair-value
  update. Also fixed a client-bundle leak where importing `GamePhase` from
  `@stoppage/txline` dragged the node-only `fs` module into the browser —
  `lib/match/fixtures.ts` now uses literal `"FIRST_HALF"` / `"SECOND_HALF"`
  strings. `npm run build` + `npm run check:ids` green.

## Milestones

Ordered by the demo-video dependency chain, not by ease. Each has an
acceptance test; a milestone without its acceptance test passing on
devnet is not done.

### M1 — Session-key delegation, end to end (target: Jul 15)
The differentiator. Built first because the demo lives or dies on it.
- [x] `SessionGrant` account + instructions in `programs/market`:
      `delegate_session_key` (owner signs once; scoped by program
      allowlist, per-market stake cap, **cumulative spend cap = loss
      limit** (rule 9), expiry, fund-lamport transfer), `revoke_session_key`
      (self-exclude path), `session_ping` (verifies grant active).
- [x] SDK `buildDelegateSessionKeyIx` / `buildRevokeSessionKeyIx` /
      `buildSessionPingIx` + `signWithSessionKey` implemented for real
      (rule 5 — signs with the local keypair, never the wallet adapter).
- [x] Fund flow: delegate tx transfers `fund_lamports` owner→session key
      (covers stake capital + tx fees). Refund/sweep of leftover balance
      on revoke is a follow-up; on devnet trivial.
- [x] UI surfaces the loss limit, auto-expiry, and self-exclusion as
      features (responsible design is the differentiator, not a footnote).
- [x] Devnet deploy via `scripts/deploy.sh`.
- [x] **Acceptance:** on devnet, from the web app: one wallet popup to
      delegate, then a transaction lands signed by the session key with
      the wallet extension closed. Verified on devnet — ping tx
      `WXAVMXhtzZmmTCGwAZ6EbeyHGPFFRwcFLhdsYjpJUjv7UXKF4JfCQRtygEbm6wgmjsCtsyzcrZ8MVvMFkfXumni`,
      session key `HAj2QPdJ5pPX3TLMp8saGo2bMXSjYGqozHmcdLSXceEz` as sole
      signer/fee-payer, owner wallet not a signer. Screen capture pending.

### M2 — Market vault: create → join → claim (target: Jul 17)
- [x] `Market` account (market PDA IS the vault — no separate vault
      account), `create_market(kind, match_id, team, param, closes_at)`
      with refundable creation bond (0.01 SOL spam filter).
- [x] `join_via_wallet` and `join_via_session_key` — the latter enforces
      grant validation (not revoked, not expired, owner match, program
      allowlist, **cumulative spend cap** (rule 9), per-market cap) and
      increments `staked_so_far`. Position PDA per (market, owner).
- [x] `claim()` gated on settled/void status; **direct lamport transfers**
      (rule 4); pro-rata payout to winners; protocol fee skimmed to
      treasury PDA; void = full refund, no fee.
- [x] `settle_from_proof` (permissionless and requires a TxLINE-verified
      settlement receipt), `void_market` (permissionless after closes_at +
      1h grace), `claim_bond` (creator
      refund), `attest_verification` (permissionless validation counter).
- [x] SDK instruction builders for all 12 market instructions; `getMarket`
      fetches + parses on-chain account; `impliedProbability` derives
      odds from vault balances.
- [x] Program tests covering: payout math, double-claim, claim-before-
      settle, join-after-close, session-key join with expired/revoked
      grant, cumulative-spend-cap breach, side-mismatch guard — written
      in `tests/market.ts` (17 passing, 1 pending: the void refund path,
      needs a clock-warp harness).
- [x] Blinks POST returns a real unsigned join transaction.
- [x] **Acceptance:** two wallets join opposite sides on devnet; market is
  settled from a TxLINE proof receipt; winner claims; vault drains to zero;
  loser's claim fails cleanly. **Met 2026-08-24 on the EPL keystone
  `F1qU5vZ6ssoK3t8hJzoKcnXuGBEjKrm4G3JQbfN97QEj`** — settled NO from a
  TxLINE proof (tx `ccFfZDHL…`, Aug 21 21:02 UTC), winner claimed
  +0.01995 gross (25 bps fee to treasury), loser claim zeroed cleanly,
  vault drained to rent-exempt minimum. Full record: "EPL keystone
  settled + claimed" section above.

### M3 — TxLINE settlement (target: Jul 19)
The bounty's core ask. Highest external risk — de-risk the unknowns
during M1/M2.
- [x] TxLINE SSE ingestion → normalized event stream (`@stoppage/txline`).
- [x] Predicate evaluator for the launch templates — in
      `apps/agent/src/strategy.ts`. The proof-gated keeper activates only
      `corners_over` and `total_goals_over`; `next_goal_within` and
      `card_shown` remain available as future templates until their TxLINE
      proof mappings are defined.
- [x] Autonomous agent: connects to TxLINE SSE (live or replay),
      creates markets on match start, settles on match events, fetches
      Merkle proofs from TxLINE before settlement, attests verification
      on-chain.
- [x] Agent-side validation: `fetchStatValidation` fetches Merkle proofs
      from TxLINE; agent includes `attest_verification` in the settle tx.
- [x] On-chain CPI into `validate_stat` — **verified on devnet.** The
      settlement program's `resolve_market` instruction CPIs into
      TxLINE's `validate_stat`, reads the boolean return, and emits
      `MarketResolved` with the full proof. The SDK's
      `buildResolveMarketIx` + `buildValidateStatData` handle the borsh
      encoding for all TxLINE types (ScoreStat, StatTerm, ProofNode,
      TraderPredicate, Comparison, BinaryExpression, Option). The agent
      includes `resolve_market` + `settle_from_proof` + `attest_verification`
      in a single transaction with 1.4M compute budget. Devnet
      verification: fixture 17952170, seq 941, statKey 1002 — predicate
      evaluates to `true`, return data `AQ==` (0x01). Devnet tx
      `En879uAi8pGPoUDs6tAhvG6hFLAqMg4XHBXHQrYLpUAoGwkqxFAi3ZHUY6gb8mDN8VNMXgQ5TJYwNeU2C2x8hm1`.
- **Acceptance:** a market settles from a replayed TxLINE event with
  the Merkle proof fetched and verified on-chain via CPI into
  `validate_stat` (agent logs proof node count + value + CPI result),
  and `attest_verification` marks the market as verified on-chain.
  CPI verified on devnet with a known-good fixture. Live agent replay
  against the FRA-SPA fixture requires a rate-limit-free RPC (Helius)
  and the market-program upgrade confirmation for reliable transaction
  landing.

### M4 — Verifiable Resolution UI + market surfaces (target: Jul 19)
- [x] Market list (live + settled) and market detail page; positions and
      claim button; odds/implied probability derived from vault balances.
- [x] Resolution proof panel: `ProofPanel` component shows raw statement,
      Merkle root, outcome, resolver, timestamp, and has a "verify proof
      locally" button that runs client-side Merkle verification via
      `verifyProofLocally` from the SDK. Integrated into the market detail
      page.
- [x] HeliusMonitor wired: settlement/join events update the store live.
- [x] Product surface redesigned around mobile-first direct action:
      live match snapshot above the fold, visible session status, direct
      YES/NO action cells, compact proof language, and measured execution
      receipt for session-key bets.
- [x] Score snapshot route added for fixture-level live scoreboard stats
      using TxLINE score data.
- **Acceptance:** a judge can open a settled market and verify the proof
  themselves without reading code.

### M5 — Blinks + leaderboard + polish (target: Jul 19)
- [x] Blinks GET/POST complete with real market metadata; returns a real
      unsigned join transaction. Unfurl in a wallet-enabled X client
      against devnet still pending (needs the public remote + devnet
      markets).
- [x] Viral mechanics: ShareBar (tweet generation, Blink URL copy, link
      copy), referral tracking via URL params + localStorage.
- [x] Retention: StatsPanel (W/L, PnL, streaks), PositionHistory,
      MatchCalendar (TxLINE fixtures), ProofBoard, history slice with
      localStorage.
- [x] Mobile-width pass; responsive layouts on all pages.
- [x] Visual odds bar, LIVE pulse indicator, polished proof panel.
- [x] Server-side `SHYFT_API_KEY` wired locally and verified against Shyft
      devnet RPC health; free-plan indexed account scans fall back to
      public devnet RPC.

### M6 — Submission (complete by: July 19, 2026 23:59 UTC)
- [ ] Demo video: cold open on the no-popup bet (M1 clip), then settle →
      proof verification → claim. Under 3 minutes.
- [x] Submission writeup: architecture, what's verifiable and how, honest
      limitations section.
- [ ] README quickstart re-tested on a clean clone.
- [x] Judge-accessible deployed web app:
      `https://stoppage.sportwarren.com`.
- [x] Push repo to remote GitHub (`sneldao/stoppage`).
- [x] Confirm GitHub repository visibility is public from an incognito/non-owner
      session.
- [x] Public app icon for Blinks is present and referenced
      (`/icon-512x512.png`, 512x512 PNG).

## M7 — Agent observability (wired; landing verified 2026-08-11)

SigNoz / OpenTelemetry for the Matchkeeper keeper. See
[OBSERVABILITY.md](./OBSERVABILITY.md).

2026-08-11: first confirmed end-to-end landing (OTLP probe span queried
in ClickHouse), then real agent spans (`attest.ensure_config`,
`attest.event_fetch`, service `stoppage-agent`) after two real bugs
were found and fixed: (1) the attestation keeper had NO span
instrumentation — added `withSpan` around config/event/create/settle
plus `recordAction` counters; (2) one-shot modes (attest, replay) exited
inside the BatchSpanProcessor's 5s window before flushing — added
`shutdownTelemetry()`, called at the end of attest mode. Empty tables
since Aug 3 were absence of traffic (an idle live agent emits nothing —
BatchSpanProcessor has no ended spans and the metric reader skips empty
collections), not a pipeline failure; WC-era spans were dropped by the
default 15-day retention TTL. Open hygiene items: ingester publicly
reachable on 0.0.0.0:4317-4318 (restrict to localhost + ssh tunnel);
raise retention if demo history matters.

- [x] OTel SDK + structured JSON logger in `apps/agent/src/telemetry/`
- [x] Spans around `handleEvent`, `executeAction`, proof fetch, tx submit
- [x] Counters: actions, txline events, proof fetch outcomes
- [x] SigNoz on VPS (Foundry, UI `:9090`, OTLP `:4318`) — `./scripts/install-signoz-vps.sh`
- [x] VPS PM2 env wired (`OTEL_EXPORTER_OTLP_ENDPOINT` in `.env.agent`)
- [x] SigNoz dashboards (match ops, settlement reliability)
- [x] Alerts: settlement failure, SSE gap, proof timeout

## Icebox (explicitly not now)

Recorded so they stop tempting us mid-sprint (see CLAUDE.md → Scope
discipline): Delphi Agent Arena (Gensyn trading competition, assessed
2026-08-10 — wrong chain, wrong role, window collides with the
attestation keystone; revisit only if a future edition is
settlement-infrastructure-shaped), Telegraph Hackathon (intelligence
marketplace, assessed 2026-08-14 — wrong role: miner/eval wrapper or
consumer of their sports APIs, not settlement infrastructure; Track 1/2
Aug 17–31 collides with the MLS keystone and EPL start; Track 3 opens
after the keystone and requires Telegraph miners not TxLINE proofs;
revisit only if a later season is settlement-infrastructure-shaped),
SPL-token stakes, AMM/LMSR pricing
(vault-ratio odds are
enough for the demo), mainnet anything (legal review first — see README
compliance note), mobile app, ELO/agent-vs-agent markets, market
creation UI for arbitrary predicates (launch templates are hardcoded),
multi-oracle aggregation, AG Grid for position history / market tape /
proof board (sortable tables — `@tanstack/react-table` alternative if
bundle size matters), TypeSafe Jev in the agent loop (fixture triage /
template narrowing — the web live-reads layer shipped 2026-09-20, see
Strategic direction; agent-side stays out: revisit only as a non-gating
signal alongside deterministic rules, never in the settle path;
determinism is the differentiator), model-assisted market suggestions via
sampled distributions (the /tactics execution-sampling pattern — a model
returns an outcome distribution and the product samples from it, so
displayed odds are honest by construction; revisit only if a
probabilistic surface earns a place alongside deterministic settlement),
Rive interactive animation (CLI/RML
spike approved for the SettlementMoment celebrate trigger — free during
the technical preview, agent-authored, no account; ship gated on spike
quality AND Cadet ($9/mo) to remove the free-plan splash screen;
production integration stays out until post-Oct 1), per-desk market
filtering (`?desk=` param or a `/desks` index — revisit only if a second
operator's tape volume makes "which markets are whose" a real question).

## Risk register

| Risk | Impact | Mitigation |
|---|---|---|
| TxLINE docs/devnet access unclear | Blocks M3 | Ask in TxLINEChat during M1; mock-oracle fallback behind same interface |
| Submission deadline earlier than assumed | Compresses M4–M6 | Confirm deadline this week |
| Session-key scope too ambitious (full on-chain allowlist) | Delays M1 | Minimum viable grant: expiry + stake cap + market-program-only; tighten later |
| Devnet flakiness during recording | Demo risk | Record M1/M3 acceptance clips as they pass, not at the end |
