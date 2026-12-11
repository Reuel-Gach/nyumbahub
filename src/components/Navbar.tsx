"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  SignInButton,
  SignedIn,
  SignedOut,
  UserButton,
  useAuth,
} from "@clerk/nextjs";
import NotificationBell from "./NotificationBell";
import { checkIsPlatformAdmin } from "@/lib/actions/admin";

export default function Navbar() {
  const pathname = usePathname();
  const { isSignedIn } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!isSignedIn) {
      setIsAdmin(false);
      return;
    }

    let cancelled = false;
    checkIsPlatformAdmin()
      .then((res) => {
        if (!cancelled) setIsAdmin(res);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isSignedIn]);

  const isExploreActive =
    pathname === "/" || pathname.startsWith("/properties");
  const isAdminActive = pathname.startsWith("/admin");
  const isDashboardActive =
    !isAdminActive &&
    (pathname.startsWith("/dashboard") ||
      pathname.startsWith("/mgmt") ||
      pathname.startsWith("/tenant"));

  return (
    <nav className="bg-white/95 backdrop-blur-md border-b border-slate-200 sticky top-0 z-50 print:hidden">
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2">
        {/* Brand */}
        <Link
          href="/"
          className="text-lg sm:text-xl font-extrabold text-blue-600 tracking-tight shrink-0"
        >
          Nyumba<span className="text-slate-900">Hub</span>
        </Link>

        {/* Direct Single-Row Navigation + Admin + Notifications + Account */}
        <div className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/"
            className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
              isExploreActive
                ? "bg-blue-50 text-blue-700"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            Explore
          </Link>

          <SignedIn>
            <Link
              href="/dashboard"
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                isDashboardActive
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              Dashboard
            </Link>

            {isAdmin && (
              <Link
                href="/admin"
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                  isAdminActive
                    ? "bg-indigo-600 text-white shadow-2xs"
                    : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                }`}
              >
                Admin
              </Link>
            )}

            <NotificationBell />

            <div className="pl-0.5 flex items-center">
              <UserButton afterSignOutUrl="/" />
            </div>
          </SignedIn>

          <SignedOut>
            <SignInButton mode="modal">
              <button
                type="button"
                className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 rounded-lg font-bold transition-colors text-xs sm:text-sm shadow-2xs"
              >
                Sign In
              </button>
            </SignInButton>
          </SignedOut>
        </div>
      </div>
    </nav>
  );
}