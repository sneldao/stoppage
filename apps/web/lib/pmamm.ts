/**
 * pm-AMM Bet Vault integration — server-side helpers.
 *
 * The week's build delta: a pm-AMM vault created with
 * `resolver = the Stoppage pmamm_resolver PDA` can only be resolved
 * through the settlement program, which refuses to sign
 * `resolve_bet_vault` until a proof verifies on-chain in the same
 * transaction. Creation, committing, launching, swapping and claiming
 * are all stock pm-AMM (their SDK, their program, live on devnet);
 * Stoppage appears exactly once — at resolution.
 *
 * Vault discovery: vault PDAs are derived from `vault_id: u64`, so the
 * desk's vaults are listed by ID here (the demo set — the desk keypair
 * created them; see examples/pm-amm-desk). State is always read live
 * from chain; this list only says which accounts to read. Operators
 * running their own desk add their IDs via NEXT_PUBLIC_PMAMM_VAULT_IDS
 * (comma-separated) or by PR-ing the demo list.
 */

import { Connection, PublicKey } from "@solana/web3.js";
import {
  PM_AMM_DEVNET_COLLATERAL,
  PM_AMM_PROGRAM_ID,
  SETTLEMENT_PROGRAM_ID,
  derivePmammResolverPda,
} from "@stoppage/sdk";
import { PmAmmClient } from "@pm-amm/sdk";

/** The demo vault desk's vaults (create/commit/launch/settle via
 * examples/pm-amm-desk/vault.ts with the Stoppage resolver AND
 * verifier pinned). The first e2e vault (197132333095470) predates the
 * verifier-binding fix and is deliberately not listed — it was resolved
 * by the unbound instruction and doesn't represent the shipped
 * mechanism. */
const DEMO_VAULT_IDS: bigint[] = [
  101799339721026n, // "Manchester City vs Chelsea: goals over 2" — TxLINE-bound, real upcoming fixture (Sat 12 Dec), judging-week flagship
  257785854495155n, // "Tottenham vs Arsenal: goals over 2" — TxLINE-bound, real upcoming fixture (Sun 6 Dec)
  262160250825507n, // "Punts over 7.5 — bound verifier v2" — operator-attested, proof-gated
];

export function demoVaultIds(): bigint[] {
  const extra = process.env.NEXT_PUBLIC_PMAMM_VAULT_IDS;
  if (!extra) return DEMO_VAULT_IDS;
  const parsed = extra
    .split(",")
    .map((s) => BigInt(s.trim()))
    .filter((n) => !Number.isNaN(n));
  return [...DEMO_VAULT_IDS, ...parsed];
}

export interface PmammVaultRow {
  vaultId: string;
  vaultPda: string;
  name: string;
  resolver: string;
  resolverIsStoppage: boolean;
  yesTotal: number;
  noTotal: number;
  commitCount: number;
  launched: boolean;
  market: string | null;
  winningSide: 0 | 1 | 2; // 0 = unresolved, 1 = YES, 2 = NO (pm-AMM encoding)
  settled: boolean;
  marketEndTs: number;
  commitEndTs: number;
  /** The vault authority's immutable verifier pin, written at creation. */
  binding: PmammVaultBinding | null;
}

/** Minimal BetVault reader — raw borsh offsets from pm-AMM's state.rs,
 * so the web app doesn't need @pm-amm/sdk client-side. 8-byte Anchor
 * discriminator, then fields in declaration order. */
export function parseBetVault(data: Buffer): {
  authority: string;
  resolver: string;
  vaultId: bigint;
  name: string;
  yesTotal: number;
  noTotal: number;
  commitCount: number;
  launched: boolean;
  market: string;
  winningSide: number;
  settled: boolean;
  marketEndTs: number;
  commitEndTs: number;
} {
  const off = 8; // Anchor discriminator
  let o = off;
  const authority = new PublicKey(data.subarray(o, o + 32)).toBase58();
  o += 32;
  const resolver = new PublicKey(data.subarray(o, o + 32)).toBase58();
  o += 32;
  const vaultId = data.readBigUInt64LE(o);
  o += 8;
  const collateralMint = new PublicKey(data.subarray(o, o + 32)).toBase58();
  o += 32;
  const name = data
    .subarray(o, o + 64)
    .toString("utf8")
    .replace(/\0+$/, "");
  o += 64;
  const commitEndTs = Number(data.readBigInt64LE(o));
  const marketEndTs = Number(data.readBigInt64LE(o));
  o += 8;
  const yesTotal = Number(data.readBigUInt64LE(o));
  o += 8;
  const noTotal = Number(data.readBigUInt64LE(o));
  o += 8;
  const commitCount = data.readUInt32LE(o);
  o += 4;
  const minTotal = data.readBigUInt64LE(o);
  o += 8;
  const lpBps = data.readUInt16LE(o);
  o += 2;
  const effectiveLpBps = data.readUInt16LE(o);
  o += 2;
  // allowlist_len is a u8; the allowlist is a FIXED [Pubkey; 8] array —
  // all 8 slots serialize regardless of how many are used.
  const allowlistLen = data.readUInt8(o);
  o += 1 + 32 * 8;
  const launched = data[o] !== 0;
  o += 1;
  o += 2; // price_bps (u16)
  const market = new PublicKey(data.subarray(o, o + 32)).toBase58();
  o += 32;
  const winningSide = data.readUInt8(o);
  o += 1;
  const settled = data[o] !== 0;
  return {
    authority,
    resolver,
    vaultId,
    name,
    yesTotal,
    noTotal,
    commitCount,
    launched,
    market,
    winningSide,
    settled,
    marketEndTs,
    commitEndTs,
  };
}

/** Derive a BetVault PDA: seeds ["bet_vault", vault_id_le_u64]. */
export function deriveBetVaultPda(vaultId: bigint): PublicKey {
  const seed = Buffer.alloc(8);
  seed.writeBigUInt64LE(vaultId, 0);
  return PublicKey.findProgramAddressSync(
    [Buffer.from("bet_vault"), seed],
    new PublicKey(PM_AMM_PROGRAM_ID)
  )[0];
}

export async function fetchPmammVaults(
  conn: Connection
): Promise<PmammVaultRow[]> {
  const [stoppageResolver] = derivePmammResolverPda();
  const client = PmAmmClient.readOnly(
    conn,
    new PublicKey(PM_AMM_PROGRAM_ID),
    new PublicKey(PM_AMM_DEVNET_COLLATERAL)
  );
  const rows: PmammVaultRow[] = [];
  for (const id of demoVaultIds()) {
    const pda = deriveBetVaultPda(id);
    // Decode through the pm-AMM SDK, never hand-rolled offsets: the
    // hand-rolled parser drifted from the vault layout (payout_pool and
    // friends) and rendered garbage state — the canonical decoder can't.
    const v = await client.fetchBetVault(pda);
    if (!v) continue;
    const av = v as unknown as {
      authority: PublicKey;
      resolver: PublicKey;
      name: number[];
      yesTotal: { toString(): string };
      noTotal: { toString(): string };
      commitCount: number;
      launched: boolean;
      market: PublicKey;
      winningSide: number;
      settled: boolean;
      marketEndTs: { toString(): string };
      commitEndTs: { toString(): string };
    };
    const bindingInfo = await conn.getAccountInfo(derivePmammBindingPdaLocal(pda));
    rows.push({
      vaultId: id.toString(),
      vaultPda: pda.toBase58(),
      name: Buffer.from(av.name).toString("utf8").replace(/\0+$/, ""),
      resolver: av.resolver.toBase58(),
      resolverIsStoppage: av.resolver.toBase58() === stoppageResolver.toBase58(),
      yesTotal: Number(av.yesTotal.toString()) / 1e6,
      noTotal: Number(av.noTotal.toString()) / 1e6,
      commitCount: av.commitCount,
      launched: av.launched,
      market: av.launched ? av.market.toBase58() : null,
      winningSide: av.winningSide as 0 | 1 | 2,
      settled: av.settled,
      marketEndTs: Number(av.marketEndTs.toString()),
      commitEndTs: Number(av.commitEndTs.toString()),
      binding: bindingInfo ? parsePmammBinding(bindingInfo.data) : null,
    });
  }
  return rows;
}

/** The collateral the demo vaults run on (pm-AMM devnet mock USDC). */
export const PMAMM_COLLATERAL = PM_AMM_DEVNET_COLLATERAL;

/** Derive the settlement program's vault binding PDA:
 * seeds ["pmamm_bind", vault]. */
export function derivePmammBindingPdaLocal(vault: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("pmamm_bind"), vault.toBuffer()],
    new PublicKey(SETTLEMENT_PROGRAM_ID)
  )[0];
}

export interface PmammVaultBinding {
  vault: string;
  authority: string;
  /** The only validator program that may verify a proof for the vault. */
  validatorProgram: string;
  /** The exact claim statement the vault asks (the receipt must match). */
  statement: string;
  createdAt: number;
}

/** PmammBinding layout (Anchor 8-byte discriminator, then fields):
 * vault(32) authority(32) validator_program(32) anchor_count(1)
 * anchor_accounts(32*4) statement(128) created_at(8) bump(1). */
export function parsePmammBinding(data: Buffer): PmammVaultBinding {
  let o = 8;
  const vault = new PublicKey(data.subarray(o, o + 32)).toBase58(); o += 32;
  const authority = new PublicKey(data.subarray(o, o + 32)).toBase58(); o += 32;
  const validatorProgram = new PublicKey(data.subarray(o, o + 32)).toBase58(); o += 32;
  o += 1 + 32 * 4; // anchor_count + fixed anchor slots
  const statement = data
    .subarray(o, o + 128)
    .toString("utf8")
    .replace(/\0+$/, "");
  o += 128;
  const createdAt = Number(data.readBigInt64LE(o));
  return { vault, authority, validatorProgram, statement, createdAt };
}
