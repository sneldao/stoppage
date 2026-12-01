# Submission Notes

## Public Links

- Deployed app: https://stoppage.sportwarren.com
- Public repo: https://github.com/sneldao/stoppage
- Devnet market program: `92TmrM6wKEUWnnH9QAo7VNjzHhTFeAxz8MB7v2wQzjLG`
- Devnet settlement program: `5vCo4bXgUJrDiYLs8Lg4s5CGp1D9CBCBr5WsKCUnkLcF`
- Devnet pyth validator program: `73co8qb1DPiQP9zphReVNdsUPsHJZ5EoD3RpfKWUoQQG`

## Core Idea

Stoppage is a devnet protocol demo for proof-gated markets. The product is
not presented as a production sportsbook. The important mechanism is
deterministic settlement: a market can resolve only after the settlement
program verifies a proof on-chain via CPI into the market's bound validator
program. Two validators are live: TxLINE's `validate_stat` for sports
markets (Merkle proof of match stats) and `pyth_validator` for price
markets (guardian-verified Pyth PriceUpdateV2 observation). The market
program then consumes the resulting settlement receipt before releasing
the peer-funded vault.

A second proof surface runs alongside settlement: a verifiable quant market-
maker. Matchkeeper prices each open market from a deterministic Monte Carlo
model, anchors the quote inputs in a `PricingReceipt`, and signs the quote
with its Ed25519 key. Anyone can re-run the published model against the
anchored snapshot and confirm the price — the "no black box" loop that
onchain apps can offer and web2 sportsbooks cannot.

## Strategic Thesis

The product is the settlement primitive, not the betting app. The
reference UI proves the loop end-to-end; the settlement program + SDK
are the product surface for operators. The creative monopoly is
narrow and specific: the first settlement primitive where fund release
is cryptographically gated on an on-chain proof verification. The
expansion path is more stat types → more oracle types → more chains.
Oracle-agnosticism is demonstrated, not claimed: two structurally
different oracles (TxLINE Merkle proofs, Pyth guardian-signed price
updates) settle through the identical receipt path.

The moat is the schlep. Encoding TxLINE's borsh types into the exact
byte format `validate_stat` expects, aligning fixture IDs / sequence
numbers / stat keys / JWT credentials, and building the CPI path that
makes proof verification a settlement precondition — this is painful,
un-tutorializable work that no one else on Solana has done. The fact
that it's hard is the reason the opportunity exists.

The proof is the primary marketing artifact. Every settled market
produces a shareable proof: the Merkle root, the on-chain CPI
verification, the settlement transaction, and the fund release — all
in one atomic transaction. This is the "oh shit" moment that no
oracle-based protocol can replicate. The demo should lead with it.

The verifiable quant model is the secondary secret. Open-source models
are reproducible in theory but not in practice — you need the exact
input snapshot. Stoppage anchors the snapshot hash on-chain, so
"Verify this price" reproduces the exact computation, not an
approximation. This eliminates the black-box trust assumption that
every sportsbook — on-chain or off — silently makes.

## What To Show In The Demo

1. Open the deployed app and show the live match instrument on mobile width.
2. Use the persistent top nav to move from the match desk to the market tape,
   then into a focused market. The route motion is intentionally short and
   state-preserving so it reads as one live instrument, not a multipage
   sportsbook.
3. Connect a devnet wallet and delegate a session key once.
4. Close or avoid the wallet popup path, then place a small devnet position
   with the session key.
5. Open a focused market with a live quote and show the pricing receipt:
   anchored snapshot hash, model version, fair value, bid/ask, and agent
   signature. Click "Verify this price" to re-run the open model in the
   browser and confirm the on-chain quote reproduces.
6. Open a settled market and show the resolution/proof panel.
7. Show the public board. It is derived from on-chain market and position
   accounts, not local browser history.
8. Open Solana Explorer for the settlement transaction and market account.

## TxLINE Endpoints Used

| Endpoint | Used for |
|---|---|
| `GET /fixtures` | Match discovery, home scoreboard, agent fixture polling |
| `GET /fixtures/{id}/score` | Live score, corners, cards for the featured match and for quant snapshots |
| `GET /fixtures/{id}/validation-proof` | Merkle proof fetched by settlement agent, verified on-chain via CPI |
| TxLINE on-chain `validate_stat` CPI | Called by `settlement` program's `resolve_market` instruction to gate fund release |
| SSE event stream | Agent loop (`apps/agent`) for real-time match events → market creation and live re-pricing |

- Fixtures snapshot: powers match discovery and the home scoreboard.
- Scores snapshot: powers fixture-level score, corner, and card state.
- Score validation proof: fetches the Merkle proof used by the settlement
  transaction.
- TxLINE on-chain validation program: verifies the score/stat proof during
  `resolve_market`.

## Verified Devnet Activity

The public board has multiple proof-backed demo markets across two oracles.

Primary proof-board demo market (TxLINE sports):

- Market: `ABwKxVtpjUDSchiXQca3dieEurXaXaVN5ZsiiYwDHFLj`
- Settlement tx: `3mgA3vpM5oXZTQb9KDuXkqYujTocx7dpuJg7SgPEcBgVZF7DVqwFcxg8e3FFZ3BoagzDzHT67d3GhhnWzEGzXybD`
- Winner claim tx: `3vwzwCH7XsSRKtKs9P65SpxzD27Ha7ZRPKH696YYu6yoo8DFfGprapYmCDrWd9ndRyncmYc9mUHfsgmLbab4nkYx`

Price market (Pyth validator — oracle-agnostic proof):

- Market: `FEG8wYtZkGJUVTbWEKoJkpQ5XFNSQTMA7bz9FmGFFwDb` (SOL/USD above $74)
- Settlement tx: `4TQfzkhS6ydo9pLd1iMMocjxMBRg49dpQWCPgx5hCEZsSuQUYYAbH2xv4b4JfjxCYbEEG2v6x5KuQT98LLMMa5na`
- Claim + bond refund tx: `5N9pRn55rw2WZaTHR3XkRPcdhHEsh98FQ7Fsw5pHXKwJwW6LbvGHSjroAWdXrKBWs2v2DHmiShmp3XGhTsL44b6S`
- On-chain CPI log: `validate_price price=7411500000 threshold=7400000000 publish_time=1785267904 -> true`

## The Hackathon Build: Proof-Gated Resolution for pm-AMM (Dec 1–8 window)

Everything in this section was built during the hackathon week; the
sections above it are the disclosed open-source foundation it extends.

**The one-line delta:** pm-AMM's own README lists its top
knowingly-accepted risk as "centralized admin-only resolution." We
removed it — a pm-AMM Bet Vault whose `resolver` is the Stoppage PDA
can be resolved by exactly one signer in existence: our settlement
program, which refuses to sign `resolve_bet_vault` until a validator
verifies the proof on-chain in the same transaction.

**Mechanism (no pm-AMM code changes; MIT program live on devnet +
mainnet):** the operator creates the vault via the pm-AMM SDK with
`resolver = pmamm_resolver PDA`, and — new this revision — pins the
verifier with `bind_pmamm_vault`: an immutable on-chain binding of the
vault to ONE validator program, its readonly anchor accounts, and the
exact claim statement, written once by the vault authority. pm-AMM's
`launch_bet_vault` then makes the vault PDA the market's `authority`
(no key can call `resolve_market`). The market's only resolution door
is `resolve_bet_vault`, gated on the resolver. The settlement
program's `resolve_pmamm_vault` checks the caller-supplied validator
and statement against the binding BEFORE the proof CPI — a foreign
program returning true, or a self-signed observation against an
attacker's own config PDA, fails `ValidatorNotBound` /
`AnchorAccountsNotBound` — and only on a verified proof does the PDA
sign `resolve_bet_vault`. Failed proof: the whole transaction
reverts. Commits, swaps, LP, and claims stay permissionless stock
pm-AMM.

**Verified on devnet (vault `262160250825507`, market
`5vmBJYfojX5TNfUYfuCWoC7Lu7HwK1jSfKBpbg5xrSas`):**

- Vault created + verifier pinned by the vault authority (immutable
  binding: attestation validator + desk config + claim
  `prop_over:7.5:tsdb:pmamm-bound-v2`):
  `54GfLb6khoEExjZorEafMTVK5NK3Dt8k9m37cXbF17mHeL2xx3XtLDQDAztYer8W9H3YoFDVHiTWVowZavoGbsQ9` (create),
  `363X9JahPEo7eMFSr1ZFYkpA7hc5JUYoE611at8JJSreKuP5hmLEsxgja6dknwTYCAEvYYyXGZjA46qjpGw3hnZE` (bind)
- 12 mUSDC committed YES, 8 NO; launched via stock pm-AMM:
  `5AHAKfZM7hrLa4CNTjC9E74nPZtWRydgWmCFXPDSRLqvX8ut4XWdeMWVKzYy52s7G9ZCSAkKH2c7nbrt14ApZ5d7`
- **Failure case 1 — foreign verifier rejected:** a keeper supplies a
  validator that is not the one the vault authority pinned; the
  transaction lands and reverts `ValidatorNotBound` before any CPI:
  `4buk3Fa8UZ2of7ty6zGo9s2w4oQo8VRfZnG95WMXF8RdyWwGqEMyKX5pWzJQZ7SyNMw8w4WTrR9mWGbL7Nn3RsSV`
- **Failure case 2 — proof contradiction rejected:** the observation
  verifies YES but the caller requests the NO side; the program
  refuses to sign a resolution its own proof contradicts — landed,
  reverted `ProofOutcomeMismatch`:
  `5Qmiq22uEowL2WbzTx9kc1v5CyyfENaikV6vtv4wVwZT6aH8d2RsPjqdt1sWmwJd3VgP7cuqXwkA1Fg8cMC3e5my`
- **Proof-gated resolve (atomic):** the bound attestation validator
  verified the desk-signed observation on-chain, then the PDA signed
  the vault CPI:
  `3FGyzh2eNk8rhDZxEV5azvWJU3QoeAUsoizSaWeyabPkUigQCnpyRyhzsn2NHrMtXvHPJFxDscRexvuCpuefDWcg`
- Permissionless `settle_bet_vault` + winner's claim paid:
  `5uxGk4cMXXYba5PgYh7XAB2R2LT68AUfg57GzzFqpWijKph1Mgb9ZDic1Vog89Qq8rWAvdBgcXzVYnoVRfXTVw69`,
  `3p3Uoc4Bdy7fgLQzBAwaeLY4eAemBtiAPdktGCU2G4n5AXd82upjd3fL4zCK4XLT9P9NCf3b8brABCRtqFxe1X8H`

**Honest scope, stated up front:** the demo vault is operator-attested
— a desk key signs the observation, and the mechanism guarantees who
could verify and that the signature checked, not that the number
reflects reality (the in-app `/pmamm` page says exactly this above the
fold). The same instruction takes a TxLINE Merkle-anchored stat proof
unchanged where the claim is stronger. The settlement program's
upgrade authority is still our devnet deployer key; none of this is
audited. If the proof never arrives, pm-AMM's void grace refunds every
stake. The earlier e2e vault (`197132333095470`) was resolved by the
pre-binding instruction and is superseded by this revision.

**Runnable:** `examples/pm-amm-desk/vault.ts` is the whole desk —
create (resolver + verifier pinned) → commit → launch → settle
proof-gated → finalize → claim, against the live pm-AMM program, with
testing hooks (`--claim-side`, `--with-validator`) that reproduce the
failure cases above. In-app surface: `/pmamm` reads the vaults and
their bindings from chain, renders each resolution's decoded receipt
through the same oracle-agnostic proof route the sports markets use,
and links both landed failure transactions. Bounty fit: the pm-AMM is
the market engine itself (the pot is the liquidity; the uniform-LVR
curve from the Paradigm paper), Stoppage is its resolution layer —
the piece their docs flag as the missing one.

## Interface Progress

- The app shell now uses a single persistent instrument nav across the match
  desk, market tape, and focused market views.
- The match desk now gives a first-time user one explicit three-step path:
  connect a devnet wallet, approve a bounded Fast Session, then make a first
  read. The mobile dock mirrors the next incomplete step instead of linking
  generically to a bet slip.
- `Matchkeeper` is the visible product name for the constrained autonomous
  agent. Its live status and current activity are shown on the match desk and
  focused market views; an expandable explanation makes clear that it watches
  TxLINE data and submits proof-gated settlement, but cannot choose positions,
  move funds outside program rules, or change a verified outcome.
- The focused market now retains its resolution path in view from TxLINE feed
  through market close, proof validation, and settlement. Its states are
  derived from the on-chain market status rather than simulated progress.
- The market tape supports `All`, `Live`, `Settling`, and `Resolved` filters,
  then groups visible markets by match so the user can read the fixture context
  before opening a focused position.
- `/match` is the operational Match control room: it combines the active
  TxLINE fixture snapshot, a connected wallet's positions in that match,
  fixture-scoped markets, Matchkeeper's derived state sequence, and the
  proof-gated resolution path in one route.
- Market lifecycle is explicit: open windows show a lightweight local
  countdown, closing/validation/settled/void states are visibly distinct, and
  every proof panel links directly to its devnet market account in Explorer.
- Matchkeeper now emits an append-only activity ledger for real TxLINE
  observations, market creation, proof preparation, settlement, voids, and
  failures. `/match` reads the web container's read-only view of that ledger
  and links available market/signature evidence to Explorer.
- Fixture discovery exposes the canonical agent `matchId`, so `/match` joins
  markets to their actual TxLINE fixture rather than using a visually plausible
  fallback. A user's confirmed signed positions persist in their own activity
  history and appear beside Matchkeeper activity without being misrepresented
  as keeper actions.
- Motion is bounded and semantic: the signal grid animates on live score/stat
  changes, odds and selected sides transition in place, and route changes use
  short transform/opacity transitions. The same `useMatchSignals` hook and
  `MomentAlert` overlay drive event drama (goal/card/corner flashes) on every
  page that shows a live match — home, `/match`, `/markets`, and focused
  markets — so the home page's energy is the product's baseline, not a
  one-route novelty. `/markets` rows flash on odds/pool delta and render via
  `OddsNumber` + `OddsSparkline`; `/positions` cards do the same so potential
  returns feel alive; `/calibration` streams quotes and flashes on fair-value
  update rather than fetching once.
- The UX continues to frame Stoppage as a devnet protocol and verification
  demo. It avoids production sportsbook claims and keeps session state,
  proof status, and TxLINE connectivity visible.
- **Verifiable pricing UI**: focused markets show a live fair-value
  sparkline, bid/ask depth, and a pricing receipt panel. The
  "Verify this price" button re-runs the open-source Monte Carlo model
  against the anchored snapshot and confirms the on-chain fair value
  reproduces. `/calibration` explains the model methodology; `/operators`
  frames the protocol as B2B pricing + settlement infrastructure.

## Scope And Compliance Framing

This project is a hackathon/devnet implementation of a settlement and
verification pattern. It does not claim production gambling compliance,
does not offer mainnet wagering, does not custody a house book, and does
not set odds as an operator. Markets are peer-funded devnet vaults whose
resolution path is constrained by deterministic TxLINE proof verification.

Any real-value launch would require jurisdiction-specific legal review,
consumer protection review, responsible-gaming controls, production
security review, and a decision about whether the market structure is
legally permissible in each target jurisdiction.

## Honest Limitations

- Current board activity is seeded devnet demo activity, not organic user
  traffic.
- Public board indexing uses Shyft when available and public devnet RPC as
  a fallback; production would need a dedicated indexer or paid indexed RPC.
- Launch templates are intentionally narrow: total goals, total corners
  (TxLINE sports), and price_above (Pyth). New predicates need a
  deterministic mapping to a validator proof.
- Session-key delegation is devnet-proven and scoped by caps/expiry, but
  production mobile custody and recovery UX would need additional review.

## TxLINE Feedback

What worked well:

- The free devnet tier was enough to activate credentials, fetch fixtures,
  fetch score snapshots, and retrieve validation proofs.
- The on-chain validation primitive made the settlement story much stronger
  than a normal off-chain oracle callback.
- **Post-hackathon data access is confirmed live** (verified Aug 3 2026,
  after the World Cup track closed). Guest JWT renewal works without a
  wallet; the fixtures snapshot returns International Friendlies coverage
  (Sept–Nov 2026); scores, historical, validation, and SSE endpoints all
  respond. The winners' announcement that "free data access continues into
  the season" holds — MLS at ~50% now, full Premier League from Aug 21.

Friction:

- The proof and score APIs require careful alignment of network, JWT,
  activated API token, fixture ID, sequence number, stat key, and program ID.
- Devnet indexed account reads are not available on the Shyft free plan, so
  the public board needs a fallback RPC path for judging.
- Demo setup benefits from known-good fixture/sequence/stat examples because
  live match availability may not line up with judging time.
- **The historical-replay window is rolling (~2 weeks to ~6 hours ago),
  not permanent.** The World Cup fixtures we demoed against (e.g.
  `18237038`, FRA-SPA semi-final) now return empty from `/scores/historical`
  and 404 from `/scores/stat-validation`. This is expected: the replay API
  only serves fixtures that finished within the rolling window. The agent's
  `replay` command now auto-discovers a fixture still in window instead of
  defaulting to a stale ID. See `docs/DEVELOPMENT.md` → "TxLINE data access
  & the replay window".
