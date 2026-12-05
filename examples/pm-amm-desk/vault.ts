/**
 * pm-amm-desk — the week's build delta as a runnable desk: a pm-AMM Bet
 * Vault whose market can ONLY be resolved through Stoppage.
 *
 * The trust move is one line of config: `resolver: derivePmammResolverPda()`
 * at vault creation. From that moment, no key on Earth can resolve the
 * market — pm-AMM's own launch path makes the vault PDA the market
 * authority, and the only remaining door is `resolve_bet_vault`, gated
 * on the resolver. Ours is a program that refuses to sign until a
 * proof verifies on-chain in the same transaction.
 *
 * Everything else is stock pm-AMM (their SDK, their program, live on
 * devnet): commits seed the pot, launch turns it into AMM liquidity,
 * winners claim. Stoppage appears exactly once — at resolution.
 *
 *   npx tsx examples/pm-amm-desk/vault.ts faucet
 *   npx tsx examples/pm-amm-desk/vault.ts init-resolver   # one-time PDA marker (auto in settle)
 *   npx tsx examples/pm-amm-desk/vault.ts faucet
 *   npx tsx examples/pm-amm-desk/vault.ts init-resolver   # one-time PDA marker (auto in settle)
 *   npx tsx examples/pm-amm-desk/vault.ts create-txline  # strongest artifact: a vault bound to
 *                                                         # TxLINE's Merkle validator, on a real
 *                                                         # finished fixture in the replay window
 *   npx tsx examples/pm-amm-desk/vault.ts create --name "EPL: punts over 7.5" \
 *       --stat-key 3 --op gte --threshold 7.5 --fixture-ref tsdb:401872972 \
 *       --commit-secs 120 --market-secs 600 --min-total 20
 *   npx tsx examples/pm-amm-desk/vault.ts commit <vaultId> --side yes --amount 12
 *   npx tsx examples/pm-amm-desk/vault.ts commit <vaultId> --side no  --amount 8
 *   npx tsx examples/pm-amm-desk/vault.ts launch <vaultId>
 *   npx tsx examples/pm-amm-desk/vault.ts status <vaultId>
 *   npx tsx examples/pm-amm-desk/vault.ts settle <vaultId> --value 9
 *   npx tsx examples/pm-amm-desk/vault.ts finalize <vaultId>
 *   npx tsx examples/pm-amm-desk/vault.ts claim <vaultId>
 *
 * The desk keypair (DESK_KEYPAIR_PATH, default ./desk-keypair.json in
 * this folder, auto-generated and gitignored) is the payer and the
 * attestor — same trust model as prop-desk: whoever holds this key
 * signs the observation; the settlement program refuses to resolve
 * the vault unless the signature verifies against the observation and
 * the claim. Different oracles (TxLINE Merkle proofs, Pyth) plug into
 * the same instruction; see packages/sdk attestationOracle/genericOracle.
 *
 * Devnet collateral: pm-AMM mock USDC (PM_AMM_DEVNET_COLLATERAL). Get
 * it from their faucet app (FAUCET_URL env, POST { address }) or the
 * Spark Telegram (t.me/sparkdotfun/4496). Devnet SOL: solana airdrop.
 */
import {
  ComputeBudgetProgram,
  Connection,
  Ed25519Program,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SYSVAR_INSTRUCTIONS_PUBKEY,
  Transaction,
  type TransactionInstruction,
} from "@solana/web3.js";
import { AnchorProvider } from "@anchor-lang/core";
import {
  epochDayFromTimestamp,
  fetchFixtures,
  fetchHistoricalScores,
  fetchStatValidation,
  GamePhase,
  isFixtureFinished,
  loadCredentials,
  matchIdFromFixture,
  normalizeProof,
  toBytes32,
  type Fixture,
} from "@stoppage/txline";
import { PmAmmClient } from "@pm-amm/sdk";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ATTESTATION_OPS,
  ATTESTATION_VALIDATOR_PROGRAM_ID,
  PM_AMM_DEVNET_COLLATERAL,
  PM_AMM_PROGRAM_ID,
  TXLINE_ORACLE_PROGRAM_IDS,
  attestationOracle,
  buildAttestationMessage,
  buildInitializeAttestationConfigIx,
  buildInitPmammResolverIx,
  buildBindPmammVaultIx,
  buildResolvePmammVaultIx,
  buildResolvePmammVaultIxFromOracle,
  buildTxlineValidateStatData,
  deriveDailyScoresRootsPda,
  derivePmammBindingPda,
  deriveAttestationConfigPda,
  derivePmammResolverPda,
} from "@stoppage/sdk";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const KEYPAIR_PATH = process.env.DESK_KEYPAIR_PATH ?? path.join(HERE, "desk-keypair.json");
const REGISTRY = process.env.VAULT_REGISTRY_PATH ?? path.join(HERE, ".vault-registry.json");
const RPC = process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
const FAUCET_URL =
  process.env.FAUCET_URL ?? "https://pm-amm-devnet.vercel.app/api/faucet"; // official pm-AMM devnet faucet

interface VaultEntry {
  vaultId: number;
  vaultPda: string;
  name: string;
  statement: string;
  statKey: number;
  op: number;
  threshold: number;
  /** Claim values are integers on-chain; a fractional threshold is
   *  scaled (e.g. 7.5 → 75 with scale 10) and observed values with it. */
  scale: number;
  fixtureRef: string;
  referenceTs: number;
  marketPda?: string;
  /** "attestation" (default) or "txline" (Merkle-anchored stat proof). */
  oracle?: "attestation" | "txline";
  /** TxLINE fields (oracle === "txline"); statKey above doubles as
   * the TxLINE stat key (1 = total goals, 7 = corners). */
  fixtureId?: number;
  seq?: number;
  network?: string;
}

function loadRegistry(): VaultEntry[] {
  try {
    return JSON.parse(fs.readFileSync(REGISTRY, "utf8"));
  } catch {
    return [];
  }
}

function saveRegistry(entries: VaultEntry[]): void {
  fs.mkdirSync(path.dirname(REGISTRY), { recursive: true });
  fs.writeFileSync(REGISTRY, JSON.stringify(entries, null, 2));
}

function findEntry(vaultId: number): VaultEntry {
  const e = loadRegistry().find((x) => x.vaultId === vaultId);
  if (!e) throw new Error(`no vault ${vaultId} in ${REGISTRY} — create it first`);
  return e;
}

function loadDesk(): Keypair {
  if (!fs.existsSync(KEYPAIR_PATH)) {
    const kp = Keypair.generate();
    fs.writeFileSync(KEYPAIR_PATH, JSON.stringify(Array.from(kp.secretKey)));
    console.log(`generated desk keypair ${KEYPAIR_PATH} (${kp.publicKey.toBase58()})`);
    return kp;
  }
  return Keypair.fromSecretKey(new Uint8Array(JSON.parse(fs.readFileSync(KEYPAIR_PATH, "utf8"))));
}

const connection = new Connection(RPC, "confirmed");

function pmAmmClient(desk: Keypair): PmAmmClient {
  const wallet = {
    publicKey: desk.publicKey,
    signTransaction: async (tx: Transaction) => {
      tx.partialSign(desk);
      return tx;
    },
    signAllTransactions: async (txs: Transaction[]) => {
      for (const tx of txs) tx.partialSign(desk);
      return txs;
    },
  };
  const provider = new AnchorProvider(connection, wallet as never, {
    preflightCommitment: "confirmed",
  });
  return new PmAmmClient({
    connection,
    programId: new PublicKey(PM_AMM_PROGRAM_ID),
    collateralMint: new PublicKey(PM_AMM_DEVNET_COLLATERAL),
    provider,
  });
}

async function sendAndConfirm(
  payer: Keypair,
  instructions: TransactionInstruction[],
  label: string
): Promise<string> {
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
  const tx = new Transaction({ feePayer: payer.publicKey, blockhash, lastValidBlockHeight });
  tx.add(...instructions);
  tx.sign(payer);
  const sig = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: true });
  await connection.confirmTransaction(sig, "confirmed");
  const status = await connection.getSignatureStatuses([sig], { searchTransactionHistory: true });
  const err = status.value[0]?.err;
  if (err) throw new Error(`${label} failed on-chain: ${JSON.stringify(err)} (${sig})`);
  return sig;
}

/** Pin your attestor key on the shared validator — once per desk key. */
async function ensureConfig(desk: Keypair): Promise<void> {
  const oracle = new PublicKey(ATTESTATION_VALIDATOR_PROGRAM_ID);
  const [configPda] = deriveAttestationConfigPda(oracle, desk.publicKey);
  const info = await connection.getAccountInfo(configPda);
  if (info) {
    const authority = new PublicKey(info.data.subarray(8, 40));
    if (!authority.equals(desk.publicKey)) {
      throw new Error(`config ${configPda.toBase58()} is pinned to ${authority.toBase58()}, not your key`);
    }
    return;
  }
  const sig = await sendAndConfirm(
    desk,
    [buildInitializeAttestationConfigIx(desk.publicKey, desk.publicKey)],
    "initialize_config"
  );
  console.log(`initialized your attestation config ${configPda.toBase58()} (${sig})`);
}

async function airdropIfBroke(desk: Keypair): Promise<void> {
  const bal = await connection.getBalance(desk.publicKey);
  if (bal < 0.05 * LAMPORTS_PER_SOL) {
    console.log("airdropping devnet SOL…");
    await connection.requestAirdrop(desk.publicKey, 0.5 * LAMPORTS_PER_SOL);
  }
}

// ── commands ─────────────────────────────────────────────────────────

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function argNum(name: string): number | undefined {
  const v = arg(name);
  return v === undefined ? undefined : Number(v);
}

async function cmdFaucet(desk: Keypair): Promise<void> {
  if (!FAUCET_URL) {
    console.log(
      `set FAUCET_URL to the pm-AMM mock-USDC faucet (POST { wallet }), or ask in t.me/sparkdotfun/4496.\n` +
        `your address: ${desk.publicKey.toBase58()} · collateral: ${PM_AMM_DEVNET_COLLATERAL}`
    );
    return;
  }
  const res = await fetch(FAUCET_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet: desk.publicKey.toBase58() }),
  });
  console.log(`faucet ${res.status}: ${await res.text()}`);
}

async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2);
  const desk = loadDesk();

  if (!cmd || cmd === "help") {
    console.log("usage: vault.ts faucet|create-txline|create|commit|launch|status|settle-txline|settle|finalize|claim — see file header");
    return;
  }

  await airdropIfBroke(desk);
  const client = pmAmmClient(desk);
  const resolverPda = derivePmammResolverPda()[0];

  if (cmd === "faucet") return void (await cmdFaucet(desk));

  if (cmd === "create-txline") return void (await cmdCreateTxline(desk, client, resolverPda));
  if (cmd === "create-fixture") return void (await cmdCreateFixture(desk, client, resolverPda));

  if (cmd === "init-resolver") {
    const info = await connection.getAccountInfo(resolverPda);
    if (info) {
      console.log(`resolver PDA ${resolverPda.toBase58()} already exists`);
      return;
    }
    const sig = await sendAndConfirm(desk, [buildInitPmammResolverIx(desk.publicKey)], "init resolver PDA");
    console.log(`resolver PDA ${resolverPda.toBase58()} initialized (${sig})`);
    return;
  }

  if (cmd === "create") {
    const name = arg("name");
    const statKey = argNum("stat-key");
    const opWord = arg("op") ?? "gte";
    const threshold = argNum("threshold");
    const fixtureRef = arg("fixture-ref");
    if (!name || statKey === undefined || threshold === undefined || !fixtureRef) {
      throw new Error("create needs --name --stat-key --op [gte|lte|eq] --threshold --fixture-ref");
    }
    const op = opWord === "eq" ? ATTESTATION_OPS.eq : opWord === "lte" ? ATTESTATION_OPS.lte : ATTESTATION_OPS.gte;
    const statement = `${arg("stat") ?? "prop"}_${opWord === "gte" ? "over" : opWord === "lte" ? "under" : "equals"}:${threshold}:${fixtureRef}`;
    // The attestation validator compares i64s, so fractional thresholds are
    // scaled to integer tenths (7.5 → 75); observed values get the same scale.
    const scale = Number.isInteger(threshold) ? 1 : 10;
    const out = await client.send.createBetVault({
      name: name.slice(0, 64),
      commitDurationSecs: argNum("commit-secs") ?? 120,
      marketDurationSecs: argNum("market-secs") ?? 600,
      minTotal: argNum("min-total") ?? 20,
      lpBps: argNum("lp-bps") ?? 5000,
      resolver: resolverPda,
      voidGraceSecs: argNum("void-grace-secs") ?? 3600,
    });
    const entry: VaultEntry = {
      vaultId: out.vaultId,
      vaultPda: out.betVaultPda,
      name,
      statement,
      statKey,
      op,
      threshold: threshold * scale,
      scale,
      fixtureRef,
      referenceTs: Math.floor(Date.now() / 1000),
    };
    const entries = loadRegistry();
    entries.push(entry);
    saveRegistry(entries);
    console.log(`vault ${out.vaultId} created (${out.betVaultPda})`);
    console.log(`  resolver (Stoppage proof-gated PDA): ${resolverPda.toBase58()}`);
    console.log(`  claim: "${statement}"`);
    // Pin the verifier: only the desk's attestation config (and the
    // bound validator) can ever verify a proof for this vault — immutable.
    const oracle = new PublicKey(ATTESTATION_VALIDATOR_PROGRAM_ID);
    const [configPda] = deriveAttestationConfigPda(oracle, desk.publicKey);
    const bindSig = await sendAndConfirm(
      desk,
      [
        buildBindPmammVaultIx(
          desk.publicKey,
          new PublicKey(out.betVaultPda),
          statement,
          oracle,
          [configPda, SYSVAR_INSTRUCTIONS_PUBKEY]
        ),
      ],
      "bind verifier"
    );
    console.log(`  verifier pinned (attestation config ${configPda.toBase58()}): ${bindSig}`);
    console.log(`  sig: ${out.signature}`);
    return;
  }

  const vaultId = Number(rest[0]);
  if (Number.isNaN(vaultId)) throw new Error(`usage: vault.ts ${cmd} <vaultId>`);
  const entry = findEntry(vaultId);
  const vaultPda = new PublicKey(entry.vaultPda);

  if (cmd === "commit") {
    const side = arg("side") === "no" ? "no" : "yes";
    const amount = argNum("amount");
    if (amount === undefined) throw new Error("commit needs --side yes|no --amount <human units>");
    const sig = await client.send.betCommit(vaultPda, side, amount);
    console.log(`committed ${amount} mock USDC on ${side.toUpperCase()} (${sig})`);
    return;
  }

  if (cmd === "launch") {
    const out = await client.send.launchBetVault(vaultPda);
    entry.marketPda = out.marketPda;
    saveRegistry(loadRegistry().map((x) => (x.vaultId === vaultId ? entry : x)));
    console.log(`launched: market ${out.marketPda} (id ${out.marketId}) — ${out.signature}`);
    console.log(`  from here, only Stoppage can resolve this market. Watch it.`);
    return;
  }

  if (cmd === "status") {
    const v = await client.fetchBetVault(vaultPda);
    if (!v) throw new Error("vault account not found");
    console.log(`vault ${vaultId} "${entry.name}"`);
    console.log(`  resolver:  ${v.resolver}${new PublicKey(v.resolver).equals(resolverPda) ? "  (Stoppage proof-gated PDA)" : "  (!! not Stoppage)"}`);
    console.log(`  launched: ${v.launched}${v.launched ? ` · market ${v.market}` : ""}`);
    console.log(`  yes/no:   ${v.yesTotal.toString()} / ${v.noTotal.toString()} raw · ${v.commitCount} commits`);
    console.log(`  resolved: ${v.winningSide === 0 ? "no" : v.winningSide === 1 ? "YES" : "NO"}${v.settled ? " · settled" : ""}`);
    return;
  }

  if (cmd === "settle-txline") {
    const entry = loadRegistry().find((x) => x.oracle === "txline" && String(x.vaultId) === rest[0])
      ?? (Number(rest[0]) ? findEntry(Number(rest[0])) : undefined);
    if (!entry) throw new Error(`no txline vault ${rest[0]} in ${REGISTRY}`);
    return void (await cmdSettleTxline(desk, entry, new PublicKey(entry.vaultPda)));
  }

  if (cmd === "settle") {
    const value = argNum("value");
    if (value === undefined) throw new Error("settle needs --value <observed value>");
    if (!entry.marketPda) throw new Error("vault not launched — run launch first");
    const [bindingPda] = derivePmammBindingPda(vaultPda);
    if (!(await connection.getAccountInfo(bindingPda))) {
      throw new Error(
        `no verifier binding for this vault — the vault authority must pin one ` +
        `(the create command does this automatically for new vaults)`
      );
    }
    const market = new PublicKey(entry.marketPda);
    const v = await client.fetchBetVault(vaultPda);
    if (!v) throw new Error("vault account not found");
    if (v.winningSide !== 0) {
      console.log(`already resolved: ${v.winningSide === 1 ? "YES" : "NO"}`);
      return;
    }
    // Fractional thresholds live on-chain as scaled integers (e.g. 7.5 → 75,
    // scale 10), so the observed value is scaled the same way.
    const scale = entry.scale ?? 1;
    const scaledValue = value * scale;
    const holds =
      entry.op === ATTESTATION_OPS.eq
        ? scaledValue === entry.threshold
        : entry.op === ATTESTATION_OPS.lte
          ? scaledValue <= entry.threshold
          : scaledValue >= entry.threshold;
    let winningSide = holds ? 0 : 1; // pm-AMM Side: 0 = Yes, 1 = No
    const forcedSide = arg("claim-side");
    if (forcedSide === "yes" || forcedSide === "no") {
      winningSide = forcedSide === "yes" ? 0 : 1;
      console.log(
        `  [testing hook] --claim-side ${forcedSide}: the proof says ${holds ? "YES" : "NO"} — ` +
        (winningSide === (holds ? 0 : 1)
          ? "matches, proceeding normally"
          : "CONTRADICTS the proof, expecting the settlement program to revert")
      );
    }
    console.log(`settling "${entry.statement}" observed=${value} (scaled ${scaledValue}) → ${holds ? "YES" : "NO"} wins`);

    await ensureConfig(desk);
    // The resolver PDA must exist as an account to ride in the tx —
    // one-time marker, auto-created here if missing.
    if (!(await connection.getAccountInfo(resolverPda))) {
      const initSig = await sendAndConfirm(
        desk,
        [buildInitPmammResolverIx(desk.publicKey)],
        "init resolver PDA"
      );
      console.log(`resolver PDA ${resolverPda.toBase58()} initialized (${initSig})`);
    }
    const obsTs = Math.floor(Date.now() / 1000);
    const observation = {
      fixtureRef: Buffer.from(`prop:${entry.fixtureRef}`).subarray(0, 16),
      statKey: entry.statKey,
      value: BigInt(scaledValue),
      obsTs,
    };
    const message = buildAttestationMessage(observation);
    const precompileIx = Ed25519Program.createInstructionWithPrivateKey({
      privateKey: desk.secretKey,
      message,
    });
    const signature = new Uint8Array(precompileIx.data.subarray(16, 80));
    const foreignValidator = arg("with-validator")
      ? new PublicKey(arg("with-validator")!)
      : undefined;
    const spec = attestationOracle.buildVerifySpec({
      outcome: winningSide,
      statement: entry.statement,
      proof: {
        ...observation,
        op: entry.op,
        threshold: BigInt(entry.threshold),
        referenceTs: entry.referenceTs,
        windowSeconds: Math.max(600, obsTs - entry.referenceTs + 300),
        authority: desk.publicKey,
        signature,
      },
    });
    const resolveIx = foreignValidator
      ? buildResolvePmammVaultIx(
          desk.publicKey,
          vaultPda,
          market,
          foreignValidator,
          spec.anchorAccounts,
          entry.statement,
          spec.merkleRoot,
          winningSide,
          spec.instructionData
        )
      : buildResolvePmammVaultIxFromOracle(
      attestationOracle,
      desk.publicKey,
      vaultPda,
      market,
      entry.statement,
      winningSide,
      {
        ...observation,
        op: entry.op,
        threshold: BigInt(entry.threshold),
        referenceTs: entry.referenceTs,
        windowSeconds: Math.max(600, obsTs - entry.referenceTs + 300),
        authority: desk.publicKey,
        signature,
      }
    );
    const sig = await sendAndConfirm(
      desk,
      [
        ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }),
        precompileIx,
        resolveIx,
      ],
      "proof-gated resolve"
    );
    console.log(`resolved proof-gated — ed25519 verified, vault CPI signed by ${resolverPda.toBase58()}: ${sig}`);
    return;
  }

  if (cmd === "finalize") {
    const sig = await client.send.settleBetVault(vaultPda);
    console.log(`payout pool frozen (settle_bet_vault, permissionless): ${sig}`);
    return;
  }

  if (cmd === "claim") {
    const sig = await client.send.claimBet(vaultPda);
    console.log(`claimed: ${sig}`);
    return;
  }

  console.log(`unknown command: ${cmd}`);
}

main().catch((err) => {
  console.error(err?.message ?? err);
  process.exit(1);
});

// ── TxLINE mode — the strongest artifact ─────────────────────────────
//
// A vault bound to TxLINE's Merkle validator on a real finished fixture:
// the claim is proven by TxLINE's anchored Merkle tree (the same proof
// the peer-vault sports markets settle on), not by an operator's key.
// Same vault flow — create/commit/launch/resolve/claim, all stock
// pm-AMM except resolution — different oracle, because the binding is
// per-vault: this vault's authority pinned the TxLINE program, its
// daily-scores roots PDA, and the exact claim.

/** Find a replayable fixture (finished, historical scores, goals proof)
 * — explicit --fixture <id>, or the first working one in the snapshot. */
async function findTxlineFixture(): Promise<{
  fixture: Fixture;
  seq: number;
  statKey: number;
  value: number;
  threshold: number;
  proof: Awaited<ReturnType<typeof fetchStatValidation>>;
  network: ReturnType<typeof loadCredentials>["network"];
  creds: ReturnType<typeof loadCredentials>["creds"];
}> {
  const { network, creds } = loadCredentials();
  const explicitId = arg("fixture") ? Number(arg("fixture")) : undefined;
  const statKey = argNum("stat-key") ?? 1; // 1 = total goals
  const fixtures = await fetchFixtures(network, creds);
  let candidates: Fixture[];
  if (explicitId) {
    const fromSnapshot = fixtures.filter((f) => f.FixtureId === explicitId);
    if (fromSnapshot.length > 0) {
      candidates = fromSnapshot;
    } else {
      // Finished fixtures age out of the live snapshot well before the
      // replay window opens (~6h after FT). With an explicit id, probe the
      // historical endpoint directly instead of giving up.
      candidates = [
        {
          FixtureId: explicitId,
          GameState: GamePhase.Finished,
          StartTime: 0,
          Participant1: arg("p1") ?? "Home",
          Participant2: arg("p2") ?? "Away",
          Participant1IsHome: true,
        },
      ];
    }
  } else {
    candidates = fixtures.filter(isFixtureFinished);
  }
  for (const fixture of candidates) {
    const fixtureId = fixture.FixtureId;
    let scores;
    try {
      scores = await fetchHistoricalScores(network, creds, fixtureId);
    } catch {
      continue;
    }
    if (!scores || scores.length === 0) continue;
    const last = scores[scores.length - 1];
    const seq = last.Seq ?? (last as { seq?: number }).seq ?? scores.length;
    try {
      const proof = await fetchStatValidation(network, creds, fixtureId, seq, statKey);
      const value = Number(proof.statToProve.value);
      // Integer goal line: the market settles YES iff value > threshold,
      // so threshold = value - 1 makes the (real) final score settle YES.
      return { fixture, seq, statKey, value, threshold: value - 1, proof, network, creds };
    } catch {
      continue;
    }
  }
  throw new Error(
    "no replayable fixture with a working goals proof in the window — pass --fixture <id> or retry later"
  );
}


/**
 * create-fixture — a TxLINE-bound vault on an UPCOMING fixture: a real
 * prediction market (outcome unknown at commit time), resolving from
 * TxLINE's anchored Merkle proof hours after full time. The video
 * artifact and the judging-week theater in one.
 *
 *   npx tsx examples/pm-amm-desk/vault.ts create-fixture --fixture 18147071 --threshold 2
 *
 * Commit window runs from now until kickoff (minus a small buffer);
 * the desk launches after the window closes, and settles once the
 * proof opens (~6h after FT) with plain \`settle-txline\` — the seq is
 * resolved from the final scoreline at that point.
 */
async function cmdCreateFixture(desk: Keypair, client: PmAmmClient, resolverPda: PublicKey): Promise<void> {
  const fixtureId = Number(arg("fixture"));
  if (!fixtureId) throw new Error("create-fixture needs --fixture <id>");
  const threshold = argNum("threshold") ?? 2; // YES iff total goals > threshold (over 2 = 3+ goals)
  const statKey = argNum("stat-key") ?? 1;
  const { network, creds } = loadCredentials();
  const fixtures = await fetchFixtures(network, creds);
  const fixture = fixtures.find((f) => f.FixtureId === fixtureId);
  if (!fixture) throw new Error(`fixture ${fixtureId} not in the snapshot`);
  const startMs = Number(fixture.StartTime);
  const nowMs = Date.now();
  const bufferSecs = argNum("kickoff-buffer-secs") ?? 300;
  const commitSecs = Math.floor((startMs - nowMs) / 1000) - bufferSecs;
  if (commitSecs < 120) {
    throw new Error(`fixture kicks off too soon (${Math.floor((startMs - nowMs) / 60)}min) — commit window would be ${commitSecs}s`);
  }
  const marketSecs = argNum("market-secs") ?? 5 * 3600;

  const home = fixture.Participant1IsHome ? fixture.Participant1 : fixture.Participant2;
  const away = fixture.Participant1IsHome ? fixture.Participant2 : fixture.Participant1;
  const name = `${home} vs ${away}: goals over ${threshold}`;
  const statement = `total_goals_over:${threshold}:${fixtureId}`;

  const txlineProgramId = new PublicKey(TXLINE_ORACLE_PROGRAM_IDS[network === "mainnet" ? "mainnet" : "devnet"]);
  // The daily-scores tree is keyed by epoch day of the stat timestamps;
  // for afternoon/evening UTC kickoffs that is the fixture's own day.
  const epochDay = Math.floor(startMs / 1000 / 86400);
  const [rootsPda] = deriveDailyScoresRootsPda(txlineProgramId, epochDay);

  const out = await client.send.createBetVault({
    name: name.slice(0, 64),
    commitDurationSecs: commitSecs,
    marketDurationSecs: marketSecs,
    minTotal: argNum("min-total") ?? 20,
    lpBps: argNum("lp-bps") ?? 5000,
    resolver: resolverPda,
    voidGraceSecs: argNum("void-grace-secs") ?? 3600,
  });
  const entry: VaultEntry = {
    vaultId: out.vaultId,
    vaultPda: out.betVaultPda,
    name,
    statement,
    statKey,
    op: 0, // gte — GreaterThan predicate ("over")
    threshold,
    scale: 1,
    fixtureRef: String(fixtureId),
    referenceTs: Math.floor(startMs / 1000),
    oracle: "txline",
    fixtureId,
    // no seq — resolved from the final scoreline at settle time
    network,
  };
  const entries = loadRegistry();
  entries.push(entry);
  saveRegistry(entries);
  console.log(`vault ${out.vaultId} created (${out.betVaultPda})`);
  console.log(`  ${name} — kickoff ${new Date(startMs).toUTCString()}`);
  console.log(`  commit window: ${Math.floor(commitSecs / 3600)}h ${Math.floor((commitSecs % 3600) / 60)}m (closes ~${new Date(nowMs + commitSecs * 1000).toUTCString().slice(0, 22)})`);
  console.log(`  claim: "${statement}" — TxLINE epoch day ${epochDay}`);
  const bindSig = await sendAndConfirm(
    desk,
    [buildBindPmammVaultIx(desk.publicKey, new PublicKey(out.betVaultPda), statement, txlineProgramId, [rootsPda])],
    "bind TxLINE verifier"
  );
  console.log(`  verifier pinned (TxLINE program ${txlineProgramId.toBase58().slice(0, 8)}…, roots PDA ${rootsPda.toBase58().slice(0, 8)}…): ${bindSig}`);
  console.log(`  sig: ${out.signature}`);
  console.log(`next: seed commits → launch after the window closes → settle-txline once the proof opens`);
}

async function cmdCreateTxline(desk: Keypair, client: PmAmmClient, resolverPda: PublicKey): Promise<void> {
  const found = await findTxlineFixture();
  const { fixture, seq, statKey, value, threshold, network } = found;
  const fixtureId = fixture.FixtureId;
  const txlineProgramId = new PublicKey(TXLINE_ORACLE_PROGRAM_IDS[network === "mainnet" ? "mainnet" : "devnet"]);
  const epochDay = epochDayFromTimestamp(found.proof.summary.updateStats.minTimestamp);
  const [rootsPda] = deriveDailyScoresRootsPda(txlineProgramId, epochDay);
  const statement = `total_goals_over:${threshold}:${fixtureId}`;
  const name = `${fixture.Participant1 ?? "Home"} vs ${fixture.Participant2 ?? "Away"}: goals over ${threshold}`;

  console.log(`fixture ${fixtureId} (${fixture.Competition ?? "?"}) — final ${statKey === 1 ? "goals" : `stat ${statKey}`} = ${value}`);
  console.log(`  Merkle root anchored in TxLINE's daily-scores tree (epoch_day=${epochDay})`);

  const out = await client.send.createBetVault({
    name: name.slice(0, 64),
    commitDurationSecs: argNum("commit-secs") ?? 60,
    marketDurationSecs: argNum("market-secs") ?? 450,
    minTotal: argNum("min-total") ?? 20,
    lpBps: argNum("lp-bps") ?? 5000,
    resolver: resolverPda,
    voidGraceSecs: argNum("void-grace-secs") ?? 3600,
  });
  const entry: VaultEntry = {
    vaultId: out.vaultId,
    vaultPda: out.betVaultPda,
    name,
    statement,
    statKey,
    op: 0, // gte — matches the on-chain GreaterThan predicate
    threshold,
    scale: 1,
    fixtureRef: String(fixtureId),
    referenceTs: Math.floor(Date.now() / 1000),
    oracle: "txline",
    fixtureId,
    seq,
    network,
  };
  const entries = loadRegistry();
  entries.push(entry);
  saveRegistry(entries);
  console.log(`vault ${out.vaultId} created (${out.betVaultPda})`);
  console.log(`  resolver (Stoppage proof-gated PDA): ${resolverPda.toBase58()}`);
  console.log(`  claim: "${statement}"`);
  // Pin the verifier: the TxLINE Merkle validator, its anchored-roots
  // PDA for this epoch day, and the exact claim. Immutable from here.
  const bindSig = await sendAndConfirm(
    desk,
    [buildBindPmammVaultIx(desk.publicKey, new PublicKey(out.betVaultPda), statement, txlineProgramId, [rootsPda])],
    "bind TxLINE verifier"
  );
  console.log(`  verifier pinned (TxLINE program ${txlineProgramId.toBase58().slice(0, 8)}…, roots PDA ${rootsPda.toBase58().slice(0, 8)}…): ${bindSig}`);
  console.log(`  sig: ${out.signature}`);
  console.log(`next: commit <id> --side yes|no --amount N → launch <id> → settle-txline <id>`);
}

async function cmdSettleTxline(
  desk: Keypair,
  entry: VaultEntry,
  vaultPda: PublicKey
): Promise<void> {
  if (!entry.marketPda) throw new Error("vault not launched — run launch first");
  const [bindingPda] = derivePmammBindingPda(vaultPda);
  if (!(await connection.getAccountInfo(bindingPda))) {
    throw new Error("no verifier binding for this vault — create-txline writes it");
  }
  const { network, creds } = loadCredentials();
  // Vaults created pre-match (create-fixture) carry no seq — the match
  // hadn't been played yet. Resolve it now from the final scoreline.
  if (entry.seq === undefined) {
    const scores = await fetchHistoricalScores(network, creds, entry.fixtureId!);
    if (!scores || scores.length === 0) {
      throw new Error(`no historical scores for fixture ${entry.fixtureId} yet — match not covered or not finished`);
    }
    const last = scores[scores.length - 1];
    entry.seq = last.Seq ?? (last as { seq?: number }).seq ?? scores.length;
    const entries = loadRegistry();
    const idx = entries.findIndex((x) => x.vaultId === entry.vaultId);
    if (idx >= 0) {
      entries[idx] = entry;
      saveRegistry(entries);
    }
    console.log(`  resolved final seq ${entry.seq} from ${scores.length} score entries`);
  }
  const proof = await fetchStatValidation(network, creds, entry.fixtureId!, entry.seq!, entry.statKey ?? 1);
  const value = Number(proof.statToProve.value);
  const holds = value > entry.threshold;
  const winningSide = holds ? 0 : 1; // pm-AMM Side: 0 = Yes, 1 = No
  console.log(`settling "${entry.statement}" — TxLINE-anchored final value ${value} → ${holds ? "YES" : "NO"} wins`);

  const eventStatRoot = toBytes32(proof.eventStatRoot);
  const subTreeRoot = toBytes32(proof.summary.eventStatsSubTreeRoot);
  const mapNodes = (nodes: ReturnType<typeof normalizeProof>) =>
    nodes.map((n) => ({ hash: n.hash, isRightSibling: n.isRightSibling }));
  const txlineProgramId = new PublicKey(
    TXLINE_ORACLE_PROGRAM_IDS[network === "mainnet" ? "mainnet" : "devnet"]
  );
  const epochDay = epochDayFromTimestamp(proof.summary.updateStats.minTimestamp);
  const [rootsPda] = deriveDailyScoresRootsPda(txlineProgramId, epochDay);
  const txlineIxData = buildTxlineValidateStatData({
    ts: proof.summary.updateStats.minTimestamp,
    fixtureSummary: {
      fixtureId: proof.summary.fixtureId,
      updateStats: {
        updateCount: proof.summary.updateStats.updateCount,
        minTimestamp: proof.summary.updateStats.minTimestamp,
        maxTimestamp: proof.summary.updateStats.maxTimestamp,
      },
      eventsSubTreeRoot: subTreeRoot,
    },
    fixtureProof: mapNodes(normalizeProof(proof.subTreeProof)),
    mainTreeProof: mapNodes(normalizeProof(proof.mainTreeProof)),
    // GreaterThan — "over" claims
    predicate: { threshold: entry.threshold, comparison: 0 },
    statA: {
      statToProve: {
        key: proof.statToProve.key,
        value: proof.statToProve.value,
        period: proof.statToProve.period ?? 0,
      },
      eventStatRoot,
      statProof: mapNodes(normalizeProof(proof.statProof)),
    },
    statB: null,
    op: null,
  });

  const resolveIx = buildResolvePmammVaultIx(
    desk.publicKey,
    vaultPda,
    new PublicKey(entry.marketPda),
    txlineProgramId,
    [rootsPda],
    entry.statement,
    eventStatRoot,
    winningSide,
    txlineIxData
  );
  const sig = await sendAndConfirm(
    desk,
    [
      ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }),
      resolveIx,
    ],
    "proof-gated resolve (TxLINE Merkle proof)"
  );
  console.log(
    `resolved proof-gated — TxLINE Merkle proof verified on-chain (${proof.statProof.length} stat nodes + ` +
      `${proof.subTreeProof.length} subtree + ${proof.mainTreeProof.length} main), vault CPI signed by ` +
      `${derivePmammResolverPda()[0].toBase58()}: ${sig}`
  );
}
