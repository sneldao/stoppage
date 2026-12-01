# Perps & Prediction Markets hackathon — pitch skeleton (working doc)

Submissions due **Dec 8, 2026, 4pm ET**. Judged by World, Phoenix,
Solflare for the Solana Foundation on one question: *"could this be a
real product that people will actually use?"* Scored on real user and
problem, working end-to-end demo, reason it belongs on Solana,
execution. **Judges score only what was built Dec 1–8** — the pm-AMM
resolution layer is the submitted work; everything prior is disclosed
open-source foundation (TxODDS Jul, KeeperHub Aug, AnsemHack Sept,
World's Fair draft Oct). Fit table and window rules: docs/hackathons.md §5.

## The one line

> The pm-AMM's README lists its biggest risk as "centralized
> admin-only resolution." We shipped the fix this week: the market
> resolves only after the settlement program verifies the proof
> on-chain — same AMM, same liquidity, no admin key left to trust.

If the pitch does nothing else, it lands this and then *shows* it:
one Explorer transaction holding the proof-verify CPI and the
`resolve_market` CPI, atomically.

## 2:00 pitch/demo act structure

| Time | Beat | Visual |
|---|---|---|
| 0:00–0:20 | **Problem.** Prediction markets grew up on Solana in 2026 and every venue still settles on a trust step: UMA dispute windows, admin keys, an oracle's word. Chainlink cut World's settlement from 2h to 5min — faster trust, still trust. | venue logos → freeze on pm-AMM's "Known limitations: centralized admin-only resolution" |
| 0:20–0:50 | **The week's work.** The pm-AMM vault launches its market with the vault PDA as authority — their own comment: "resolve_market needs the PDA to sign, which no key can." The only resolution door is `resolve_bet_vault`, gated on `vault.resolver`. We pinned our resolver PDA there: the market resolves through exactly one path — our program, which opens the door only after the bound validator verifies the proof in the same transaction. | Explorer: vault with resolver = Stoppage PDA, then the atomic proof-verify + `resolve_bet_vault` tx, two programs highlighted |
| 0:50–1:20 | **Live demo.** Create a proof-gated pm-AMM market on a real fixture → anyone trades through the AMM (permissionless, 2% fee, real liquidity math) → settlement agent proposes → proof verified on-chain → resolved. Then `claim_winnings` — anyone, permissionless, 1 USDC per token. | live app: market desk → AMM trade → resolution proof panel → Explorer tx |
| 1:20–1:40 | **Why pm-AMM.** Outcome tokens need AMM liquidity matched to their volatility; the paper's uniform-LVR pool is the right curve, and its open SDK is the right surface to build on. The missing piece was resolution — that's ours, and it's the piece their own docs flag. | pm-AMM pool-value curve → the resolver-PDA diagram |
| 1:40–2:00 | **Vision + ask.** The resolution layer for anything that needs a verified bool to move money — pm-AMM markets today, prediction markets, futarchy, data vendors. Operators bring their markets and their oracles; the SDK is the product. | /operators page + receipts board |

## Competitive positioning (researched 2026-12-01)

**The resolution market is live and contested.** World launched July 1
in Phantom with Chainlink Data Streams + CRE — its whole pitch is
fixing "sluggish and uncertain resolution outcomes." Polymarket
standardized on Chainlink (Sept 2025). UMA is the human-dispute
incumbent. All of these make resolution *faster* or *smoother* — none
makes it *verifiable*: the bettor still takes someone's word.
Proof-gated settlement is a structurally different claim, and in
Colosseum's whole precedent corpus (Renaissance→World's Fair) no
awarded project has shipped CPI-proof-gated resolution. The
settlement-infra graveyard (Frontier's ~15 unawarded committee
reskins) died on thin demos and re-skinned trust; our differential is
deployed + exercised + the trust step deleted, on a live mainnet AMM,
in one week.

**Judge handling.** World bet on Chainlink: do not attack it. The line
is "Chainlink made resolution fast; we made it verifiable" — and the
complement framing: oracles can't cryptographically speak to sports
stats or operator data; proofs can. Phoenix (perps CLOB) and Solflare
(wallet) care about the consumer loop: session keys + one-tap claims
are their part of the demo.

## Bounty note (Best use of the pm-AMM, $1K + Backable support)

The integration is genuinely core — the pm-AMM *is* the market
engine; Stoppage is its resolution layer — which satisfies the
eligibility bar ("core part of the product, not a side feature").
But the bounty's biggest judging weight is **traction: users, trades,
volume, fees on the pm-AMM**. A week-old devnet integration will not
win on traction, and self-staged volume is explicitly not our claim.
Enter the bounty (the "why pm-AMM" and "depth of integration" answers
are already our pitch), but build and message for the **main track**;
treat any bounty outcome as upside. Say none of this in the submission.

## Honest asterisks (put them in before judges find them)

- Devnet demo; real-money betting is a legal question the
  infrastructure path doesn't need answered, but the real-venue pitch
  (pm-AMM mainnet resolution) does eventually. Say devnet, say why.
- The resolver PDA is a program key, not a DAO: the trust moved from
  an admin key to "the program code + the proof." That is the claim —
  don't dress it up as decentralization beyond that.
- All trading volume in the demo is house/devnet. The traction story
  is the operator funnel, not volume numbers.
- Group markets and commitment vaults are out of scope for the week
  (binary markets only); say "binary first" rather than hiding it.
- Prior hackathons disclosed: TxODDS (Jul), KeeperHub (Aug), AnsemHack
  (Sept, Clawrena entry with $STOPPAGE token — entry ticket scoped, no
  utility), World's Fair draft (Oct, not submitted).
- Team section must be written, not implied.

## Assets checklist for the submission

- [ ] ≤3 min demo video (act structure above; the atomic resolve tx
      is the climax — real Explorer links on screen)
- [ ] Public repo + README updated to lead with the week's work
- [ ] Prior-work disclosure section (what predates Dec 1, what the
      week added — the bridge module, the demo markets, the video)
- [ ] Bounty answer: "why the pm-AMM" + integration depth (same
      content as the pitch's pm-AMM beat)
- [ ] Team section written
- [ ] Registration + submission on hackathons.solana.com (edits
      allowed until Dec 8, 4pm ET — submit early, keep editing)
- [ ] Devnet tx sigs of the first proof-gated pm-AMM market settle
      recorded in ROADMAP.md and linked from the submission
