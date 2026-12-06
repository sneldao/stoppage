"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { PagePulse } from "@/components/MatchPulse";

interface Crumb {
  label: string;
  href?: string;
}

export function PageShell({
  title,
  lede,
  breadcrumb,
  action,
  pulse = false,
  children,
}: {
  title: ReactNode;
  lede?: ReactNode;
  breadcrumb?: Crumb[];
  action?: ReactNode;
  pulse?: boolean;
  children: ReactNode;
}) {
  return (
    <main className="app-shell">
      <div className="st-page">
        {pulse && <PagePulse />}
        <header className="st-page-head">
          {breadcrumb && breadcrumb.length > 0 && (
            <nav className="st-breadcrumb" aria-label="Breadcrumb">
              {breadcrumb.map((c, i) => (
                <span key={i}>
                  {i > 0 && (
                    <span aria-hidden="true">/</span>
                  )}{" "}
                  {c.href ? (
                    <Link href={c.href}>{c.label}</Link>
                  ) : (
                    <span aria-current="page">{c.label}</span>
                  )}
                </span>
              ))}
            </nav>
          )}
          <div className="st-page-title-row">
            <h1 className="st-page-title">{title}</h1>
            {action && <div className="st-page-action">{action}</div>}
          </div>
          {lede && <p className="st-page-lede">{lede}</p>}
        </header>
        {children}
      </div>
    </main>
  );
}
