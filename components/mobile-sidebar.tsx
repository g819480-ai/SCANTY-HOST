"use client";

import { useState } from "react";
import Link from "next/link";

type MobileSidebarProps = {
  email: string;
};

export default function MobileSidebar({
  email,
}: MobileSidebarProps) {
  const [open, setOpen] = useState(false);

  function closeMenu() {
    setOpen(false);
  }

  return (
    <>
      <div className="mobile-menu-bar">
        <button
          type="button"
          className="mobile-menu-trigger"
          onClick={() => setOpen(true)}
          aria-label="Open navigation menu"
        >
          ☰
        </button>

        <Link
          href="/"
          className="mobile-menu-brand"
        >
          <b>S</b>
          <span>
            SCANTY <strong>HOST</strong>
          </span>
        </Link>

        <span className="mobile-menu-indicator">
          ● ONLINE
        </span>
      </div>

      {open && (
        <div
          className="mobile-menu-overlay"
          onClick={closeMenu}
        />
      )}

      <aside
        className={`mobile-sidebar ${
          open ? "mobile-sidebar-open" : ""
        }`}
      >
        <div className="mobile-sidebar-heading">
          <div className="mobile-sidebar-brand">
            <b>S</b>
            <span>
              SCANTY <strong>HOST</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={closeMenu}
            className="mobile-menu-close"
            aria-label="Close navigation menu"
          >
            ×
          </button>
        </div>

        <div className="mobile-sidebar-label">
          MAIN MENU
        </div>

        <nav className="mobile-sidebar-nav">
          <Link
            href="/"
            className="mobile-nav-active"
            onClick={closeMenu}
          >
            <span>▦</span> Dashboard
          </Link>

          <Link
            href="/bots"
            onClick={closeMenu}
          >
            <span>▣</span> My Bots
          </Link>

          <Link
            href="/#marketplace"
            onClick={closeMenu}
          >
            <span>♧</span> Host a Bot
          </Link>

          <Link
            href="/deposit"
            onClick={closeMenu}
          >
            <span>＋</span> Make a Deposit
          </Link>

          <Link
            href="/support"
            onClick={closeMenu}
          >
            <span>♧</span> Support Centre
          </Link>

          <Link
            href="/referrals"
            onClick={closeMenu}
          >
            <span>◇</span> Refer & Earn
          </Link>

          <Link
            href="/#wallet"
            onClick={closeMenu}
          >
            <span>◈</span> Wallet
          </Link>

          <Link
            href="/#account"
            onClick={closeMenu}
          >
            <span>◎</span> My Account
          </Link>
        </nav>

        <div className="mobile-sidebar-account">
          <strong>ACCOUNT STATUS</strong>
          <span>● Account active</span>
          <small>{email}</small>
        </div>
      </aside>
    </>
  );
}
