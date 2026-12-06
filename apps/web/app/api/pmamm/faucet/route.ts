/**
 * POST /api/pmamm/faucet — server-side proxy to the official pm-AMM
 * devnet faucet (pm-amm-devnet.vercel.app), plus a small SOL top-up
 * of our own.
 *
 * Why the top-up exists: the official faucet gives 1,000 mUSDC but
 * frequently skips the SOL drip ("solSkipped":"reserve") — and a
 * fresh burner wallet with zero SOL cannot pay fees at all, so the
 * judge path dies at the first click. We drip 0.02 devnet SOL (a few
 * thousand transactions' worth) to any recipient under 0.005 SOL.
 * Devnet SOL is valueless and the drip wallet carries a small, capped
 * balance; worst-case abuse costs nothing real. Per-recipient need is
 * checked on-chain, so a funded wallet never re-drips.
 *
 * Env: PMAMM_DRIP_SECRET — JSON byte array of the drip keypair secret
 * (devnet-only key, never reused for anything else). Optional fallback:
 * the primary top-up path is devnet requestAirdrop, which needs no key.
 *
 * Body: { "address": "<base58 pubkey>" }
 */

import { Connection, Keypair, PublicKey, SystemProgram, Transaction, clusterApiUrl } from "@solana/web3.js";

const FAUCET_URL =
  process.env.PMAMM_FAUCET_URL ?? "https://pm-amm-devnet.vercel.app/api/faucet";

const DRIP_LAMPORTS = 20_000_000; // 0.02 SOL
const DRIP_THRESHOLD = 5_000_000; // top up only below 0.005 SOL

function dripKeypair(): { kp: Keypair | null; problem?: string } {
  const raw = process.env.PMAMM_DRIP_SECRET;
  if (!raw) return { kp: null, problem: "PMAMM_DRIP_SECRET absent in runtime" };
  try {
    const bytes = Uint8Array.from(JSON.parse(raw));
    if (bytes.length !== 64) return { kp: null, problem: `secret parsed but ${bytes.length} bytes, expected 64` };
    return { kp: Keypair.fromSecretKey(bytes) };
  } catch {
    return { kp: null, problem: "secret present but JSON parse failed" };
  }
}

function rpcUrl(): string {
  const helius = process.env.NEXT_PUBLIC_HELIUS_RPC_URL;
  if (helius && !helius.includes("YOUR_API_KEY")) return helius;
  return clusterApiUrl("devnet");
}

/**
 * SOL top-up, two independent paths so no single misconfiguration
 * strands a visitor:
 *   1. devnet requestAirdrop — no key needed at all. Rate-limited per
 *      requesting IP, but serverless egress IPs rotate widely, so it
 *      works often enough at judging-week volumes.
 *   2. the drip wallet (PMAMM_DRIP_SECRET) — reliable when configured.
 */
async function topUpSol(address: string): Promise<{ dripped: boolean; sig?: string; error?: string }> {
  const conn = new Connection(rpcUrl(), "confirmed");
  const to = new PublicKey(address);
  try {
    const balance = await conn.getBalance(to);
    if (balance >= DRIP_THRESHOLD) return { dripped: false };
  } catch {
    /* balance read failure shouldn't block the attempt */
  }

  // Path 1: devnet airdrop — works with zero configuration.
  try {
    const sig = await conn.requestAirdrop(to, DRIP_LAMPORTS);
    // airdrops confirm slowly; don't block the response on finality
    void conn.confirmTransaction(sig, "confirmed").catch(() => {});
    return { dripped: true, sig };
  } catch {
    /* rate-limited or unsupported — fall through to the drip wallet */
  }

  // Path 2: the drip wallet, when configured.
  const { kp, problem } = dripKeypair();
  if (!kp) return { dripped: false, error: `airdrop rate-limited; ${problem}` };
  try {
    const tx = new Transaction().add(
      SystemProgram.transfer({ fromPubkey: kp.publicKey, toPubkey: to, lamports: DRIP_LAMPORTS })
    );
    const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
    tx.recentBlockhash = blockhash;
    tx.feePayer = kp.publicKey;
    tx.sign(kp);
    const sig = await conn.sendRawTransaction(tx.serialize());
    await conn.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
    return { dripped: true, sig };
  } catch (e) {
    return { dripped: false, error: e instanceof Error ? e.message : "drip failed" };
  }
}

export async function POST(req: Request) {
  try {
    const { address } = await req.json();
    if (typeof address !== "string" || address.length < 32 || address.length > 44) {
      return Response.json({ ok: false, error: "invalid address" }, { status: 400 });
    }

    // SOL first: without fees nothing else matters, and the burner's
    // need is independent of the mUSDC faucet's rate limit.
    const sol = await topUpSol(address);

    const res = await fetch(FAUCET_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ wallet: address }),
    });
    const text = await res.text();
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      body = { raw: text };
    }
    if (!res.ok) {
      return Response.json(
        { ok: false, error: `faucet ${res.status}`, detail: body, sol },
        { status: res.status === 429 ? 429 : 502 }
      );
    }
    return Response.json({ ok: true, result: body, sol });
  } catch (e) {
    return Response.json(
      { ok: false, error: e instanceof Error ? e.message : "faucet proxy failed" },
      { status: 500 }
    );
  }
}
