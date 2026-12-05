# Hackathons

Fit notes and build plans for hackathon tracks Stoppage could enter.
Active prep lives in [ROADMAP.md](./ROADMAP.md); observability setup in
[OBSERVABILITY.md](./OBSERVABILITY.md).

---

## 1. KeeperHub — The Last Mile Hackathon (Jul–Aug 2026)

### Overview

**KeeperHub** is the execution and reliability layer for AI agents operating onchain. The hackathon is about building agents that actually execute onchain — not just decide.

**Timeline (UTC+2):**

| Date | Event |
|---|---|
| Jul 27, 12:00 | Hackathon opens |
| Jul 27 – Aug 13 | Build phase (~2.5 weeks, weekly office hours) |
| Aug 13, 12:00 | Submission deadline |
| Aug 13–20 | Judging |
| Aug 20 | Winners announced |

**Prizes:** $5,000 in cash (1st: $2,000, 2nd: $1,200, 3rd: $800) + $1,000 in bounties (Best Onboarding UX Improvement).

### Requirement

Every project **must** use KeeperHub as its onchain execution layer. The KeeperHub stack includes:

- **MCP server / CLI** — agent discovers and calls KeeperHub's execution capabilities natively
- **x402 / MPP** — pay-per-execution over HTTP, settled onchain; or autonomous payments via Tempo and Stripe
- **Smart Gas Estimation** — adaptive gas pricing with exponential backoff
- **Private routing** — MEV protection via non-public submission paths
- **Audit trail** — every action logged: trigger, simulation, submitted tx, gas used, outcome, timestamp
- **Gas sponsorship** — available on mainnet Ethereum

### Judging Criteria

| Criterion | Weight |
|---|---|
| Does it execute onchain via KeeperHub? (working transactions, not mockups) | Heavy |
| Use of KeeperHub surfaces (MCP, CLI, x402, MPP, workflow builder, audit trail) | Heavy |
| Reliability and observability (retries, gas handling, audit trail) | Medium |
| Originality and real-world usefulness | Medium |
| Integration quality and developer experience | Medium |

### Stoppage's Fit

Stoppage is a Solana-native in-play sports micro-market protocol. KeeperHub is an EVM execution layer — so integration requires bridging or adapting execution paths rather than a drop-in replacement.

| Criterion | Stoppage's Position |
|---|---|
| **Executes onchain via KeeperHub** | Not yet — currently uses Solana `@solana/web3.js` for all tx. KeeperHub would handle **x402 payment flows** (market entry fees, premium data access) or **cross-chain settlement attestation** |
| **KeeperHub surfaces used** | Potential: x402 for paid market entry, MCP for agent orchestration, audit trail for Matchkeeper's pricing attestations |
| **Reliability** | Agent already has retry logic, compute budget management (1.4M CU), and devnet rate-limit handling. KeeperHub's smart gas + private routing would improve mainnet readiness |
| **Real-world usefulness** | In-play sports micro-markets are a massive market. Session-key delegated betting + proof-gated TxLINE settlement are genuine differentiators |
| **Integration quality** | Clean SDK → agent → web modularity. KeeperHub would slot naturally into `apps/agent/src/loop.ts` as an execution rail alongside direct Solana tx |

**Best angle for this hackathon:** Stoppage's Matchkeeper agent watches TxLINE events and creates/settles markets. Adding KeeperHub gives it a **cross-chain payment and execution rail**: market entry fees paid via x402, settlement attestations logged through KeeperHub's audit trail, and the agent's decision history visible on x402scan.com. The agent thinks (TxLINE → strategy), KeeperHub acts (payment + execution + audit).

### Proposed Integration Points

| Integration | What It Does | KeeperHub Surface |
|---|---|---|
| **x402 market entry** | Users pay market entry fees via x402 instead of SOL devnet tx | x402 / MPP |
| **Matchkeeper audit trail** | Every agent decision (create, settle, void, quote) logged via KeeperHub | Audit trail |
| **Cross-chain settlement proof** | Settlement outcomes attested on EVM via KeeperHub as a public record | MCP / contract-call |
| **Gas-sponsored claims** | Winners claim payouts with KeeperHub gas sponsorship (no SOL needed) | Gas sponsorship |

### Build Plan

| Step | Work | Effort |
|---|---|---|
| 1 | Add `@keeperhub/mcp` dependency to `apps/agent/package.json` | 15 min |
| 2 | Create `apps/agent/src/keeperhub.ts` — KeeperHub client wrapper (x402 payment, audit trail, contract-call) | 2–3 hrs |
| 3 | Wire x402 payment flow into market entry: user pays entry fee via x402, agent monitors onchain confirmation, then creates the market position | 4–6 hrs |
| 4 | Wire audit trail: on every `onAction` callback in `loop.ts`, post the action to KeeperHub audit trail | 2–3 hrs |
| 5 | Wire settlement attestation: after `settle_from_proof` succeeds on Solana, submit the settlement receipt to KeeperHub as an EVM attestation | 3–4 hrs |
| 6 | Demo video + transaction links | 2 hrs |

**Total estimated effort: ~15 hours** — feasible within the 2.5-week build window.

### Submission Requirements

1. A link to source code on GitHub ✅ (https://github.com/sneldao/stoppage)
2. A short demo video showing the agent executing onchain through KeeperHub
3. A link to a transaction executed via KeeperHub

### Recommended Prep

- [ ] Add KeeperHub MCP server integration to the autonomous agent
- [ ] Produce a demo video showing x402 payment flow + audit trail
- [ ] Capture and link a real KeeperHub-executed transaction
- [ ] Optionally: merge a PR improving KeeperHub's onboarding UX (separate $1,000 bounty)

---

## 2. SigNoz Observability Hackathon (2026)

### Overview

SigNoz is an open-source observability platform built on OpenTelemetry. This hackathon requires deep integration with SigNoz — traces, metrics, logs, dashboards, and alerts.

**Tracks:** AI & Agent Observability, Signals & Dashboards, Build Your Own.

**Required tech:** Must use or integrate SigNoz. Install via Foundry. Repo must include `casting.yaml` and `casting.yaml.lock`.

**Judging:** The more deeply you lean on SigNoz and OpenTelemetry — traces, metrics, logs, dashboards, alerts — the stronger your submission.

### Stoppage's Fit

| Criterion | Stoppage's Position |
|---|---|
| **Agent complexity** | Event-driven loop consuming TxLINE SSE → strategy engine → on-chain create/settle/void/quote. Multi-step pipeline with real-time match events, deterministic proof settlement, and verifiable quant pricing |
| **Existing observability** | Console-only logging, `MatchEvent` ledger facts. Major observability gap — SigNoz would add enormous value here |
| **OpenTelemetry surface** | Every match event produces a trace: `txline_event_received` → `strategy_evaluate` → `market_action` (create/settle/void/quote) → `proof_fetch` → `cpi_validate_stat` → `tx_confirmed`. Plus the quant pricing pipeline |
| **Dashboard value** | Live match activity feed, market creation/settlement rates, proof validation success rate, vault pool sizes, Matchkeeper pricing accuracy vs settled outcomes, Helius subscription health |
| **Alert potential** | Settlement failures, proof validation errors, TxLINE SSE disconnects, rate-limit hits, market expiry without settlement, pricing divergence |

**Best track:** **Signals & Dashboards** — real-time match signals (goals, corners, cards) mapped to market activity is a perfect real-time dashboard. Or **AI & Agent Observability** for the Matchkeeper autonomous agent.

### Proposed Integration

| SigNoz Feature | Stoppage Integration |
|---|---|
| **Traces** | OpenTelemetry spans around every agent action: `txline_event` → `strategy_decision` → `proof_preparation` → `tx_submission` → `confirmation`. Trace attributes for matchId, marketPda, predicate kind, outcome |
| **Metrics** | Markets created/settled/voided per match, proof validation success rate, on-chain CPI execution time (1.4M CU budget), pricing attestation latency, session-key delegation count |
| **Logs** | Structured JSON logging replacing `console.log` — every agent action, error, and retry with span context |
| **Dashboards** | Live match operations dashboard: event stream, market lifecycle, settlement accuracy leaderboard, Matchkeeper pricing verification rate, vault health |
| **Alerts** | Alert on: settlement tx failure, proof fetch timeout, TxLINE SSE disconnect, consecutive void_market triggers |
| **Foundry** | `casting.yaml` declares SigNoz + OTel Collector + stoppage agent + web app |

### Build Plan

| Step | Work | Effort |
|---|---|---|
| 1 | Install SigNoz via Foundry, create `casting.yaml` | 1 hr |
| 2 | Add OTel JS instrumentation to `apps/agent/src/loop.ts` — wrap `executeAction`, `handleEvent` with spans | 3–4 hrs |
| 3 | Replace `console.log` with structured JSON logger with trace context | 1–2 hrs |
| 4 | Create dashboards for match operations, settlement reliability, agent activity | 2–3 hrs |
| 5 | Set up alerts for settlement failures, TxLINE disconnects, rate-limit events | 1–2 hrs |
| 6 | Demo video showing trace waterfall (event → strategy → settlement → confirmation) | 1 hr |

**Total: ~12 hours.**

---

## 3. AnsemHack — The Clawrena (Aug 19 – Oct 1, 2026)

### Overview

**AnsemHack** is ClawPump's build-in-public arena on Solana: build an
agent, put a token on it, ship in front of the judges on stream.
(clawpump.tech/ansemhack)

**Prize pool:** $350K — $250K of $ANSEM (0.1% of supply, 3-month vest
behind a 1-month cliff) + $65K sponsor cash + $10K compute.

**Timeline (UTC):**

| Date | Event |
|---|---|
| Aug 19 | Registration opens; Helius RPC + Alchemy credits unlock |
| Aug–Sept | Build in public; weekly livestream slots (MCG, EasyA, Ansem) |
| **Sept 20, 23:59** | **Register AND tokenize deadline — both** |
| Sept 21–30 | Judging; finalists join the stream |
| Oct 1 | Winners announced |

**Target track: ClawPump × pump.fun** (50% of $ANSEM ≈ $125K + $40K
cash, judged by ClawPump and pump.fun together). Every tokenized team
is automatically in the running for Overall Winner (25% of $ANSEM) —
no separate application.

### Eligibility — registration done 2026-09-20; remainder by Oct 1

Registered as `stoppage` / `@sportwarren` / `$STOPPAGE` (ClawPump ×
pump.fun + Inference Markets). The confirmation screen overrides the
earlier read: the remaining steps are due **by 1 Oct 2026**, not Sept
20 — but earlier is strictly better, since judging (Sept 21–30) scores
what ships during the window and token activity needs time to exist.

1. **Post the entry on X and follow @clawpumptech** — DONE 2026-09-20
   (attached at `/ansemhack/entry`). The provided announcement text
   (tags them already) plus their image (X can't attach it; download/copy
   it into the post manually). No confirmation email; the post is the
   receipt.
2. **Tokenize on ClawPump**, verified against `@sportwarren` — PLANNED
   **2026-09-27 12:00 UTC** with a week-long countdown (on-site
   `TokenCountdown` strip + daily beats below). Attaches automatically.
   Same caveats as ever: entry ticket, no promised utility. Sept 27
   leaves Sept 27–30 of token history inside judging plus a full
   weekend of settles to post alongside.

Also manual, at registration: claim the Helius RPC credits and apply
for the Alchemy credits (up to $25K).

### Track fit

The ClawPump × pump.fun award is a **builder and trader** award. Its
own wording splits two ways: "turn an agent into a company that does
real work" (builder) or "ship an agent that trades a live market and
survives it, across spot, perps, market making and prediction markets"
(trader).

Stoppage pitches under the **builder** half: Matchkeeper *operates*
markets — it creates, settles and voids them autonomously from TxLINE
events — it does not trade them. Prediction markets is the thematic
hook, but be precise: this is a market operator, not a trading agent.
The track's scoring line ("we score what you added, not what you
wrapped") favors the proof-gated settlement primitive — net-new
tooling, not a wrapper on existing infra.

### Caveats (recorded 2026-09-19; decision logged in ROADMAP.md)

- **The token is an entry ticket, not protocol equity.** Scope it
  publicly as: devnet settlement infrastructure; this token is our
  Clawrena entry; no promised utility. The moment the token promises
  in-protocol utility (fee share, governance, staking) it merges with
  protocol economics and inherits the legal surface the
  infrastructure path deliberately avoids (devnet, no real-money
  betting). Don't do that.
- **Devnet honesty.** "Onchain volume" to date is devnet, largely
  self-staged (0.01 SOL/side via `scripts/stage-keystone.ts`). The
  page states judges "see the onchain data." Pitch the verifiable
  receipts — settle txs, CPI into the TxLINE devnet validator, vault
  drained to rent-exempt — never implied mainnet traction. "Live on
  Solana" to a pump.fun-adjacent audience implies mainnet; the honest
  line is "working proof-gated settlement on devnet, receipts
  on-chain," which lands better with this judge panel anyway
  (Solana Foundation, Helius, pump.fun, Colosseum).
- **Attention is the real cost.** Judging (Sept 21–30) scores what
  ships during the window. A token launched and ghosted reads worse
  than no token. Minimum viable stewardship: the X entry post, a
  couple of build-in-public updates during judging week, and a stream
  slot if offered.
- **Holder expectations exist regardless of disclaimers.** A token
  launched and abandoned carries a small reputational debt — the
  standard shape of hackathon entries, but real. Budget the
  stewardship above, not zero.
- **Does not void the infra path.** The token is a
  distribution/marketing layer over unchanged code, SDK and operator
  pitch. The entry exists because infra traction has been
  distribution-limited: the Clawrena's streams and judge panel are a
  better operator funnel than cold OPERATORS.md outreach — ROADMAP
  already says "one operator pilot pulls the B2B thread," and this is
  where operators are watching.

### What wins (per the page)

- Builders: "novel use of existing tech, or net-new tooling on the
  Hermes harness."
- Traders: "realised performance, risk control, onchain volume on
  Solana."

Stoppage's case: proof-gated settlement primitive (resolve_market +
settle_from_proof atomic via TxLINE validator CPI) plus the autonomous
agent already running it on live fixtures — settled, claimed, vault
drained, receipts on-chain (see ROADMAP.md Aug 21/24 keystone record).

### Shipped Sept 20, inside the judging window (scores Sept 21–30)

All web-layer, all demoable on stream, none touching settlement:

- **Jev live reads in the match room** (`typesafe-ai/jev` via Vercel AI
  Gateway, free promo): four parallel questions per feed tick beside the
  proof path. Novel use of launch-week tech, honestly labeled fallback.
- **Shareable proof cards** (canvas PNG + X intent from the settlement
  climax and the proof panel, co-branded Stoppage · TxLINE · Jev via
  Vercel) — the "see the onchain data" artifact as a viral unit.
- **Matchday surfaces**: void-state room became next-kickoff room with
  live countdowns, today's slate, gate-open reminders (localStorage +
  Browser Notification), betting-open chip, streak nudges, referral
  visibility, you-vs-quant tally.
- **Reliability hardening**: score-route caching, fixtures failure
  backoff with 401/429 forwarding, hidden-tab read guards — the keeper
  story for a triple-header afternoon.
- **Distribution plumbing**: OG image cache-busted and verified for
  link previews (the X entry post needs its card), demo clips cut.

Net: the entry now shows a living product (reads move, countdowns tick,
settles mint cards) instead of a protocol diagram — strictly better for
stream judges and the builder-half scoring line.

### Countdown to $STOPPAGE (Sept 20 → Sept 27 12:00 UTC)

One beat per day; every beat is a dated receipt inside judging week:

| Day | Beat |
|---|---|
| Sept 20 | Entry post (done) + Jev speed clip |
| Sept 21 | Judging opens — live room on the day's slate |
| Sept 22 | Proof cards from the Sept 20 settles |
| Sept 23 | Settlement explainer (fast guesses / slow proof) |
| Sept 24 | You-vs-quant game |
| Sept 25 | Gateway promo ends — "last day of free reads" tie-in |
| Sept 26 | Weekend slate + reminders |
| Sept 27 | Tokenize → attach → launch post with token link + room video |

### Sponsor stack (assessed 2026-09-19)

The sponsors are the scoring surface beyond the track itself — each
one already touches the stack or costs nothing to claim.

| Sponsor | What they give | Stoppage fit | Action |
|---|---|---|---|
| **Helius** | Free RPC credits for registered teams | Already load-bearing — `NEXT_PUBLIC_HELIUS_RPC_URL` feeds every API route and the live monitor | Claim at registration; zero code work |
| **UsePod** | Inference Markets track: 15% of $ANSEM + $10K compute | **Integrated (2026-09-19).** Advisory layer only — see verdict below. `apps/agent/src/usepodAdvisor.ts` pays per call via x402 (SOL on mainnet, on-chain verified) at `match_started`; the model narrows/adjusts the bounded template set through the `templates` seam in `decideActions`. Non-gating: failures fall back to `DEFAULT_TEMPLATES` | Built; enable via `USEPOD_ADVISORY=1` (needs mainnet SOL on the agent keypair) |
| **Alchemy** | Up to $25K credits (application + approval) | **Integrated (2026-09-19) as the RPC fallback.** `apps/web/lib/rpc.ts` resolves Helius → Alchemy → public devnet for every API route, the calibration report, the board scan, and the live monitor | Apply for credits; set `NEXT_PUBLIC_ALCHEMY_RPC_URL` |
| **ClawPump** | Launchpad + trading fees from day one | Required — the entry itself | Tokenize (eligibility step 3) |
| **Streamflow** | Vesting rails for the $ANSEM award | Nothing to build — they vest the winnings | No action unless we win |
| **EasyA** | Kickstart track ($25K cash) | Alternative launchpad — "pick it instead of the ClawPump tracks, not alongside" | Skip — ClawPump is the better thematic fit |
| **Colosseum / MCG / Superteam / BlockZero** | Founder support, media spotlights, post-hackathon | Distribution, not integration | Take the stream slot; follow up after Oct 1 |

**UsePod verdict (researched 2026-09-19, docs.usepod.ai).** UsePod is a
two-sided **LLM inference marketplace**: a drop-in OpenAI-/Anthropic-
compatible proxy backed by independent GPU operators and BYO-key
relays, billed in USDC on Solana. Two payment rails: prepaid token
balance, or **x402** — accountless pay-per-request in USDC or SOL,
verified on-chain (quote → pay → settle with `PAYMENT-SIGNATURE`).
Text/chat endpoints only.

What that rules out: the original idea of hosting `@stoppage/quant`'s
Monte Carlo on UsePod. It serves LLM calls, not arbitrary binaries —
there is no "same model code, same seed" determinism story, and the
pricing receipts must stay on the local deterministic model. This is
the same boundary as the TypeSafe icebox line: **probabilistic
inference never gates a market action or the settle path.**

What remains viable (advisory, non-gating — same guardrail as
TypeSafe, but with track credit):

- **Market selection.** At `match_started`, ask a model which proven
  templates to run for this fixture. The `templates` param on
  `decideActions` (`apps/agent/src/strategy.ts`) is the seam: an
  upstream advisory call returns a `MatchTemplates` subset — the model
  can only *narrow* the proven set, never invent predicates or move
  settlement. Bounded failure mode, keeps on-chain correctness
  untouched.
- **Per-market preview copy.** Model-written context per created
  market for the UI; cosmetic but genuinely per-call inference.
- **Ops triage.** Model summarises stuck markets / keeper anomalies
  for the operator.

Payment story that fits the theme: the agent pays for each advisory
call via x402 in SOL on Solana — "the market operator buys its own
judgment calls on-chain, per decision, with receipts."

**Integrated 2026-09-19:** `apps/agent/src/usepodAdvisor.ts` +
`loop.ts` wiring. Env: `USEPOD_ADVISORY=1` (default off),
`USEPOD_MODEL`, `USEPOD_PAYMENT_RPC` (mainnet), `USEPOD_MAX_PAYMENT_
LAMPORTS` (safety cap, default 100_000). The advisory note lands in the
ledger as a `decision_logged` event with the x402 payment signature.
**Caveat for ops:** x402 settles on Solana mainnet — the agent keypair
needs a small mainnet SOL balance even though everything else is
devnet.

Honest read: real but thin. The track rewards "how deep the inference
goes and what it unlocks" — an advisory layer is genuinely in the loop
but not load-bearing in the way a resell/provider play would be. It's
in because it was cheap and on-theme, not because it wins the track on
its own.

---

## 4. Colosseum — Crypto World's Fair (Sep 14 – Oct 12, 2026)

### Overview

Colosseum's fall startup hackathon (colosseum.com/worldsfair). Online,
all chains, **submissions due Oct 12, 2026**. $30K grand prize, $15K
each to the next 20, Solana ecosystem track (10 × $10K), plus
accelerator interviews for winners ($250K pre-seed, 12 weeks in SF).
Assessed 2026-09-25 as the next entry after AnsemHack; Stocklana
(tokenized-stocks hackathon, closed Sept 25) was assessed and skipped —
wrong user (stock holders), wrong product (consumer stock app).

### How it's judged (per the FAQ)

A startup competition, not a code contest. Factors: founder–market fit,
insight, product + execution, market size, founder communication,
viability, **traction**. Submission = pitch to their fund: 2–3 min
presentation video (reviewed first), ≤3 min demo video, GitHub, GTM
strategy, demand validation, distribution plan. Shortlist → panel →
15-min Zoom interview.

**Window rule:** judged only on work completed Sep 14 – Oct 12;
pre-existing code allowed but **all prior development must be
disclosed** (TxODDS/Superteam Jul, KeeperHub Aug, AnsemHack Sept).
Misrepresentation = disqualification.

### Fit

| Factor | Stoppage today | Gap |
|---|---|---|
| Insight | Settlement is where prediction markets break (disputes, admin keys, committee votes); proof-gated settlement removes the trust step | Strong — sharpen with real dispute examples |
| Product + execution | Three oracles through one receipt path, settles on real fixtures, claims drained to rent, 24 commits in-window by Sept 25 | Strong on devnet; needs a clear in-window headline |
| Market size | Resolution layer across all prediction markets, 25 bps protocol fee on settled volume | Story exists in docs, not in a pitch |
| **Traction** | Zero operators; devnet; volume self-staged | **Weakest factor — the pitch's milestone ("one real operator settling one real market") is exactly what judges score** |
| Viability | Infra with a fee; devnet-only pending legal review | Needs a credible mainnet path that isn't "we run the sportsbook" |

### Open questions (decide before Sept 28)

- **`$STOPPAGE` token vs. a venture pitch.** The ClawPump token (Sept
  27) is scoped as an entry ticket with no utility. Colosseum is judged
  by a VC fund; a live no-utility token on the same project may read as
  noise or a red flag. Decide how the submission discloses and frames it.
- **Team section.** Founder–market fit is judged; solo vs. team and
  backgrounds need to be written, not implied.
- **Registration** at colosseum.com/arena (every teammate needs an account).

### Plan (Sept 28 → Oct 12, after AnsemHack judging)

1. **Demand validation first** — operator outreach from OPERATORS.md /
   `/operators`: aim for one pilot settling one market through the SDK;
   failing that, recorded conversations / LOIs as evidence.
2. **One in-window product headline** that serves (1): operator
   self-serve (SDK consumable by a third party, "settle your market"
   quickstart), not another consumer surface.
3. **Pitch + demo videos, GTM write-up, prior-work disclosure.**
   Working skeleton + assets checklist: docs/PITCH-WORLDSFAIR.md.

## 5. Solana Foundation — Perps and Prediction Markets (Dec 1–8, 2026)

### Overview

Solana Foundation's own hackathon platform
(hackathons.solana.com/hackathons/perps-and-prediction-markets) — the
second self-serve event after Stocklana (604 submissions, $126K). **One
week to build; submissions close Tuesday Dec 8, 2026, 4:00pm ET
(21:00 UTC); judging through Dec 15.** $51K total: $50K main track
awarded by the Solana Foundation and judged by **World, Phoenix,
Solflare** (1st $9,900 → 6th $7,100), plus a $1K "Best use of the
pm-AMM by PREDICT" bounty (prize is a $1K investment + Backable raise
support up to $25K, funded by the $PREDICT treasury via futarchy
proposal #002). ~1,080 registered and 9 submissions when checked Dec 1.

### How it's judged

One question: **"could this be a real product that people will
actually use?"** — real user and problem, working end-to-end demo, a
reason it belongs on Solana, quality of execution. Existing projects
are explicitly welcome ("add a feature to a project you already have"),
**but judges score what was built during the hackathon window** — the
submission must make clear what's new. Open-source components are fine
if disclosed.

**Window rule:** judged on work built Dec 1–8 only. Everything in this
repo through Oct 23 predates the window and must be disclosed as the
open-source foundation the week's work builds on (same disclosure
posture as §4: TxODDS/Superteam Jul, KeeperHub Aug, AnsemHack Sept,
World's Fair draft Oct).

The brief names our wedge twice: "Prediction markets: new market
designs, AMMs and market makers, **resolution and oracles**, tools for
creating markets" and "Infrastructure: price feeds, data and analytics,
risk dashboards, **settlement**."

### The build delta (decided 2026-12-01): the pm-AMM resolution layer

Stoppage becomes the **proof-gated resolver for pm-AMM outcome-token
markets**. pm-AMM (github.com/EwanSpark/pm-amm, MIT, live on devnet +
mainnet, program `GV1FM…N16y`, TS SDK `@pm-amm/sdk` 0.2.0) is the
Paradigm pm-AMM on Solana: outcome tokens backed 1:1 by USDC, uniform
LVR for LPs, 2% swap fee split DAO/creator. Its own README lists its
top knowingly-accepted risk as **"centralized admin-only resolution
(no oracle/timelock/dispute)"** — `resolve_market` /
`resolve_group` are signer-gated on `market.authority`. That is exactly
the trust step we delete.

**Mechanism (validated against their source, no pm-AMM code changes):**

Two integration seams exist; the **Bet Vault v2 path is the chosen one**
(decided 2026-12-01, simpler and a stronger story):

- *Bet Vault v2 (chosen):* `initialize_bet_vault` takes a
  **`resolver: pubkey`** arg; `launch_bet_vault` inlines
  `initialize_market` with `market.authority = the vault PDA` — their
  own comment: "resolve_market needs the PDA to sign, which no key
  can." The vault market's only resolution door is
  `resolve_bet_vault`, gated on `vault.resolver == signer`. Pin our
  resolver PDA as `resolver` and **no one can resolve that market
  except our program, which signs only after a proof verifies**.
  Creation stays fully operator-side (their SDK, no Stoppage code in
  it); commit/launch/claim are permissionless; our program grows two
  instructions, `resolve_pmamm_vault` (proof-verify CPI → signed
  `resolve_bet_vault` CPI, atomic) and — added 2026-12-01 after an
  outside review found the unbound-verifier hole — `bind_pmamm_vault`.
  Void-fallback (resolver never resolves) exists as their safety
  valve if we disappear.
- ***The verifier binding (security fix, 2026-12-01):***
  `resolve_pmamm_vault`'s oracle-agnostic contract (validator supplied
  by the caller) was unsafe here — a pm-AMM vault carries no oracle
  field, so nothing bound the verifier to the vault (the market
  program binds its oracle at creation and cross-checks at settle;
  that half was never recreated). Fix: the vault authority pins, once
  and immutably, ONE validator program, up to four readonly anchor
  accounts (closing the own-config exploit), and the exact claim
  statement (closing the different-question exploit); the resolve
  instruction checks all three against the binding before the proof
  CPI. Both exploits are now landed, reverted txs:
  foreign verifier `ValidatorNotBound` (`4buk3Fa8…`),
  proof-vs-claim contradiction `ProofOutcomeMismatch` (`5Qmiq22u…`).
- *Binary-market path (fallback/expansion):* `initialize_market` sets
  `market.authority` = creating signer; our program CPIs it with a
  resolver PDA as that signer. More moving parts (PDA pays rent,
  creation runs through our program); keep for standalone binary
  markets if the vault flow hits a wall.

**Encoding facts (from their source/IDL):** program
`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` (devnet+mainnet);
`Side` borsh enum `Yes=0, No=1`; `resolve_bet_vault` accounts
[resolver(signer), bet_vault(mut), market(mut)], arg
`winning_side: Side`; devnet mock USDC
`3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`.

**Fit table**

| Factor | Stoppage today | Gap |
|---|---|---|
| Real user/problem | pm-AMM's own README names admin-only resolution as its top risk; World's Chainlink launch pitches resolution speed (2h→5min) — the market's live pain is resolution trust | Name both as the failing customer in one line each |
| Working end-to-end demo | Settlement loop deployed + exercised (3 oracles, fresh-desk e2e); pm-AMM is live infra, not a mock | New bridge module must be demoed settling a real pm-AMM market on devnet |
| Reason it belongs on Solana | Atomic CPI proof-verify + resolve in one tx only exists on Solana | Already native |
| Execution quality | Battle-tested receipt path, self-serve SDK | Week scope must stay narrow: bridge module + demo |
| Bounty eligibility | pm-AMM would be the core market engine, not a side feature | Traction is the biggest bounty weight — treat the $1K as a long shot; build for the main track |

### Risks (recorded, with mitigations)

- **Window rule is the main risk.** Submitting Stoppage as-is scores
  near zero; the bridge module + a live devnet settle of a pm-AMM
  market *is* the submission. Everything else is disclosed foundation.
- **Judge tension:** World bet on Chainlink (speed). Frame as the next
  rung — "Chainlink made resolution fast; Stoppage makes it verifiable"
  — and as the resolution layer for outcomes oracles can't
  cryptographically speak to (sports stats, operator data). Complement,
  not attack.
- **CU budget:** pm-AMM hard-rules 400k CU on mutative ix; proof-verify
  CPI + resolve CPI must fit one tx (our TxLINE settle path already
  does the equivalent). Measure early, on day one.
- **Group markets / vaults:** out of scope for the week — binary
  markets only (`resolve_group` follows the identical authority
  pattern if we extend later).

### Plan (Dec 1 → Dec 8)

1. **Dec 1–2:** pm-AMM devnet recon (mock USDC
   `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`) — hand-run
   vault create (resolver = our PDA) → commit → launch → resolve via
   `@pm-amm/sdk` to confirm shapes and CU cost; then
   `resolve_pmamm_vault` in our program (proof CPI → signed
   `resolve_bet_vault` CPI, atomic).
2. **Dec 2–4:** `resolve_pmamm_vault` + tests; receipt/event reuse so
   the receipts board renders pm-AMM resolutions unchanged.
3. **Dec 4–6:** Demo surface: vault desk example (create with our
   resolver PDA → commit → launch → trade/claim) + resolution proof
   panel; settle at least one real devnet vault market end-to-end
   with tx sigs recorded here.
4. **Dec 6–8:** demo video (act structure in PITCH-PERPS-PM.md),
   prior-work disclosure, submission with edits-allowed-until-close.

### Competition scan (2026-12-05, mid-window)

Sources: hackathons.solana.com live counters, GitHub search for repos
created since Dec 1 naming pm-AMM / Solana prediction markets
(~84 + ~117 repos respectively), competitor READMEs, Stocklana
results, Colosseum Copilot precedent corpus, Solflare/Phoenix/World
product research.

**Scale:** 1,609 registered, 220 submissions as of Dec 5 — larger and
faster-filling than expected. The pm-AMM hackathon kit
(predict-pm-amm.dev/hackathon.md) is agent-ready, so a crowd of
pm-AMM consumer apps was always inevitable; it exists.

**The consumer UX bar among live competitors** (verified in their
READMEs/demos): in-browser burner wallet option, in-app faucet button
(the official faucet drips mUSDC + devnet SOL), trade executable in
under 90 seconds, positions + claim in the same page, live
`/api/traction` endpoints, and market questions deliberately timed to
stay open through judging week so judges can trade live. Clearcall
(clearcall-app.vercel.app) and Hunch (two independent repos) are the
archetypes. **This is now table stakes, not a differentiator.**

**Direct resolution-space competitors:**

| Project | What it is | Why stoppage's claim still stands |
|---|---|---|
| XCapital Settlement Guard | Operator decision-support: HOLD/READY check before the resolution authority signs | Advisory — the trusted key still resolves; a guardrail, not a gate. Crisp 57-second pitch though: clarity is their weapon |
| StrikePulse | Consumer rolling price-strike markets, "verifiable Pyth auto-resolution" | Pyth-only, price-only, and their own status says 0 markets/0 trades as of Dec 4. Stoppage already has a deployed Pyth validator as one of three oracle types |
| Clearcall | "Verifiable" = transparent on explorer; resolution is still the creator key | Transparency is not trustlessness — the hole pm-AMM's README names is still open in their design |

**None of the scanned submissions removes the trusted resolver key.**
Ours is still the only proof-gated resolution path — but every
consumer app is more usable than our surface today, and judges can
trade on theirs. The moat is worthless if judges can't touch the
product.

**Winner-pattern evidence (what actually wins):**

- *Stocklana (same platform, same judging style, 604 submissions,
  results Oct 23):* every main-track winner is consumer-usable right
  now — Roster Finance ($35K, "14 markets live on Solana"), Draw,
  Neo, CRESCO, Xorr (mainnet-live agents, "never holds your money,
  revoke in one tap" — our exact trust story told consumer-side).
  Bounty prizes went to playable games (AgarIPO). Mainnet presence is
  a recurring winner flex.
- *Colosseum corpus (Copilot evidence, all hackathons):*
  prediction-market winners are consumer products (Capitola, Trepa,
  Fora, Melee, Pregame); pure oracle/resolution/settlement
  infrastructure projects (PredictProof, Predge, Oráculo, Bright
  Sight, Predict Link) have zero awards — they died on thin demos.
  Our deployed + exercised + failure-cases evidence separates us from
  the graveyard, but the consumer-usability gap does not.
- *Judge composition:* Solflare Perps IS Phoenix's order book inside
  the Solflare wallet; World opened a consumer prediction market to
  a 1M waitlist with Chainlink resolution (Sept 2026). All three
  judges operate consumer products where the bar is wallet-native,
  frictionless, minute-one comprehension.

### Frontrunner reprioritization (decided 2026-12-05, after visitor feedback)

Visitor feedback (Solana community members, Dec 4–5): the frontend
makes the hackathon's primitives hard to interact with. Correct — the
/pmamm surface is a read-only evidence museum; the only interactive
path is a CLI. The plan order inverts: **interaction first, video
last.**

1. **Interactive trade loop on /pmamm** — SHIPPED Dec 5/6 and
   verified end-to-end in a real browser session: one-click burner OR
   devnet wallet, in-app faucet (proxied, with a server-side SOL
   top-up closing the official faucet's `solSkipped: "reserve"` gap),
   commit YES/NO, positions, claim. Every primitive a judge must
   touch, in-browser, zero CLI.
2. **Judging-week vaults** — SHIPPED Dec 5/6, both TxLINE-bound real
   upcoming fixtures (no operator key in the loop): Tottenham vs
   Arsenal Sun 6 Dec (the video artifact — resolves Mon morning) and
   Manchester City vs Chelsea Sat 12 Dec (the judging-week theater —
   commits open to any judge Dec 6–12, resolution lands mid-judging).
   Ops schedule with exact commands in ROADMAP.md.
3. **Demo video recorded only after 1–2 land** — it must show a person
   using the product in under 90 seconds, not a tour of receipts.
4. **Distribution during judging** — Spark Telegram, hackathon
   Discord, X. The hook: "you are trading in a market no admin key
   can resolve — check the binding yourself." Traction is the bounty's
   biggest weight and increasingly the main track's.
5. **Open decision — mainnet:** the resolution layer takes no bets and
   holds no house book, so the legal objection to mainnet applies to
   the betting app, not the settlement primitive. One small real-USDC
   proof-gated vault on mainnet reframes the submission from demo to
   live infrastructure (the Roster/Xorr winner pattern). Cost: ~2 SOL
   deploy rent. Not decided; devnet + real users is the fallback.

---

*Archived: Aug 2026*
