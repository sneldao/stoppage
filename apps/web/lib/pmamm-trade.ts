/**
 * Client-side pm-AMM vault trading — the interactive half of the
 * hackathon build delta.
 *
 * The visitor must be able to trade a proof-gated vault in-browser,
 * no CLI: burner quickstart or wallet, faucet, commit YES/NO, position,
 * claim. Everything here is stock pm-AMM (their SDK, their program,
 * devnet mock USDC) — Stoppage appears only at resolution, which is
 * the point: the market trades exactly like any other pm-AMM vault,
 * except no key can resolve it.
 *
 * Constants are duplicated client-side deliberately: importing
 * @stoppage/sdk here would drag the server-side dependency tree into
 * the browser bundle. These two are deployment constants of public
 * devnet infrastructure (pm-AMM program + its hackathon-kit-documented
 * mock USDC mint).
 */

import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  type TransactionInstruction,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccountInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { PmAmmClient } from "@pm-amm/sdk";

export const PMAMM_PROGRAM_ID = new PublicKey(
  "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"
);
export const PMAMM_MUSDC_MINT = new PublicKey(
  "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ"
);

const BURNER_STORAGE_KEY = "stoppage_pmamm_burner_v1";

/* ------------------------------------------------------------------ */
/* Burner keypair — the zero-friction judge path. Generated in the     */
/* browser, never leaves it; devnet-only funds.                        */
/* ------------------------------------------------------------------ */

export function loadBurner(): Keypair | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(BURNER_STORAGE_KEY);
    if (!raw) return null;
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
  } catch {
    return null;
  }
}

export function createBurner(): Keypair {
  const kp = Keypair.generate();
  window.localStorage.setItem(
    BURNER_STORAGE_KEY,
    JSON.stringify(Array.from(kp.secretKey))
  );
  return kp;
}

export function clearBurner(): void {
  window.localStorage.removeItem(BURNER_STORAGE_KEY);
}

/* ------------------------------------------------------------------ */
/* Signer abstraction — wallet adapter or burner, one send path.       */
/* ------------------------------------------------------------------ */

export type SignerHandle =
  | { kind: "burner"; keypair: Keypair }
  | {
      kind: "wallet";
      publicKey: PublicKey;
      sendTransaction: (tx: Transaction, conn: Connection) => Promise<string>;
    };

export function signerPubkey(handle: SignerHandle): PublicKey {
  return handle.kind === "burner" ? handle.keypair.publicKey : handle.publicKey;
}

/** Sign + send + confirm. Burner signs locally (no popup, ever — the
 *  keypair is right there); wallet goes through the adapter (one popup). */
export async function sendTx(
  conn: Connection,
  handle: SignerHandle,
  ixs: TransactionInstruction[]
): Promise<string> {
  const tx = new Transaction();
  tx.add(...ixs);
  if (handle.kind === "burner") {
    const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
    tx.recentBlockhash = blockhash;
    tx.feePayer = handle.keypair.publicKey;
    tx.sign(handle.keypair);
    const sig = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: false });
    await conn.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
    return sig;
  }
  const sig = await handle.sendTransaction(tx, conn);
  await conn.confirmTransaction(sig, "confirmed");
  return sig;
}

/* ------------------------------------------------------------------ */
/* pm-AMM client (read-only instance — instructions are built, then    */
/* signed through SignerHandle; the SDK is browser-safe by design).    */
/* ------------------------------------------------------------------ */

export function pmammClient(conn: Connection): PmAmmClient {
  return PmAmmClient.readOnly(conn, PMAMM_PROGRAM_ID, PMAMM_MUSDC_MINT);
}

/** Build commit instructions: create the signer's mUSDC ATA if missing
 *  (the faucet normally creates it, but a wallet that funded itself
 *  manually may not have one), then the bet_commit instruction. */
export async function buildCommitTx(
  conn: Connection,
  signer: PublicKey,
  vaultPda: PublicKey,
  side: "yes" | "no",
  amountMusdc: number
): Promise<TransactionInstruction[]> {
  const client = pmammClient(conn);
  const ixs: TransactionInstruction[] = [];
  const ata = getAssociatedTokenAddressSync(PMAMM_MUSDC_MINT, signer);
  const ataInfo = await conn.getAccountInfo(ata);
  if (!ataInfo) {
    ixs.push(createAssociatedTokenAccountInstruction(signer, ata, signer, PMAMM_MUSDC_MINT));
  }
  const raw = Math.round(amountMusdc * 1e6);
  ixs.push(
    await client.ix.betCommit({
      signer,
      betVault: vaultPda,
      side,
      amount: raw,
    })
  );
  return ixs;
}

export async function buildClaimTx(
  conn: Connection,
  signer: PublicKey,
  vaultPda: PublicKey
): Promise<TransactionInstruction[]> {
  const client = pmammClient(conn);
  return [await client.ix.claimBet({ signer, betVault: vaultPda })];
}

export async function buildRefundTx(
  conn: Connection,
  signer: PublicKey,
  vaultPda: PublicKey
): Promise<TransactionInstruction[]> {
  const client = pmammClient(conn);
  return [await client.ix.refundBet({ signer, betVault: vaultPda })];
}

/* ------------------------------------------------------------------ */
/* Reads                                                               */
/* ------------------------------------------------------------------ */

export interface VaultPosition {
  yesAmount: number; // mUSDC units
  noAmount: number;
  exists: boolean;
}

export async function fetchVaultPosition(
  conn: Connection,
  signer: PublicKey,
  vaultPda: PublicKey
): Promise<VaultPosition> {
  const client = pmammClient(conn);
  const pos = await client.fetchBetPosition(vaultPda, signer);
  if (!pos) return { yesAmount: 0, noAmount: 0, exists: false };
  // Anchor camelCases the snake_case IDL fields.
  const anyPos = pos as unknown as Record<string, { toString(): string }>;
  return {
    yesAmount: Number(anyPos.yesAmount?.toString?.() ?? 0) / 1e6,
    noAmount: Number(anyPos.noAmount?.toString?.() ?? 0) / 1e6,
    exists: true,
  };
}

export async function fetchMusdcBalance(conn: Connection, owner: PublicKey): Promise<number> {
  try {
    const ata = getAssociatedTokenAddressSync(PMAMM_MUSDC_MINT, owner);
    const res = await conn.getTokenAccountBalance(ata);
    return res.value.uiAmount ?? 0;
  } catch {
    return 0;
  }
}

export async function fetchSolBalance(conn: Connection, owner: PublicKey): Promise<number> {
  const lamports = await conn.getBalance(owner);
  return lamports / 1e9;
}
