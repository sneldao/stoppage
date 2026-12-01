/**
 * pm-AMM vaults API route — the proof-gated vault desk.
 *
 * GET /api/pmamm/vaults
 *
 * Returns the demo vault desk's Bet Vaults (live on-chain state via
 * lib/pmamm.ts): who each vault's resolver is, the pot, the launched
 * market, and whether it resolved proof-gated. Vault discovery is by
 * ID (the demo set + NEXT_PUBLIC_PMAMM_VAULT_IDS); state is always
 * read from chain.
 */

import { devnetConnection } from "@/lib/rpc";
import { fetchPmammVaults } from "@/lib/pmamm";

export async function GET() {
  try {
    const vaults = await fetchPmammVaults(devnetConnection());
    return Response.json({ ok: true, vaults });
  } catch (e) {
    return Response.json(
      { ok: false, error: e instanceof Error ? e.message : "failed to read vaults" },
      { status: 500 }
    );
  }
}
