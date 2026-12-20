
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  House,
  BookOpen,
  Settings,
  Users,
  ShieldCheck,
  Plus,
  LogOut
} from "lucide-react";

import { logout } from "@/app/auth/actions";
import { cn } from "@/lib/utils";

const participantNav = [
  {
    href: "/dashboard",
    label: "Overview",
    mobileLabel: "Home",
    icon: House,
  },
  {
    href: "/journals",
    label: "Journal history",
    mobileLabel: "Journals",
    icon: BookOpen,
  },
  {
    href: "/settings",
    label: "Settings",
    mobileLabel: "Settings",
    icon: Settings,
  },
] as const;

const adminNav = [
  {
    href: "/admin/users",
    label: "Users",
    mobileLabel: "Users",
    icon: Users,
  },
  {
    href: "/admin",
    label: "Admin",
    mobileLabel: "Admin",
    icon: ShieldCheck,
  },
] as const;

export function AppShell({
  children,
  isAdmin,
}: {
  children: React.ReactNode;
  isAdmin: boolean;
}) {
  const path = usePathname();

  const nav = isAdmin
    ? [...participantNav, ...adminNav]
    : [...participantNav];

  function isActiveLink(href: string) {
    if (href === "/admin") {
      return path === "/admin";
    }

    if (href === "/dashboard") {
      return path === "/dashboard";
    }

    return path === href || path.startsWith(`${href}/`);
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-border bg-card p-6 lg:flex">
        <Link
          href="/dashboard"
          className="font-serif text-2xl font-bold"
        >
          ReflectAI
        </Link>

        <p className="mt-1 text-sm text-muted-foreground">
          Your private reflection space
        </p>

        <nav
          aria-label="Main navigation"
          className="mt-10 space-y-1"
        >
          {nav.map(({ href, label }) => {
            const isActive = isActiveLink(href);

            return (
              <Link
                key={href}
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "block rounded-xl px-4 py-3 text-sm font-medium transition",
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "hover:bg-muted"
                )}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto space-y-3">
          <Link
            href="/journals/new"
            className="block rounded-full bg-primary px-4 py-3 text-center font-semibold text-primary-foreground"
          >
            New journal
          </Link>

          <form action={logout}>
            <button
              type="submit"
              className="w-full rounded-full border border-border px-4 py-3 text-sm font-semibold transition hover:bg-muted"
            >
              Log out
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile header
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/95 px-4 py-3 backdrop-blur lg:hidden">
        <Link
          href="/dashboard"
          className="font-serif text-xl font-bold"
        >
          ReflectAI
        </Link>

        <Link
          href="/journals/new"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          <Plus className="size-4" aria-hidden="true" />
          New entry
        </Link>
      </header> */}
      {/* Mobile header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-border bg-background/95 px-4 py-3 backdrop-blur lg:hidden">
        <Link
          href="/dashboard"
          className="font-serif text-xl font-bold"
        >
          ReflectAI
        </Link>

        <div className="flex items-center gap-2">
          <Link
            href="/journals/new"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="size-4" aria-hidden="true" />
            New entry
          </Link>

          <form action={logout}>
            <button
              type="submit"
              aria-label="Log out"
              title="Log out"
              className="flex size-11 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <LogOut className="size-5" aria-hidden="true" />
            </button>
          </form>
        </div>
      </header>

      {/* Main content */}
      <main className="pb-[calc(6rem+env(safe-area-inset-bottom))] lg:ml-64 lg:pb-24">
        <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-8 lg:px-10 lg:py-12">
          {children}
        </div>
      </main>

      {/* Mobile navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] lg:hidden"
      >
        <div
          className={cn(
            "mx-auto grid max-w-lg gap-1",
            isAdmin ? "grid-cols-5" : "grid-cols-3"
          )}
        >
          {nav.map(({ href, mobileLabel, icon: Icon }) => {
            const isActive = isActiveLink(href);

            return (
              <Link
                key={href}
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center text-xs font-medium transition-colors",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  isActive
                    ? "bg-primary font-semibold text-primary-foreground"
                    : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon
                  className="size-5 shrink-0"
                  strokeWidth={isActive ? 2.4 : 1.8}
                  aria-hidden="true"
                />

                <span>{mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
