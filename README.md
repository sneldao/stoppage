# Stoppage

**Settlement you can verify, not just trust.**

The first settlement primitive where fund release is cryptographically gated
on an on-chain proof verification. A market can resolve only after the
settlement program CPIs into a validator program that verifies the proof
and returns a boolean inside the same transaction that releases the
vault. No oracle's word, no multisig, no admin key — the proof is the
authority.

Oracle-agnostic by contract, demonstrated with three reference
validators: TxLINE's Merkle-proof sports validator, an operator-key
attestation validator (ed25519-precompile-verified) as the reference
custom oracle for operator-chosen data, and a Pyth guardian-verified
price validator (deployed; its devnet feed is currently paused). The
same receipt path, the same atomic settle bundle, three structurally
different oracles.

Built on Solana. Session-key-native for frictionless in-play betting.
Open-source verifiable quant pricing. The reference UI is a betting app;
the product is the settlement layer.

## Why this exists

Every existing sports market protocol on Solana settles from an off-chain
oracle: a multisig signs, a token-staked committee votes, or an admin key
overrides. None can show you the cryptographic proof that the score was 2-1
*and* that the proof was verified inside the transaction that released the
funds. Stoppage can.

The moat is the schlep: encoding TxLINE's borsh types (ScoreStat,
StatTerm, ProofNode, TraderPredicate) into the exact byte format
`validate_stat` expects, aligning fixture IDs / sequence numbers / stat
keys / JWT credentials, building the CPI path that makes proof
verification a settlement precondition, not a courtesy — then doing it
again for a completely different oracle (Pyth's PriceUpdateV2 layout,
pyth-solana-receiver's posting flow, Hermes observation windows). Each
oracle is a separate schlep; the settlement primitive stays the same.
This is painful, un-tutorializable work — which is why no one else has
done it.

A second proof surface runs alongside settlement: a verifiable quant
market-maker. Matchkeeper prices each market from a deterministic,
seeded Monte Carlo model, anchors the quote inputs (snapshot hash +
model version) on-chain in a `PricingReceipt`, and signs the quote with
its Ed25519 key. The "Verify this price" button re-runs the open model
against the anchored snapshot in the browser and confirms the on-chain
fair value reproduces. Web2 sportsbooks cannot do this. The model is
not just open-source — it is reproducible against the exact inputs that
produced the on-chain price.

## What it is

- **Proof-gated settlement** — `resolve_market` CPIs into the market's
  bound validator program (TxLINE for sports, Pyth for prices, or an
  operator's own), reads the boolean return, and emits a proof-carrying
  `MarketResolved` event. A failed proof reverts the entire transaction.
  `settle_from_proof` is permissionless but accepts only the canonical
  receipt PDA. No authority-only settlement path exists.
- **Proof-gated resolution for live protocols** — the settlement program
  is now a resolver inside pm-AMM (the open-source MIT implementation
  of Paradigm's pm-AMM, live on Solana): a Bet Vault whose `resolver`
  is the Stoppage PDA cannot be resolved by any key — pm-AMM itself
  makes the vault PDA the market authority — and the vault authority
  pins the verifier at creation with an immutable on-chain binding
  (validator program, its accounts, the exact claim). Only a verified
  proof from the pinned verifier resolves the market, in the same
  transaction. Runnable desk: [examples/pm-amm-desk](./examples/pm-amm-desk);
  in-app surface: `/pmamm`.
- **Session-key betting** — delegate once, bet during the match with no
  popup per stake. The session key actually signs (not decorative
  delegation); `signWithSessionKey` uses the local keypair, full stop.
- **Protocol, not sportsbook** — peer-funded vaults; no house book, no
  odds-setting. Odds are derived from vault balances.
- **Proof-first UI** — every resolution shows the decoded receipt, the
  validator verdict, and the Explorer link — including the landed
  failure transactions (a foreign verifier, or a proof that
  contradicts the claim, reverts on-chain). Matchkeeper quotes are
  reproducible in-browser.
- **Operator-facing** — the settlement program + SDK are designed as
  infrastructure that other betting protocols, futarchy platforms, or
  prediction markets can integrate. The reference UI proves the loop;
  the SDK is the product surface for operators.

Differentiators, demo script, and judge-facing proof links: [docs/SUBMISSION.md](./docs/SUBMISSION.md).
Design and module boundaries: [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md).
Strategic direction and expansion path: [docs/ROADMAP.md](./docs/ROADMAP.md).

## Quickstart

```bash
npm install
cp apps/web/.env.local.example apps/web/.env.local   # Helius, Shyft, TxLINE
npm run dev                                          # web on :3000
npm run anchor:build
```

Agent (dry-run replay — auto-discovers a fixture in TxLINE's replay window):

```bash
npx tsx apps/agent/src/index.ts replay
```

Full toolchain, deploy, and agent ops: [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md).

## Documentation

| Doc | Contents |
|---|---|
| [ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Core flow, session keys, module boundaries |
| [DEVELOPMENT.md](./docs/DEVELOPMENT.md) | Toolchain, commands, deploy, env |
| [ROADMAP.md](./docs/ROADMAP.md) | Strategic direction, milestones, status, icebox, risks |
| [SUBMISSION.md](./docs/SUBMISSION.md) | Demo script, proof txs, TxLINE usage |
| [OBSERVABILITY.md](./docs/OBSERVABILITY.md) | SigNoz / OpenTelemetry for the agent |
| [hackathons.md](./docs/hackathons.md) | Hackathon fit notes (KeeperHub, SigNoz) |
| [PITCH-WORLDSFAIR.md](./docs/PITCH-WORLDSFAIR.md) | Colosseum pitch skeleton, GTM, assets checklist |

Working rules for contributors: [CLAUDE.md](./CLAUDE.md).

## Jev live reads (advisory)

The match room shows live momentum reads from TypeSafe's Jev (a System
One evaluation model): each feed tick sends one request with four
parallel questions — goal pressure, corners pressure, chaos, feed
anomaly — rendered beside the deterministic proof path as a
fast-guess / slow-proof split screen.

Boundaries that keep the differentiator intact:

- Jev narrates momentum; it never creates a market, never verifies a
  proof, and never gates betting or settlement. Settlement truth stays
  on-chain (`resolve_market` CPI → receipt → `settle_from_proof`).
- Resolution path: Vercel AI Gateway (`AI_GATEWAY_API_KEY`, model
  `typesafe-ai/jev`) → direct TypeSafe API (`TYPESAFE_API_KEY`) →
  labeled heuristic fallback. The UI always shows which path served the
  read. Both keys are server-only.
- Web layer only: `apps/web/app/api/jev-mind/route.ts` + `apps/web/components/JevMind.tsx`.
  No agent, SDK, or program changes. Proof cards co-brand the stack
  (Stoppage · TxLINE · Jev via Vercel) for the partnership surface.

## Compliance

Escrow and payout logic tied to real-world outcomes may trigger gambling
regulation if taken past devnet/hackathon scope. Nothing here is legal
advice — see the compliance section in [docs/SUBMISSION.md](./docs/SUBMISSION.md).
