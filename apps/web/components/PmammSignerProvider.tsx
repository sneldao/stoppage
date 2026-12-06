"use client";

/**
 * PmammSignerProvider — one signer, balances, positions, tx state, and the
 * global TradeDrawer for every pm-AMM surface. Lifted verbatim out of
 * PmammTrade so the Desk card, Fixtures board, Match room, Header pill,
 * /pmamm panel, and /positions all share the same burner/wallet owner —
 * a commit in the drawer instantly appears everywhere else.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { Keypair, PublicKey } from "@solana/web3.js";
import {
  buildClaimTx,
  buildCommitTx,
  clearBurner,
  createBurner,
  fetchMusdcBalance,
  fetchSolBalance,
  fetchVaultPosition,
  loadBurner,
  sendTx,
  signerPubkey,
  type SignerHandle,
  type VaultPosition,
} from "@/lib/pmamm-trade";
import { usePmammVaults } from "@/lib/pmamm/usePmammVaults";

export type PmammTxState =
  | { phase: "idle" }
  | { phase: "working"; note: string }
  | { phase: "done"; note: string; sig?: string }
  | { phase: "error"; note: string };

export interface PmammSignerContextValue {
  burner: Keypair | null;
  handle: SignerHandle | null;
  owner: PublicKey | null;
  musdc: number | null;
  sol: number | null;
  positions: Record<string, VaultPosition>;
  txState: PmammTxState;
  busyKey: string | null;
  drawerVaultId: string | null;
  startBurner: () => void;
  discardBurner: () => void;
  disconnectWallet: () => void;
  openWalletModal: () => void;
  requestFaucet: () => Promise<void>;
  commitVault: (vaultPda: string, side: "yes" | "no", amountMusdc: number) => Promise<void>;
  claimVault: (vaultPda: string) => Promise<void>;
  refreshBalances: () => Promise<void>;
  refreshPositions: () => Promise<void>;
  clearTxState: () => void;
  openTradeDrawer: (vaultId: string) => void;
  closeTradeDrawer: () => void;
}

const PmammSignerContext = createContext<PmammSignerContextValue | null>(null);

export function usePmammSigner(): PmammSignerContextValue {
  const ctx = useContext(PmammSignerContext);
  if (!ctx) {
    throw new Error("usePmammSigner must be used inside <PmammSignerProvider>");
  }
  return ctx;
}

export function PmammSignerProvider({ children }: { children: ReactNode }) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const walletModal = useWalletModal();
  const { vaults, refreshVaults } = usePmammVaults();

  const [burner, setBurner] = useState<Keypair | null>(null);
  const [musdc, setMusdc] = useState<number | null>(null);
  const [sol, setSol] = useState<number | null>(null);
  const [positions, setPositions] = useState<Record<string, VaultPosition>>({});
  const [txState, setTxState] = useState<PmammTxState>({ phase: "idle" });
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [drawerVaultId, setDrawerVaultId] = useState<string | null>(null);

  // Restore a burner on first client render.
  useEffect(() => {
    setBurner(loadBurner());
  }, []);

  // Wallet wins when connected; otherwise the burner signs.
  const handle: SignerHandle | null = useMemo(() => {
    if (wallet.publicKey && wallet.sendTransaction) {
      return {
        kind: "wallet",
        publicKey: wallet.publicKey,
        sendTransaction: wallet.sendTransaction,
      };
    }
    if (burner) return { kind: "burner", keypair: burner };
    return null;
  }, [wallet.publicKey, wallet.sendTransaction, burner]);

  const owner = handle ? signerPubkey(handle) : null;

  const refreshBalances = useCallback(async () => {
    if (!owner) return;
    const [m, s] = await Promise.all([
      fetchMusdcBalance(connection, owner),
      fetchSolBalance(connection, owner),
    ]);
    setMusdc(m);
    setSol(s);
  }, [connection, owner]);

  const refreshPositions = useCallback(async () => {
    if (!owner) {
      setPositions({});
      return;
    }
    const out: Record<string, VaultPosition> = {};
    await Promise.all(
      vaults.map(async (v) => {
        try {
          out[v.vaultPda] = await fetchVaultPosition(
            connection,
            owner,
            new PublicKey(v.vaultPda)
          );
        } catch {
          /* position may not exist yet */
        }
      })
    );
    setPositions(out);
  }, [connection, owner, vaults]);

  useEffect(() => {
    void refreshBalances();
    void refreshPositions();
  }, [refreshBalances, refreshPositions]);

  async function runTx(key: string, note: string, build: () => Promise<Parameters<typeof sendTx>[2]>) {
    if (!handle) return;
    setBusyKey(key);
    setTxState({ phase: "working", note });
    try {
      const ixs = await build();
      const sig = await sendTx(connection, handle, ixs);
      setTxState({ phase: "done", note: "confirmed", sig });
      await Promise.all([refreshBalances(), refreshPositions()]);
      refreshVaults();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "transaction failed";
      setTxState({
        phase: "error",
        note: msg.includes("User rejected") ? "declined in wallet — nothing sent" : msg.slice(0, 180),
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function requestFaucet() {
    if (!owner) return;
    setBusyKey("faucet");
    setTxState({ phase: "working", note: "requesting devnet mUSDC + SOL…" });
    try {
      const res = await fetch("/api/pmamm/faucet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: owner.toBase58() }),
      });
      const body = await res.json();
      if (!body.ok) {
        setTxState({
          phase: "error",
          note:
            res.status === 429
              ? "faucet is rate-limited to one claim per hour per wallet"
              : `faucet: ${body.error ?? "failed"}`,
        });
      } else {
        setTxState({ phase: "done", note: "faucet drip landed — wait a beat for confirmation" });
        setTimeout(() => void refreshBalances(), 4000);
      }
    } catch {
      setTxState({ phase: "error", note: "faucet request failed" });
    } finally {
      setBusyKey(null);
    }
  }

  const commitVault = useCallback(
    (vaultPda: string, side: "yes" | "no", amountMusdc: number) =>
      runTx(vaultPda, `committing ${amountMusdc} mUSDC ${side.toUpperCase()}…`, () =>
        buildCommitTx(connection, owner!, new PublicKey(vaultPda), side, amountMusdc)
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [connection, owner, handle]
  );

  const claimVault = useCallback(
    (vaultPda: string) =>
      runTx(vaultPda, "claiming…", () =>
        buildClaimTx(connection, owner!, new PublicKey(vaultPda))
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [connection, owner, handle]
  );

  const value: PmammSignerContextValue = {
    burner,
    handle,
    owner,
    musdc,
    sol,
    positions,
    txState,
    busyKey,
    drawerVaultId,
    startBurner: () => setBurner(createBurner()),
    discardBurner: () => {
      clearBurner();
      setBurner(null);
    },
    disconnectWallet: () => void wallet.disconnect(),
    openWalletModal: () => walletModal.setVisible(true),
    requestFaucet,
    commitVault,
    claimVault,
    refreshBalances,
    refreshPositions,
    clearTxState: () => setTxState({ phase: "idle" }),
    openTradeDrawer: (vaultId: string) => setDrawerVaultId(vaultId),
    closeTradeDrawer: () => setDrawerVaultId(null),
  };

  return (
    <PmammSignerContext.Provider value={value}>
      {children}
    </PmammSignerContext.Provider>
  );
}
