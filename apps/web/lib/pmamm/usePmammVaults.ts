"use client";

import { useEffect, useState } from "react";

/**
 * Shared pm-AMM vault reader. Every surface (Home desk, Fixtures board,
 * Match room, /pmamm) reads the same module-level cache so navigating
 * between routes renders the last-known pot instantly, with a 30s poll
 * refreshing it in the background — never a loading flicker.
 */

export interface PmammVaultBinding {
  vault: string;
  authority: string;
  validatorProgram: string;
  statement: string;
  createdAt: number;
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
  winningSide: 0 | 1 | 2;
  settled: boolean;
  marketEndTs: number;
  commitEndTs: number;
  binding: PmammVaultBinding | null;
}

const POLL_MS = 30_000;

// Module-level cache + subscriber fan-out.
let cachedVaults: PmammVaultRow[] | null = null;
let inflight: Promise<void> | null = null;
let pollTimer: number | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

async function fetchVaults() {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const res = await fetch("/api/pmamm/vaults", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { ok?: boolean; vaults?: PmammVaultRow[] };
      if (json.ok && Array.isArray(json.vaults)) {
        cachedVaults = json.vaults;
        notify();
      }
    } catch {
      /* non-fatal — keep serving the cache */
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

function ensurePolling() {
  if (pollTimer !== null) return;
  void fetchVaults();
  pollTimer = window.setInterval(() => void fetchVaults(), POLL_MS);
}

export function usePmammVaults() {
  const [vaults, setVaults] = useState<PmammVaultRow[] | null>(cachedVaults);

  useEffect(() => {
    ensurePolling();
    const sync = () => setVaults(cachedVaults);
    listeners.add(sync);
    // Another consumer may have warmed the cache before this mount.
    if (cachedVaults !== vaults) setVaults(cachedVaults);
    return () => {
      listeners.delete(sync);
      if (listeners.size === 0 && pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { vaults: vaults ?? [], loading: vaults === null, refreshVaults: fetchVaults };
}
