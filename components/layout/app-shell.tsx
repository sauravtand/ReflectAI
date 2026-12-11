"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { logout } from "@/app/auth/actions";
import { cn } from "@/lib/utils";

const participantNav = [
  ["/dashboard", "Overview"],
  ["/journals", "Journal history"],
  // ["/research", "Research"],
  ["/settings", "Settings"],
] as const;

const adminNav = [
  ["/admin", "Admin"],
  ["/admin/users", "Users"],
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
          {nav.map(([href, label]) => {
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

      {/* Mobile header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/95 px-4 py-3 backdrop-blur lg:hidden">
        <Link
          href="/dashboard"
          className="font-serif text-xl font-bold"
        >
          ReflectAI
        </Link>

        <Link
          href="/journals/new"
          className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          New entry
        </Link>
      </header>

      {/* Main content */}
      <main className="pb-24 lg:ml-64">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
          {children}
        </div>
      </main>

      {/* Mobile navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card p-2 lg:hidden"
      >
        <div className="flex gap-1 overflow-x-auto">
          {nav.map(([href, label]) => {
            const isActive = isActiveLink(href);

            return (
              <Link
                key={href}
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "min-w-0 flex-1 whitespace-nowrap rounded-lg px-2 py-3 text-center text-xs",
                  isActive
                    ? "bg-primary/10 font-semibold text-primary"
                    : "text-muted-foreground"
                )}
              >
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}