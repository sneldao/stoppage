/**
 * Settlement program instruction builders.
 *
 * buildResolveMarketIx builds the resolve_market instruction that CPIs
 * into an operator's validator program. Oracle-agnostic at the contract
 * level: the validator program id and the readonly anchor accounts it
 * reads are passed in `remaining_accounts`. The SDK keeps TxLINE's
 * `validate_stat` borsh-encoding as a reference adapter; an operator's
 * own validator implements the same shape (returns 1-byte bool from a
 * CPI).
 *
 * The TxLINE types are serialized manually using borsh conventions:
 *   - integers: little-endian
 *   - bool: 1 byte (0/1)
 *   - Option<T>: 1 byte (0=None, 1=Some) + T
 *   - Vec<T>: 4 bytes length (LE) + items
 *   - [u8; 32]: 32 raw bytes
 *   - enums: 1 byte variant index + variant fields
 */

import { PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";
import type { AccountMeta } from "@solana/web3.js";
import { SETTLEMENT_PROGRAM_ID } from "./programIds";

// TxLINE validate_stat instruction discriminator (from the TxLINE IDL).
// The settlement program no longer prepends this — the SDK's TxLINE
// oracle adapter does, since the contract is now oracle-agnostic.
const TXLINE_VALIDATE_STAT_DISCRIMINATOR = Buffer.from([
  107, 197, 232, 90, 191, 136, 105, 185,
]);

/**
 * Reference oracle program IDs. Operators building with the SDK can use
 * these to bind markets to the TxLINE oracle without importing
 * @stoppage/txline directly. The settlement program is oracle-agnostic —
 * any validator program works — but TxLINE is the reference integration.
 */
export const TXLINE_ORACLE_PROGRAM_IDS: Record<string, string> = {
  devnet: "6pW64gN1s2uqjHkn1unFeEjAwJkPGHoppGvS715wyP2J",
  mainnet: "9ExbZjAapQww1vfcisDmrngPinHTEfpjYRWMunJgcKaA",
};

/** Default oracle for devnet (TxLINE). Used by the web app and demo scripts. */
export const DEFAULT_ORACLE = new PublicKey(TXLINE_ORACLE_PROGRAM_IDS.devnet);

// ── TxLINE type encoders ────────────────────────────────────────────

/**
 * ProofNode as expected by the on-chain program:
 *   hash: [u8; 32] (32 bytes)
 *   is_right_sibling: bool (1 byte)
 * Total: 33 bytes per node.
 */
function encodeProofNode(node: { hash: Uint8Array; isRightSibling: boolean }): Buffer {
  const buf = Buffer.alloc(33);
  buf.set(node.hash, 0);
  buf.writeUInt8(node.isRightSibling ? 1 : 0, 32);
  return buf;
}

function encodeVec(items: Buffer[]): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32LE(items.length, 0);
  return Buffer.concat([len, ...items]);
}

function encodeI64(val: number): Buffer {
  const buf = Buffer.alloc(8);
  // Use BigInt for an obvious, full-range i64 two's-complement encoding.
  // Number is safe for the timestamps we send; BigInt.asIntN keeps any
  // out-of-range value in the i64 ring and asUintN lets us read the bytes.
  const n = BigInt.asUintN(64, BigInt.asIntN(64, BigInt(val)));
  for (let i = 0; i < 8; i++) {
    buf[i] = Number((n >> BigInt(i * 8)) & BigInt(0xff));
  }
  return buf;
}

function encodeI32(val: number): Buffer {
  const buf = Buffer.alloc(4);
  buf.writeInt32LE(val, 0);
  return buf;
}

function encodeU32(val: number): Buffer {
  const buf = Buffer.alloc(4);
  buf.writeUInt32LE(val, 0);
  return buf;
}

function encodeU8(val: number): Buffer {
  return Buffer.from([val & 0xff]);
}

function encodeBool(val: boolean): Buffer {
  return Buffer.from([val ? 1 : 0]);
}

function encodeOption<T>(val: T | null | undefined, encoder: (v: T) => Buffer): Buffer {
  if (val === null || val === undefined) {
    return Buffer.from([0]);
  }
  return Buffer.concat([Buffer.from([1]), encoder(val)]);
}

// ── TxLINE type structs ─────────────────────────────────────────────

interface ScoreStat {
  key: number; // u32
  value: number; // i32
  period: number; // i32
}

interface ScoresUpdateStats {
  updateCount: number; // i32
  minTimestamp: number; // i64
  maxTimestamp: number; // i64
}

interface ScoresBatchSummary {
  fixtureId: number; // i64
  updateStats: ScoresUpdateStats;
  eventsSubTreeRoot: Uint8Array; // [u8; 32]
}

interface ProofNode {
  hash: Uint8Array; // [u8; 32]
  isRightSibling: boolean;
}

interface StatTerm {
  statToProve: ScoreStat;
  eventStatRoot: Uint8Array; // [u8; 32]
  statProof: ProofNode[];
}

enum Comparison {
  GreaterThan = 0,
  LessThan = 1,
  EqualTo = 2,
}

interface TraderPredicate {
  threshold: number; // i32
  comparison: Comparison;
}

enum BinaryExpression {
  Add = 0,
  Subtract = 1,
}

// ── Encoders for structs ────────────────────────────────────────────

function encodeScoreStat(s: ScoreStat): Buffer {
  return Buffer.concat([encodeU32(s.key), encodeI32(s.value), encodeI32(s.period)]);
}

function encodeScoresUpdateStats(s: ScoresUpdateStats): Buffer {
  return Buffer.concat([
    encodeI32(s.updateCount),
    encodeI64(s.minTimestamp),
    encodeI64(s.maxTimestamp),
  ]);
}

function encodeScoresBatchSummary(s: ScoresBatchSummary): Buffer {
  return Buffer.concat([
    encodeI64(s.fixtureId),
    encodeScoresUpdateStats(s.updateStats),
    Buffer.from(s.eventsSubTreeRoot),
  ]);
}

function encodeStatTerm(s: StatTerm): Buffer {
  return Buffer.concat([
    encodeScoreStat(s.statToProve),
    Buffer.from(s.eventStatRoot),
    encodeVec(s.statProof.map(encodeProofNode)),
  ]);
}

function encodeTraderPredicate(p: TraderPredicate): Buffer {
  return Buffer.concat([encodeI32(p.threshold), encodeU8(p.comparison)]);
}

function encodeBinaryExpression(e: BinaryExpression): Buffer {
  return encodeU8(e);
}

// ── validate_stat instruction data builder ──────────────────────────

/**
 * Build the instruction data for TxLINE's validate_stat instruction.
 *
 * This is the data AFTER the 8-byte discriminator (the settlement
 * program prepends the discriminator). The args are:
 *   ts: i64
 *   fixture_summary: ScoresBatchSummary
 *   fixture_proof: Vec<ProofNode>
 *   main_tree_proof: Vec<ProofNode>
 *   predicate: TraderPredicate
 *   stat_a: StatTerm
 *   stat_b: Option<StatTerm>
 *   op: Option<BinaryExpression>
 */
export function buildValidateStatData(params: {
  ts: number;
  fixtureSummary: ScoresBatchSummary;
  fixtureProof: ProofNode[];
  mainTreeProof: ProofNode[];
  predicate: TraderPredicate;
  statA: StatTerm;
  statB?: StatTerm | null;
  op?: BinaryExpression | null;
}): Buffer {
  return Buffer.concat([
    encodeI64(params.ts),
    encodeScoresBatchSummary(params.fixtureSummary),
    encodeVec(params.fixtureProof.map(encodeProofNode)),
    encodeVec(params.mainTreeProof.map(encodeProofNode)),
    encodeTraderPredicate(params.predicate),
    encodeStatTerm(params.statA),
    encodeOption(params.statB ?? null, encodeStatTerm),
    encodeOption(params.op ?? null, encodeBinaryExpression),
  ]);
}

// ── resolve_market instruction builder ──────────────────────────────

/**
 * Derive the daily_scores_merkle_roots PDA for TxLINE.
 *
 * Seeds: ["daily_scores_roots", epoch_day_u16_le]
 */
export function deriveDailyScoresRootsPda(
  txlineProgramId: PublicKey,
  epochDay: number
): [PublicKey, number] {
  const seed = Buffer.alloc(2);
  seed.writeUInt16LE(epochDay, 0);
  return PublicKey.findProgramAddressSync(
    [Buffer.from("daily_scores_roots"), seed],
    txlineProgramId
  );
}

/** One immutable proof receipt is created for each resolved market. */
export function deriveResolutionPda(market: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("resolution"), market.toBuffer()],
    new PublicKey(SETTLEMENT_PROGRAM_ID)
  );
}

/**
 * Build the resolve_market instruction for the settlement program.
 *
 * Oracle-agnostic: the validator program id and its readonly accounts
 * are passed via remaining_accounts. The caller is responsible for
 * building the complete validator instruction data (discriminator + args).
 *
 * For TxLINE, use buildTxlineValidateStatData which includes the discriminator.
 *
 * @param resolver - The keeper/agent wallet (permissionless)
 * @param market - The market account to resolve
 * @param validatorProgram - The oracle validator program id
 * @param validatorAccounts - Readonly accounts the validator reads (e.g., merkle roots)
 * @param statement - The human-readable statement (e.g., "total_goals_over:2.5:FRA-SPA")
 * @param merkleRoot - The anchored Merkle root (32 bytes)
 * @param outcome - 0=YES, 1=NO
 * @param validatorIxData - Complete validator instruction data (discriminator + args)
 */
export function buildResolveMarketIx(
  resolver: PublicKey,
  market: PublicKey,
  validatorProgram: PublicKey,
  validatorAccounts: PublicKey[],
  statement: string,
  merkleRoot: Uint8Array,
  outcome: number,
  validatorIxData: Buffer
): TransactionInstruction {
  // Anchor discriminator for resolve_market (from the IDL).
  // sha256("global:resolve_market")[0..8]
  const discriminator = Buffer.from([155, 23, 80, 173, 46, 74, 23, 239]);

  const statementBuf = Buffer.from(statement, "utf8");
  const merkleRootBuf = Buffer.from(merkleRoot);

  // Borsh String = 4 bytes length (LE) + UTF8 bytes
  const statementEncoded = Buffer.concat([
    encodeU32(statementBuf.length),
    statementBuf,
  ]);
  // Borsh Vec<u8> = 4 bytes length (LE) + bytes
  const validatorDataEncoded = Buffer.concat([
    encodeU32(validatorIxData.length),
    validatorIxData,
  ]);

  const data = Buffer.concat([
    discriminator,
    statementEncoded, // String
    merkleRootBuf, // [u8; 32]
    encodeU8(outcome), // u8
    validatorDataEncoded, // Vec<u8>
  ]);

  const keys = [
    { pubkey: resolver, isSigner: true, isWritable: true },
    { pubkey: market, isSigner: false, isWritable: true },
    { pubkey: deriveResolutionPda(market)[0], isSigner: false, isWritable: true },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    // remaining_accounts: validator program first, then its readonly accounts
    { pubkey: validatorProgram, isSigner: false, isWritable: false },
    ...validatorAccounts.map((acc) => ({
      pubkey: acc,
      isSigner: false,
      isWritable: false,
    })),
  ];

  return new TransactionInstruction({
    programId: new PublicKey(SETTLEMENT_PROGRAM_ID),
    data,
    keys,
  });
}

/**
 * Build the complete instruction data for TxLINE's validate_stat,
 * including the 8-byte discriminator. Use this with buildResolveMarketIx
 * when settling against the TxLINE oracle.
 *
 * @param params - The validate_stat parameters (same as before)
 * @returns Complete instruction data (discriminator + borsh args)
 */
export function buildTxlineValidateStatData(params: {
  ts: number;
  fixtureSummary: ScoresBatchSummary;
  fixtureProof: ProofNode[];
  mainTreeProof: ProofNode[];
  predicate: TraderPredicate;
  statA: StatTerm;
  statB?: StatTerm | null;
  op?: BinaryExpression | null;
}): Buffer {
  return Buffer.concat([
    TXLINE_VALIDATE_STAT_DISCRIMINATOR,
    buildValidateStatData(params),
  ]);
}

// ── Re-export types ─────────────────────────────────────────────────

export { Comparison, BinaryExpression };
export type { ScoreStat, ScoresBatchSummary, ProofNode, StatTerm, TraderPredicate };

// ── Statement rendering ─────────────────────────────────────────────
//
// Attestation settlements carry a signed statement string —
// "<stat>_<op>:<threshold>:<ref>" — e.g. "sol_above:118:1790971200",
// "total_punts_over:7:sun-punts", "total_goals_over:2:tsdb:18041420".
// Operators define their own stat names; the grammar is the shared part.
// These renderers turn the machine statement into readable copy. Both
// the agent (ledger labels) and the web app (proof panel, toasts) use
// them — one parser, no drifting per-surface regexes.

const STATEMENT_RE = /^([a-z0-9_]+?)_(over|under|above|below|equals):(-?[\d.]+):(.+)$/i;

/** "sol_above:118:1790971200" → "SOL/USD above $118 · 2 Oct 20:00 UTC".
 *  Returns null when the statement is off-grammar (caller keeps raw). */
export function formatStatement(statement: string): string | null {
  const m = STATEMENT_RE.exec(statement);
  if (!m) return null;
  const [, stat, op, threshold, ref] = m;
  const statLabel = stat === "sol" ? "SOL/USD" : stat.replace(/_/g, " ");
  const opWord = op === "equals" ? "equals" : op;
  const prefix = stat === "sol" ? "$" : "";
  const refLabel = formatStatementRef(ref);
  return `${statLabel} ${opWord} ${prefix}${threshold}${refLabel ? ` · ${refLabel}` : ""}`;
}

function formatStatementRef(ref: string): string | null {
  if (/^\d{9,}$/.test(ref)) {
    return new Date(Number(ref) * 1000)
      .toUTCString()
      .replace(/^[A-Za-z]{3}, /, "")
      .replace(/ GMT$/, " UTC")
      .replace(/:(\d{2}) (?=UTC$)/, " ");
  }
  if (ref.startsWith("tsdb:")) return null; // event id is plumbing, not copy
  return ref;
}

/** "SOL/USD:1790971200" → "SOL/USD window · 2 Oct 20:00 UTC";
 *  "SOL/USD:W2026-40" → "SOL/USD week W2026-40". */
export function formatPriceMatchId(matchId: string): string {
  const m = /^([A-Z]+\/[A-Z]+):(.+)$/.exec(matchId);
  if (!m) return matchId;
  const [, pair, ref] = m;
  if (ref.startsWith("W")) return `${pair} week ${ref}`;
  const ts = formatStatementRef(ref);
  return ts ? `${pair} window · ${ts}` : matchId;
}

// ── resolve_pmamm_vault instruction builder (pm-AMM bridge) ─────────
//
// The pm-AMM Bet Vault v2 flow (github.com/EwanSpark/pm-amm, program
// live on devnet + mainnet under the same id): an operator creates a
// vault with initialize_bet_vault(resolver = PMAMM_RESOLVER_PDA),
// anyone commits, and launch_bet_vault creates the AMM market with the
// vault PDA as market.authority — so no key can ever resolve it. The
// market's only resolution door is resolve_bet_vault, gated on
// vault.resolver: the Stoppage resolver PDA. This builder targets the
// settlement program's resolve_pmamm_vault, which verifies the proof
// first and signs the vault CPI only on a verified proof.

/** pm-AMM program id — identical on devnet and mainnet. */
export const PM_AMM_PROGRAM_ID = "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y";

/** pm-AMM devnet mock USDC (6 decimals). Mainnet uses real USDC. */
export const PM_AMM_DEVNET_COLLATERAL = "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ";

/**
 * The Stoppage resolver PDA: the key operators pin as a Bet Vault's
 * `resolver`. Holds no funds and no role except signing the vault's
 * resolve_bet_vault CPI after the settlement program has verified a
 * proof on-chain.
 */
export function derivePmammResolverPda(): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("pmamm_resolver")],
    new PublicKey(SETTLEMENT_PROGRAM_ID)
  );
}

/**
 * Build the resolve_pmamm_vault instruction for the settlement
 * program.
 *
 * The proof-verify contract is identical to buildResolveMarketIx: the
 * validator program id and its readonly accounts ride in
 * remaining_accounts, and the caller supplies the complete validator
 * instruction data (discriminator + args, e.g.
 * buildTxlineValidateStatData).
 *
 * @param resolver - The keeper/agent wallet (permissionless)
 * @param betVault - The pm-AMM BetVault account (resolver must be the
 *                   Stoppage PDA; enforced inside the vault CPI)
 * @param market - The AMM market the vault launched
 * @param validatorProgram - The oracle validator program id
 * @param validatorAccounts - Accounts the validator reads. Plain
 *   PublicKeys map to readonly non-signer metas; pass AccountMeta
 *   objects when the validator needs a signer or writable account
 *   (e.g. TxLINE validate_stat_v4's `user`).
 * @param statement - The human-readable statement being proven
 * @param merkleRoot - The anchored Merkle root (32 bytes)
 * @param winningSide - pm-AMM Side: 0 = Yes (claim holds), 1 = No
 * @param validatorIxData - Complete validator instruction data
 */
export function buildResolvePmammVaultIx(
  resolver: PublicKey,
  betVault: PublicKey,
  market: PublicKey,
  validatorProgram: PublicKey,
  validatorAccounts: Array<PublicKey | AccountMeta>,
  statement: string,
  merkleRoot: Uint8Array,
  winningSide: number,
  validatorIxData: Buffer
): TransactionInstruction {
  // sha256("global:resolve_pmamm_vault")[0..8]
  const discriminator = Buffer.from([1, 223, 20, 197, 39, 84, 245, 24]);

  const statementBuf = Buffer.from(statement, "utf8");
  const statementEncoded = Buffer.concat([
    encodeU32(statementBuf.length),
    statementBuf,
  ]);
  const validatorDataEncoded = Buffer.concat([
    encodeU32(validatorIxData.length),
    validatorIxData,
  ]);

  const data = Buffer.concat([
    discriminator,
    statementEncoded, // String
    Buffer.from(merkleRoot), // [u8; 32]
    encodeU8(winningSide), // u8 (pm-AMM Side: 0=Yes, 1=No)
    validatorDataEncoded, // Vec<u8>
  ]);

  const keys = [
    { pubkey: resolver, isSigner: true, isWritable: true },
    { pubkey: derivePmammResolverPda()[0], isSigner: false, isWritable: false },
    { pubkey: betVault, isSigner: false, isWritable: true },
    { pubkey: market, isSigner: false, isWritable: true },
    // pm_amm_program sits between market and binding in the Rust
    // accounts struct — Anchor matches accounts positionally.
    { pubkey: new PublicKey(PM_AMM_PROGRAM_ID), isSigner: false, isWritable: false },
    { pubkey: derivePmammBindingPda(betVault)[0], isSigner: false, isWritable: false },
    { pubkey: deriveResolutionPda(market)[0], isSigner: false, isWritable: true },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    // remaining_accounts: validator program first, then the accounts it
    // reads — signer/writable flags forwarded per entry so validators
    // needing a writable signer still work.
    { pubkey: validatorProgram, isSigner: false, isWritable: false },
    ...validatorAccounts.map((acc) =>
      acc instanceof PublicKey
        ? { pubkey: acc, isSigner: false, isWritable: false }
        : acc
    ),
  ];

  return new TransactionInstruction({
    programId: new PublicKey(SETTLEMENT_PROGRAM_ID),
    data,
    keys,
  });
}

/**
 * Build the one-time init_pmamm_resolver instruction: create the
 * resolver PDA as a rent-exempt marker account (~0.0015 SOL from the
 * payer). Idempotent at the caller — skip if the PDA already exists.
 * The PDA must exist before it can ride in a resolve_pmamm_vault
 * transaction.
 */
export function buildInitPmammResolverIx(payer: PublicKey): TransactionInstruction {
  // sha256("global:init_pmamm_resolver")[0..8]
  const discriminator = Buffer.from([222, 122, 230, 184, 156, 9, 129, 230]);
  const [resolverPda] = derivePmammResolverPda();
  return new TransactionInstruction({
    programId: new PublicKey(SETTLEMENT_PROGRAM_ID),
    data: discriminator,
    keys: [
      { pubkey: payer, isSigner: true, isWritable: true },
      { pubkey: resolverPda, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
  });
}

// ── pm-AMM vault binding (the verifier pin) ─────────────────────────
//
// resolve_pmamm_vault is oracle-agnostic exactly like resolve_market,
// but unlike the market program a pm-AMM vault carries no oracle field
// — so the binding is the missing half of the contract: the vault
// authority pins, once and immutably, WHICH validator program (and
// which anchor accounts it reads) may ever verify a proof for their
// vault, and the exact claim statement. The resolve instruction fails
// any caller-supplied validator, anchors, or statement that don't
// match the binding — a fake program returning [1] or a self-signed
// observation against an attacker's own config PDA cannot resolve
// someone else's vault.

/** Binding PDA seeds: ["pmamm_bind", vault]. */
export function derivePmammBindingPda(vault: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("pmamm_bind"), vault.toBuffer()],
    new PublicKey(SETTLEMENT_PROGRAM_ID)
  );
}

/**
 * Build bind_pmamm_vault: the vault authority pins the vault's
 * verifier, its readonly anchor accounts, and the claim statement.
 * One-time and immutable on-chain (init only); a mis-bind means a new
 * vault.
 */
export function buildBindPmammVaultIx(
  authority: PublicKey,
  vault: PublicKey,
  statement: string,
  validatorProgram: PublicKey,
  anchorAccounts: PublicKey[]
): TransactionInstruction {
  // sha256("global:bind_pmamm_vault")[0..8]
  const discriminator = Buffer.from([117, 84, 128, 72, 243, 70, 127, 103]);

  const statementBuf = Buffer.from(statement, "utf8");
  const data = Buffer.concat([
    discriminator,
    encodeU32(statementBuf.length),
    statementBuf, // String
    validatorProgram.toBuffer(), // Pubkey
    encodeU32(anchorAccounts.length), // Vec<Pubkey>
    Buffer.concat(anchorAccounts.map((a) => a.toBuffer())),
  ]);

  const keys = [
    { pubkey: authority, isSigner: true, isWritable: true },
    { pubkey: vault, isSigner: false, isWritable: false },
    { pubkey: derivePmammBindingPda(vault)[0], isSigner: false, isWritable: true },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
  ];

  return new TransactionInstruction({
    programId: new PublicKey(SETTLEMENT_PROGRAM_ID),
    data,
    keys,
  });
}

// ── TxLINE V4 proof-gated flow ──────────────────────────────────────
//
// Live devnet TxLINE (v1.5.17) uses a 3-step flow:
//   1. book_fixture           — user pays TxL tokens for a fixture ticket
//   2. validate_fixture_for_tree — stage a worker ticket (fixture summary)
//   3. Ed25519 + validate_stat_v4 — the backend-admin-signed proof gates
//      settlement; close_worker_ticket reclaims rent afterwards.
//
// Layouts below are the exact Anchor IDL shapes from txoracle.json
// v1.5.17 (devnet 6pW64gN1…wyP2J).

/** Backend admin key that signs book-fixture quotes and V4 proofs. */
export const TXLINE_BACKEND_ADMIN_PUBKEYS = {
  devnet: "Ah5xwzHxRYBBV3BWHDCHdfzQJfBehzGQcc7A9QX1DLUB",
  mainnet: "4nKMUKBLC3Th2dkFi3WFSoQc2xBCTLrmPFUmtauE8RMc",
} as const;

/** TxL Token-2022 mints used by book_fixture. */
export const TXLINE_TOKEN_MINTS = {
  devnet: "4Zao8ocPhmMgq7PdsYWyxvqySMGx7xb9cMftPMkEokRG",
  mainnet: "Zhw9TVKp68a1QrftncMSd6ELXKDtpVMNuMGr1jNwdeL",
} as const;

/** TxLINE domain id for the scores tree (worker_ticket seed). */
export const TXLINE_SCORES_DOMAIN = 1;

/** Sysvar instructions account (Ed25519 sig index checks). */
const SYSVAR_INSTRUCTIONS_PUBKEY_LOCAL = new PublicKey(
  "Sysvar1nstructions1111111111111111111111111"
);
const TOKEN_2022_PROGRAM_ID_LOCAL = new PublicKey(
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
);
const ASSOCIATED_TOKEN_PROGRAM_ID_LOCAL = new PublicKey(
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
);

function encodeI64v(val: number | bigint): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeBigInt64LE(BigInt(val), 0);
  return buf;
}

function encodeU16(val: number): Buffer {
  const buf = Buffer.alloc(2);
  buf.writeUInt16LE(val, 0);
  return buf;
}

// ── V4 PDAs ─────────────────────────────────────────────────────────

/** ["fixture_ticket", user, u32le(fixtureId)] */
export function deriveTxlineFixtureTicketPda(
  programId: PublicKey,
  user: PublicKey,
  fixtureId: number
): [PublicKey, number] {
  const seed = Buffer.alloc(4);
  seed.writeUInt32LE(fixtureId, 0);
  return PublicKey.findProgramAddressSync(
    [Buffer.from("fixture_ticket"), user.toBuffer(), seed],
    programId
  );
}

/** ["worker_ticket", user, u8(domain), u16le(workerId)] */
export function deriveTxlineWorkerTicketPda(
  programId: PublicKey,
  user: PublicKey,
  domain: number,
  workerId: number
): [PublicKey, number] {
  const id = Buffer.alloc(2);
  id.writeUInt16LE(workerId, 0);
  return PublicKey.findProgramAddressSync(
    [Buffer.from("worker_ticket"), user.toBuffer(), Buffer.from([domain]), id],
    programId
  );
}

/** ["token_treasury_v2"] */
export function deriveTxlineTokenTreasuryPda(
  programId: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("token_treasury_v2")],
    programId
  );
}

// ── V4 encoders & instruction builders ──────────────────────────────

/**
 * BookFixturePayload: user(32) || u32le(fixtureId) || u32le(price) ||
 * i64le(ts) || i64le(validity) — 56 bytes. This exact byte string is
 * what the backend admin's Ed25519 signature covers.
 */
export function encodeTxlineBookFixturePayload(payload: {
  user: PublicKey;
  fixtureId: number;
  price: number;
  ts: number | bigint;
  validity: number | bigint;
}): Buffer {
  return Buffer.concat([
    payload.user.toBuffer(),
    encodeU32(payload.fixtureId),
    encodeU32(payload.price),
    encodeI64v(payload.ts),
    encodeI64v(payload.validity),
  ]);
}

/**
 * book_fixture — sha256("global:book_fixture")[0..8] +
 * BookFixturePayload. The ed25519 sig-verify instruction must sit
 * immediately before this ix in the transaction.
 */
export function buildTxlineBookFixtureIx(params: {
  programId: PublicKey;
  user: PublicKey;
  tokenMint: PublicKey;
  userTokenAccount: PublicKey;
  tokenTreasuryVault: PublicKey;
  payload: {
    user: PublicKey;
    fixtureId: number;
    price: number;
    ts: number | bigint;
    validity: number | bigint;
  };
}): TransactionInstruction {
  const discriminator = Buffer.from([48, 127, 234, 70, 187, 214, 206, 109]);
  const [fixtureTicketPda] = deriveTxlineFixtureTicketPda(
    params.programId,
    params.user,
    params.payload.fixtureId
  );
  const [tokenTreasuryPda] = deriveTxlineTokenTreasuryPda(params.programId);
  return new TransactionInstruction({
    programId: params.programId,
    data: Buffer.concat([discriminator, encodeTxlineBookFixturePayload(params.payload)]),
    keys: [
      { pubkey: params.user, isSigner: true, isWritable: true },
      { pubkey: fixtureTicketPda, isSigner: false, isWritable: true },
      { pubkey: params.tokenMint, isSigner: false, isWritable: false },
      { pubkey: params.userTokenAccount, isSigner: false, isWritable: true },
      { pubkey: params.tokenTreasuryVault, isSigner: false, isWritable: true },
      { pubkey: tokenTreasuryPda, isSigner: false, isWritable: false },
      { pubkey: SYSVAR_INSTRUCTIONS_PUBKEY_LOCAL, isSigner: false, isWritable: false },
      { pubkey: TOKEN_2022_PROGRAM_ID_LOCAL, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: ASSOCIATED_TOKEN_PROGRAM_ID_LOCAL, isSigner: false, isWritable: false },
    ],
  });
}

/**
 * validate_fixture_for_tree — sha256("global:validate_fixture_for_tree")[0..8]
 * + FixtureForTreeValidationInput:
 *   i64le(ts) || u8(domain) || u16le(workerId) || i64le(fixtureId) ||
 *   i32le(updateCount) || i64le(minTimestamp) || i64le(maxTimestamp) ||
 *   subTreeRoot(32) || vec<ProofNode>(mainTreeProof)
 */
export function buildTxlineValidateFixtureForTreeIx(params: {
  programId: PublicKey;
  payer: PublicKey;
  dailyScoresRoots: PublicKey;
  ts: number | bigint;
  domain: number;
  workerId: number;
  summary: {
    fixtureId: number | bigint;
    updateStats: {
      updateCount: number;
      minTimestamp: number | bigint;
      maxTimestamp: number | bigint;
    };
    subTreeRoot: Uint8Array;
  };
  mainTreeProof: ProofNode[];
}): TransactionInstruction {
  const discriminator = Buffer.from([118, 85, 77, 234, 117, 87, 168, 190]);
  const [workerTicketPda] = deriveTxlineWorkerTicketPda(
    params.programId,
    params.payer,
    params.domain,
    params.workerId
  );
  const args = Buffer.concat([
    encodeI64v(params.ts),
    encodeU8(params.domain),
    encodeU16(params.workerId),
    encodeI64v(params.summary.fixtureId),
    encodeI32(params.summary.updateStats.updateCount),
    encodeI64v(params.summary.updateStats.minTimestamp),
    encodeI64v(params.summary.updateStats.maxTimestamp),
    Buffer.from(params.summary.subTreeRoot),
    encodeVec(params.mainTreeProof.map(encodeProofNode)),
  ]);
  return new TransactionInstruction({
    programId: params.programId,
    data: Buffer.concat([discriminator, args]),
    keys: [
      { pubkey: params.payer, isSigner: true, isWritable: true },
      { pubkey: workerTicketPda, isSigner: false, isWritable: true },
      { pubkey: params.dailyScoresRoots, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
  });
}

/**
 * StatValidationPayload::V2 enum encoding:
 *   u8(1) || i64le(ts) || eventStatRoot(32) || vec<ProofNode>(fixtureProof)
 *   || vec<StatLeafV2>(leaves)   — each u32le(key)||i32le(value)||i32le(period)||u8(isZero)
 *   || vec<ProofNode>(multiproofHashes) || vec<u32>(leafIndices)
 *   || option<[u8;512]>(rawMask)
 */
export function encodeTxlineStatValidationPayloadV2(params: {
  ts: number | bigint;
  eventStatRoot: Uint8Array;
  fixtureProof: ProofNode[];
  leaves: Array<{
    stat: { key: number; value: number; period: number };
    isZero: boolean;
  }>;
  multiproofHashes: ProofNode[];
  leafIndices: number[];
  rawMask?: Uint8Array | null;
}): Buffer {
  const leafBufs = params.leaves.map((l) =>
    Buffer.concat([
      encodeU32(l.stat.key),
      encodeI32(l.stat.value),
      encodeI32(l.stat.period),
      encodeU8(l.isZero ? 1 : 0),
    ])
  );
  return Buffer.concat([
    encodeU8(1), // variant V2
    encodeI64v(params.ts),
    Buffer.from(params.eventStatRoot),
    encodeVec(params.fixtureProof.map(encodeProofNode)),
    encodeVec(leafBufs),
    encodeVec(params.multiproofHashes.map(encodeProofNode)),
    encodeVec(params.leafIndices.map(encodeU32)),
    encodeOption(params.rawMask ?? null, (m) => Buffer.from(m)),
  ]);
}

/** Discrete predicate inside the V4 NDimensionalStrategy. */
export type TxlineV4DiscretePredicate =
  | { kind: "single"; index: number; threshold: number; comparison: Comparison }
  | {
      kind: "binary";
      indexA: number;
      indexB: number;
      op: BinaryExpression;
      threshold: number;
      comparison: Comparison;
    };

function encodeStatPredicate(p: TxlineV4DiscretePredicate): Buffer {
  if (p.kind === "single") {
    return Buffer.concat([
      encodeU8(0),
      encodeU8(p.index),
      encodeI32(p.threshold),
      encodeU8(p.comparison),
    ]);
  }
  return Buffer.concat([
    encodeU8(1),
    encodeU8(p.indexA),
    encodeU8(p.indexB),
    encodeU8(p.op),
    encodeI32(p.threshold),
    encodeU8(p.comparison),
  ]);
}

/**
 * validate_stat_v4 instruction data — sha256("global:validate_stat_v4")[0..8]
 * + u16le(workerId) || payloadBytes || NDimensionalStrategy:
 *   u32le(0) geometric_targets || u8(0) distance_predicate:None ||
 *   u32le(n) discrete_predicates + each StatPredicate.
 */
export function buildTxlineValidateStatV4Data(params: {
  workerId: number;
  payloadBytes: Buffer;
  discretePredicates: TxlineV4DiscretePredicate[];
}): Buffer {
  const discriminator = Buffer.from([17, 11, 195, 64, 250, 26, 27, 211]);
  return Buffer.concat([
    discriminator,
    encodeU16(params.workerId),
    params.payloadBytes,
    encodeU32(0), // geometric_targets: empty
    encodeU8(0), // distance_predicate: None
    encodeU32(params.discretePredicates.length),
    ...params.discretePredicates.map(encodeStatPredicate),
  ]);
}

/**
 * close_worker_ticket — sha256("global:close_worker_ticket")[0..8] +
 * u8(domain) || u16le(workerId). Reclaims the worker ticket rent.
 */
export function buildTxlineCloseWorkerTicketIx(params: {
  programId: PublicKey;
  payer: PublicKey;
  domain: number;
  workerId: number;
}): TransactionInstruction {
  const discriminator = Buffer.from([51, 20, 55, 115, 249, 56, 9, 14]);
  const [workerTicketPda] = deriveTxlineWorkerTicketPda(
    params.programId,
    params.payer,
    params.domain,
    params.workerId
  );
  return new TransactionInstruction({
    programId: params.programId,
    data: Buffer.concat([
      discriminator,
      encodeU8(params.domain),
      encodeU16(params.workerId),
    ]),
    keys: [
      { pubkey: params.payer, isSigner: true, isWritable: true },
      { pubkey: workerTicketPda, isSigner: false, isWritable: true },
    ],
  });
}
