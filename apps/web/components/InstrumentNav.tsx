"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useSessionKey } from "@/lib/session-key/useSessionKey";
import { usePmammSigner } from "@/components/PmammSignerProvider";
import { useStoppageStore, computeHistoryStats } from "@/store";
import { getMatchSoundsEnabled, setMatchSoundsEnabled } from "@/components/LiveMatchBar";
import { formatSessionCountdown } from "@/lib/format";

const WalletMultiButton = dynamic(
  () => import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton),
  { ssr: false, loading: () => <div className="h-10 w-32" /> }
);

const primaryRoutes = [
  { href: "/", label: "Desk", title: "Home desk — featured fixture and live protocol stats" },
  { href: "/markets", label: "Fixtures", title: "Every fixture and market, grouped by match" },
  { href: "/pmamm", label: "Vaults", title: "Proof-gated pm-AMM Bet Vaults — the live integration" },
  { href: "/receipts", label: "Receipts", title: "Every proof-gated settlement — the cumulative track record" },
];

const moreRoutes = [
  { href: "/match", label: "Match room", title: "Scoreboard and every market for a match" },
  { href: "/calibration", label: "Calibration", title: "Model pricing calibration" },
  { href: "/operators", label: "Operators", title: "Validator integration for operators" },
  { href: "/tactics", label: "Gaffer", title: "Watch Jev manage the last ten minutes — simulated passage, every decision live" },
];

/**
 * Nav link with visible progress: the route lights up the instant you
 * click it (pressed state) and stays lit until the new page renders.
 * Navigation runs through router.push inside startTransition, so
 * isPending genuinely tracks the route change; the pressed flag is a
 * safety net with a timeout for same-route clicks and cached navigations
 * that resolve before React reports pending. The busy state is mirrored
 * to the header via onBusy, which drives the nav-level progress bar.
 * Modifier/new-tab clicks fall through to the browser untouched.
 */
function NavRouteLink({
  href,
  label,
  title,
  active,
  badge,
  onBusy,
}: {
  href: string;
  label: string;
  title: string;
  active: boolean;
  badge?: number;
  onBusy: (busy: boolean) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pressed, setPressed] = useState(false);
  const busy = isPending || pressed;

  useEffect(() => {
    onBusy(busy);
    return () => { if (busy) onBusy(false); };
  }, [busy, onBusy]);

  // Safety: never stay lit longer than a beat. Cached navigations and
  // same-route clicks resolve faster than React flips isPending, and a
  // hung route shouldn't leave the nav glowing forever.
  useEffect(() => {
    if (!busy) return;
    const timer = window.setTimeout(() => setPressed(false), 1500);
    return () => window.clearTimeout(timer);
  }, [busy]);

  // Normal path: the transition's pending window closes once the new
  // route has rendered — drop the local pressed flag with it.
  useEffect(() => {
    if (!isPending && pressed) setPressed(false);
  }, [isPending, pressed]);

  return (
    <Link
      className={`nav-route ${active ? "active" : ""} ${busy ? "nav-route--navigating" : ""}`}
      href={href}
      title={title}
      aria-current={active ? "page" : undefined}
      onClick={(e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        setPressed(true);
        startTransition(() => {
          router.push(href);
        });
      }}
    >
      <span className="st-roll-link">
        <span className="st-roll-link__inner" data-label={label}>{label}</span>
      </span>
      {badge != null && badge > 0 && (
        <span className="nav-positions-badge" aria-label={`${badge} open positions`}>{badge}</span>
      )}
    </Link>
  );
}

/** Compact utility menu — deep links that don't earn a top-level slot. */
function MoreMenu() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onPointer = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("touchstart", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("touchstart", onPointer);
    };
  }, [open]);

  return (
    <span className="st-nav-more" ref={rootRef}>
      <button
        type="button"
        className="st-nav-more__button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        More ▾
      </button>
      {open && (
        <span className="st-nav-more__menu" role="menu">
          {moreRoutes.map((route) => (
            <Link key={route.href} href={route.href} role="menuitem" title={route.title}>
              {route.label}
            </Link>
          ))}
        </span>
      )}
    </span>
  );
}

function short(base58: string): string {
  return `${base58.slice(0, 4)}…${base58.slice(-4)}`;
}

/** Unified wallet/burner identity — replaces a bare Select Wallet with the
 * actual signer state: a lime burner pill with popover, or the real wallet
 * button with an mUSDC badge. */
function SignerSlot() {
  const {
    handle,
    owner,
    musdc,
    sol,
    busyKey,
    startBurner,
    discardBurner,
    openWalletModal,
    requestFaucet,
  } = usePmammSigner();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onPointer = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("touchstart", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("touchstart", onPointer);
    };
  }, [open]);

  if (handle?.kind === "burner" && owner) {
    return (
      <span className="st-burner" ref={rootRef}>
        <button
          type="button"
          className="st-burner-pill st-tabular"
          aria-expanded={open}
          aria-haspopup="menu"
          onClick={() => setOpen((v) => !v)}
        >
          <i className="live-dot" /> burner {short(owner.toBase58())}
          {musdc !== null && <b> · {musdc.toFixed(0)} mUSDC</b>}
        </button>
        {open && (
          <span className="st-burner-menu" role="menu">
            <span className="st-burner-bal st-tabular">
              {musdc === null ? "…" : musdc.toFixed(0)} mUSDC · {sol === null ? "…" : sol.toFixed(3)} SOL
            </span>
            <button
              type="button"
              role="menuitem"
              disabled={busyKey !== null}
              onClick={() => {
                setOpen(false);
                void requestFaucet();
              }}
            >
              Get devnet funds
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                openWalletModal();
              }}
            >
              Connect external wallet
            </button>
            <button
              type="button"
              role="menuitem"
              className="st-burner-menu-danger"
              onClick={() => {
                setOpen(false);
                discardBurner();
              }}
            >
              Discard burner
            </button>
          </span>
        )}
      </span>
    );
  }

  if (handle?.kind === "wallet") {
    return (
      <>
        {musdc !== null && musdc > 0 && (
          <span className="st-musdc-badge st-tabular">{musdc.toFixed(0)} mUSDC</span>
        )}
        <WalletMultiButton />
      </>
    );
  }

  return (
    <>
      <button type="button" className="st-burner-start" onClick={startBurner} title="One-click burner wallet — devnet only">
        Burner
      </button>
      <WalletMultiButton />
    </>
  );
}

export function InstrumentNav() {
  const pathname = usePathname();
  const { state } = useSessionKey();
  const history = useStoppageStore((s) => s.history);
  const feedState = useStoppageStore((s) => s.feedState);
  const positions = useStoppageStore((s) => s.positions);
  const markets = useStoppageStore((s) => s.markets);
  const stats = useMemo(() => computeHistoryStats(history), [history]);
  const isHotStreak = stats.currentStreak >= 3;

  const openPositions = useMemo(
    () =>
      Object.values(positions).filter(
        (p) => p.amountLamports > 0 && markets[p.marketId]?.status !== "settled" && markets[p.marketId]?.status !== "void"
      ).length,
    [positions, markets]
  );

  // Header-level progress bar: any route link busy → bar animates.
  const [anyBusy, setAnyBusy] = useState(false);
  // Belt-and-suspenders: a completed route change always clears the bar,
  // even if a link's busy flag were stuck.
  useEffect(() => { setAnyBusy(false); }, [pathname]);

  const [soundOn, setSoundOn] = useState(true);
  useEffect(() => { setSoundOn(getMatchSoundsEnabled()); }, []);
  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setMatchSoundsEnabled(next);
  };

  const feedLabel = feedState === "connected" ? "Live" : feedState === "polling" ? "Polling" : "Offline";

  return (
    <header className={`app-nav instrument-nav ${anyBusy ? "instrument-nav--navigating" : ""}`}>
      <Link href="/" className="wordmark" aria-label="Stoppage match desk">
        STOPPAGE<span>.</span>
        {isHotStreak && (
          <span className="hot-streak-badge" title={`On a hot streak of ${stats.currentStreak} wins!`}>
            🔥 {stats.currentStreak}
          </span>
        )}
      </Link>
      <nav className="nav-routes" aria-label="Primary navigation">
        {primaryRoutes.map((route) => {
          const active = route.href === "/" ? pathname === "/" : pathname.startsWith(route.href);
          return (
            <NavRouteLink
              key={route.href}
              href={route.href}
              label={route.label}
              title={route.title}
              active={active}
              onBusy={setAnyBusy}
            />
          );
        })}
        <NavRouteLink
          href="/positions"
          label="Positions"
          title="Your open calls and history"
          active={pathname.startsWith("/positions")}
          badge={openPositions}
          onBusy={setAnyBusy}
        />
        <MoreMenu />
      </nav>
      <div className="nav-right-cluster">
        <span className={`nav-feed nav-feed--${feedState}`} title={`On-chain feed: ${feedLabel.toLowerCase()}`}>
          <i className={feedState === "connected" ? "live-dot" : feedState === "polling" ? "schedule-dot" : "offline-dot"} />
          <span className="nav-feed-label">{feedLabel}</span>
        </span>
        <button type="button" className="nav-sound-toggle" onClick={toggleSound} aria-label={soundOn ? "Mute match sounds" : "Unmute match sounds"} title={soundOn ? "Mute match sounds" : "Unmute match sounds"}>
          {soundOn ? (
            <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <path d="M3 6.2v3.6h2.4L9 12.6V3.4L5.4 6.2H3z" fill="currentColor" />
              <path d="M11 5.5a3.4 3.4 0 0 1 0 5M12.6 4a5.4 5.4 0 0 1 0 8" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" />
            </svg>
          ) : (
            <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <path d="M3 6.2v3.6h2.4L9 12.6V3.4L5.4 6.2H3z" fill="currentColor" />
              <path d="M11.2 6.2l3.6 3.6M14.8 6.2l-3.6 3.6" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" />
            </svg>
          )}
        </button>
        <Link
          href="/#setup-prompt"
          className={`nav-session nav-session-link ${state.delegated ? "nav-session--active" : ""}`}
          title={state.expiresAt ? `One-tap expires ${formatSessionCountdown(state.expiresAt)}` : "Set up one-tap betting"}
        >
          <i className={state.delegated ? "live-dot" : "schedule-dot"} />
          <span className="nav-session-text">
            {state.delegated && state.expiresAt
              ? `One-tap · ${formatSessionCountdown(state.expiresAt)}`
              : state.paused
              ? "Paused"
              : "One-tap"}
          </span>
        </Link>
      </div>
      <div className="st-nav-right">
        <span className="st-more-mobile">
          <MoreMenu />
        </span>
        <div className="nav-wallet st-nav-identity"><SignerSlot /></div>
      </div>
    </header>
  );
}
