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

## Submission draft (copy-paste-ready, edit until close)

**Tagline (one line):**
The resolution layer for pm-AMM: prediction markets whose outcomes
are gated by on-chain proof, not an admin key.

**Short description:**

pm-AMM — the open-source implementation of Paradigm's pm-AMM design,
live on Solana — lists its own top risk as "centralized admin-only
resolution (no oracle/timelock/dispute)". Every market built on it
inherits that hole: one key decides what happened, and nothing binds
the oracle to the market.

This week we shipped the fix as a settlement program on devnet:

1. The vault authority pins the verifier at creation — immutably,
   on-chain: the validator program, its accounts, and the exact claim.
2. pm-AMM makes the vault PDA the market authority, so no key can
   resolve the market at all.
3. The only resolution door is our program, which signs the resolve
   CPI solely after the pinned verifier confirms the pinned claim —
   inside the same transaction.

The failure cases are landed on-chain as reverted transactions: a
foreign verifier is rejected (ValidatorNotBound); a proof that
contradicts the claim is rejected (ProofOutcomeMismatch). You can
inspect all of it.

**Use it right now** (devnet, test money): the desk is live at
https://stoppage.sportwarren.com/pmamm — one click for a burner
wallet, one click for free devnet funds, and you are trading
Manchester City vs Chelsea, a real fixture whose resolution is bound
to TxLINE's Merkle-anchored stats. No operator key anywhere in the
loop — check the binding yourself on any vault row. Tottenham vs
Arsenal resolved the same way on December 7. Judges can commit any
time before kickoff (Dec 12, 17:30 UTC); the proof-gated resolution
lands during judging week, and winnings claim in the same UI.

Why Solana: the atomic proof-verify + resolve in a single transaction
— the CPI chain that makes the trust step physically impossible to
skip — only exists here.

**What's new (Dec 1–8 window):** the entire pm-AMM resolution layer:
`resolve_pmamm_vault` and `bind_pmamm_vault` instructions in the
settlement program, the verifier-binding mechanism, the interactive
/pmamm desk (burner wallets, faucet proxy, commit/positions/claim),
the two TxLINE-bound vaults on real fixtures, all devnet evidence.

**Disclosed prior work (open-source foundation):** the settlement
program's oracle-agnostic proof-verification scaffolding, the sports
desk app, TxLINE client and validator integrations — built
Jul–Oct 2026 for earlier hackathons (TxODDS/Superteam, KeeperHub,
AnsemHack, World's Fair draft), all public in the same repo.

**Links:**
- Live product: https://stoppage.sportwarren.com/pmamm
- Repo: https://github.com/sneldao/stoppage
- Demo video: [add when recorded]
- pm-AMM (the protocol this resolves for): https://github.com/EwanSpark/pm-amm

---

## 2:00 pitch/demo act structure (revised 2026-12-05 — interaction first)

The video opens with use, not mechanism. Judges are consumer-product
operators (Solflare Perps = Phoenix in-wallet; World = consumer
prediction market at 1M-waitlist scale); every Stocklana winner was
usable in the first minute. Record only after the interactive loop
lands on /pmamm.

| Time | Beat | Visual |
|---|---|---|
| 0:00–0:25 | **Use it.** A person — not a CLI — trades the live vault: burner wallet in one click, in-app faucet, commit YES in under 60 seconds, position visible. Narration: "this market has no admin key. No one can resolve it — not me, not the operator, not a multisig." | screen recording of /pmamm: connect → faucet → commit → position, unedited |
| 0:25–0:45 | **Problem.** Every prediction market on Solana settles on a trust step: UMA dispute windows, admin keys, an oracle's word. pm-AMM's own README names it: "centralized admin-only resolution." Every consumer app built on it this week inherits the hole — their own READMEs disclose it. | freeze on pm-AMM's limitation line |
| 0:45–1:10 | **The mechanism.** The vault authority pins the verifier at creation — immutable on-chain binding: validator program, its accounts, the exact claim. pm-AMM makes the vault PDA the market authority; the only resolution door is our program, which signs only after the bound verifier confirms the bound claim — inside the same transaction. | Explorer: the binding account, then the atomic proof-verify + `resolve_bet_vault` tx |
| 1:10–1:30 | **The failure cases are the evidence.** Two landed, reverted transactions: foreign verifier → `ValidatorNotBound`; contradicting proof → `ProofOutcomeMismatch`. Then watch the live vault resolve — the viewer's own position settles, claimable in the same UI they just used. | reverted txs, then the resolution landing in the UI, then claim |
| 1:30–1:45 | **Honest scope.** Operator-attested demo vaults say who verified, not that the number is true — the TxLINE Merkle-anchored vaults are the strong form: Tottenham vs Arsenal resolved on-chain from the anchored proof (the resolution this video just showed), Manchester City vs Chelsea live for judges all week. Devnet, and why. | /pmamm trust note, TxLINE vault rows |
| 1:45–2:00 | **Vision + ask.** The resolution layer for anything that needs a verified bool to move money — operators bring markets and oracles; the SDK is the product. Judges can trade the live vaults all week; resolution happens while they watch. | /operators page + the live-vaults strip |

**The closing beat (do not name competitors):** judges who read three
pm-AMM submissions this week will read the same disclosed limitation
in each — resolution by a trusted key. This submission is the one
that closes it. Let them notice; never say it.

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
