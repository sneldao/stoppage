"use client";

/**
 * MobileTabBar — native-feel bottom navigation for ≤640px. Owns primary
 * navigation on mobile (the top header's .nav-routes is hidden there).
 * Rendered by CSS only at that width; fixed above the safe area.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { usePmammSigner } from "@/components/PmammSignerProvider";
import { useStoppageStore } from "@/store";

const ICON = {
  desk: (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 8 9 2.5 15.5 8" />
      <path d="M4.5 7v7.5h9V7" />
    </svg>
  ),
  fixtures: (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2.5" y="3" width="13" height="12" rx="1.5" />
      <path d="M2.5 7h13M6 3v12" />
    </svg>
  ),
  vaults: (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="7" width="12" height="8.5" rx="1.5" />
      <path d="M6 7V5a3 3 0 0 1 6 0v2" />
      <circle cx="9" cy="11.2" r="1.2" />
    </svg>
  ),
  receipts: (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 2.5h7l2 2v11h-9z" />
      <path d="M6.5 8h5M6.5 11h5" />
    </svg>
  ),
  positions: (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 15V9M8.5 15V5M14 15v-4" />
    </svg>
  ),
};

const TABS = [
  { href: "/", label: "Desk", icon: ICON.desk },
  { href: "/markets", label: "Fixtures", icon: ICON.fixtures },
  { href: "/pmamm", label: "Vaults", icon: ICON.vaults },
  { href: "/receipts", label: "Receipts", icon: ICON.receipts },
  { href: "/positions", label: "Positions", icon: ICON.positions },
];

export function MobileTabBar() {
  const pathname = usePathname();
  const positions = useStoppageStore((s) => s.positions);
  const markets = useStoppageStore((s) => s.markets);
  const { positions: vaultPositions } = usePmammSigner();

  const openCount = useMemo(() => {
    const pari = Object.values(positions).filter(
      (p) =>
        p.amountLamports > 0 &&
        markets[p.marketId]?.status !== "settled" &&
        markets[p.marketId]?.status !== "void"
    ).length;
    const vaults = Object.values(vaultPositions).filter(
      (p) => p.exists && (p.yesAmount > 0 || p.noAmount > 0)
    ).length;
    return pari + vaults;
  }, [positions, markets, vaultPositions]);

  return (
    <nav className="st-tabbar" aria-label="Primary navigation">
      {TABS.map((tab) => {
        const active = tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`st-tab${active ? " is-active" : ""}`}
            aria-current={active ? "page" : undefined}
          >
            <span className="st-tab-icon">
              {tab.icon}
              {tab.href === "/positions" && openCount > 0 && (
                <i className="st-tab-dot" aria-label={`${openCount} open positions`} />
              )}
            </span>
            <span className="st-tab-label">{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
