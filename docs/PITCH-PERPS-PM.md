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

> pm-AMM's own README lists its biggest risk as "centralized
> admin-only resolution." We shipped the fix this week: the vault's
> authority pins the verifier at creation, and the market resolves
> only after that pinned verifier confirms the claim on-chain — same
> AMM, same liquidity, no admin key left to trust, no way to choose
> your own verifier either.

If the pitch does nothing else, it lands this and then *shows* it:
one Explorer transaction holding the proof-verify CPI and the
`resolve_bet_vault` CPI, atomically — flanked by the two landed
transactions where the program REFUSED (a foreign verifier, a
contradicted proof). The failure cases are the evidence.

## Framing (decided 2026-12-01, after outside review)

**This is a settlement layer, not a betting destination.** Bettors
can't feel the difference between a proof and an oracle when the
payout arrives; operators, auditors, and regulators are the ones who
care that the resolution path has no admin key and no substitutable
verifier. The demo never asks "would you bet here" — it shows what
the mechanism enables for a live protocol and names the customer.

## 2:00 pitch/demo act structure

| Time | Beat | Visual |
|---|---|---|
| 0:00–0:20 | **Problem.** Prediction markets grew up on Solana in 2026 and every venue still settles on a trust step: UMA dispute windows, admin keys, an oracle's word. Chainlink cut World's settlement from 2h to 5min — faster trust, still trust. | venue logos → freeze on pm-AMM's "Known limitations: centralized admin-only resolution" |
| 0:20–0:50 | **The week's work.** The vault authority pins the verifier at creation — immutable on-chain binding: validator program, its accounts, the exact claim. pm-AMM makes the vault PDA the market authority; the only resolution door is our program, which checks the caller-supplied verifier against the binding before the proof CPI. | Explorer: the bind tx, the binding account, then the atomic proof-verify + `resolve_bet_vault` tx |
| 0:50–1:20 | **The failure cases are the evidence.** Two landed, reverted transactions: a foreign verifier → `ValidatorNotBound`; a proof that says YES with a claimed NO → `ProofOutcomeMismatch`. Then the valid proof resolves the market. | Explorer: both reverted txs, error codes highlighted, then the successful resolve |
| 1:20–1:40 | **Honest scope, up front.** The demo vault is operator-attested — a desk key signed the observation; the mechanism guarantees who could verify and that the signature checked, not that the number reflects reality. Where the claim is stronger (TxLINE's Merkle-anchored stats on a real fixture), the same instruction takes that proof unchanged. | /pmamm page: trust model in paragraph one, decoded receipt, signing key visible |
| 1:40–2:00 | **Vision + ask.** The resolution layer for anything that needs a verified bool to move money — pm-AMM vaults today, prediction markets, futarchy, data vendors. Operators bring their markets and their oracles; the SDK is the product. | /operators page + failure-case rows |

## Competitive positioning (researched 2026-12-01)

**The resolution market is live and contested.** World launched July 1
in Phantom with Chainlink Data Streams + CRE — its whole pitch is
fixing "sluggish and uncertain resolution outcomes." Polymarket
standardized on Chainlink (Sept 2025). UMA is the human-dispute
incumbent. All of these make resolution *faster* or *smoother* — none
makes it *verifiable*, and none lets a market's own creator pin which
verifier may ever resolve it. Proof-gated settlement is a structurally
different claim, and in Colosseum's whole precedent corpus
(Renaissance→World's Fair) no awarded project has shipped
CPI-proof-gated resolution. The settlement-infra graveyard (Frontier's
~15 unawarded committee reskins) died on thin demos and re-skinned
trust; our differential is deployed + exercised + the trust step
deleted, on a live mainnet AMM, with the failure cases landed as
evidence.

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

- The demo vault is operator-attested: a desk key signed the
  observation. State the trust model before showing the receipt, and
  show the TxLINE Merkle path as the strongest form. Never imply the
  mechanism certifies the observation is true — it certifies WHO could
  verify it and THAT the signature checked.
- The settlement program's upgrade authority is still our deployer key
  (devnet). "No admin key in the market's resolution path" is precise;
  "no admin key exists" is not. Multisig hardening is post-hackathon.
- Devnet demo; real-money betting is a legal question the
  infrastructure path doesn't need answered, but the real-venue pitch
  (pm-AMM mainnet resolution) does eventually. Say devnet, say why.
- All trading volume in the demo is house/devnet. The traction story
  is the operator funnel, not volume numbers.
- Group markets and commitment vaults are out of scope for the week
  (binary vault markets only); say "binary first" rather than hiding it.
- Stat corrections: settlement is final on first valid proof; the
  void-grace fallback covers a missing proof, not an amended result.
  If asked, that's the honest boundary.
- Prior hackathons disclosed: TxODDS (Jul), KeeperHub (Aug),
  AnsemHack (Sept, Clawrena entry with $STOPPAGE token — entry ticket
  scoped, no utility), World's Fair draft (Oct, not submitted).
- Team section must be written, not implied.

## Assets checklist for the submission

- [ ] ≤3 min demo video (act structure above; the atomic resolve tx is
      the climax, the two reverted failure txs are the setup)
- [ ] Public repo + README leading with the week's work (done)
- [ ] Prior-work disclosure section (what predates Dec 1, what the
      week added — the bridge module incl. bind_pmamm_vault, the demo
      vaults, the failure-case txs, the video)
- [ ] Bounty answer: "why the pm-AMM" + integration depth (same
      content as the pitch's pm-AMM beat)
- [ ] Team section written
- [ ] Registration + submission on hackathons.solana.com (edits
      allowed until Dec 8, 4pm ET — submit early, keep editing)
- [ ] Strongest artifact: a TxLINE Merkle-anchored vault settle on a
      real fixture (same instruction, real proof — replace the
      operator-attested demo as the lead if it lands)
