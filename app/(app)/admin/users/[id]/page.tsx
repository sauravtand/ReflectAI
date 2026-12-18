import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { requireAdmin } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";

import {
  UserJournalsTable,
  type AdminJournal,
  type JournalSummary,
} from "@/components/admin/user-journals-table";

type Props = {
  params: Promise<{ id: string }>;
};

type AdminUser = {
  id: string;
  email: string;
  display_name: string | null;
  role: string;
  is_active: boolean;
  created_at: string;
};

const PAGE_SIZE = 25;

function UserProfileLoading() {
  return (
    <main
      className="space-y-6"
      aria-busy="true"
      aria-label="Loading user journals"
    >
      <div className="h-5 w-28 animate-pulse rounded bg-muted" />

      <div className="space-y-3 rounded-xl border border-border bg-card p-5">
        <div className="h-8 w-48 animate-pulse rounded bg-muted" />
        <div className="h-4 w-56 max-w-full animate-pulse rounded bg-muted" />
        <div className="h-3 w-36 animate-pulse rounded bg-muted" />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <div
            key={index}
            className="space-y-3 rounded-xl border border-border bg-card p-4"
          >
            <div className="h-3 w-20 animate-pulse rounded bg-muted" />
            <div className="h-7 w-12 animate-pulse rounded bg-muted" />
          </div>
        ))}
      </div>

      <div className="space-y-4 rounded-xl border border-border bg-card p-5">
        <div className="h-6 w-40 animate-pulse rounded bg-muted" />

        {Array.from({ length: 5 }, (_, index) => (
          <div
            key={index}
            className="h-12 animate-pulse rounded-lg bg-muted"
          />
        ))}
      </div>

      <p className="sr-only">Loading user journals...</p>
    </main>
  );
}

export default function AdminUserProfilePage({
  params,
}: Props) {
  return (
    <Suspense fallback={<UserProfileLoading />}>
      <AdminUserProfileContent params={params} />
    </Suspense>
  );
}

async function AdminUserProfileContent({
  params,
}: Props) {
  await connection();
  await requireAdmin();

  const { id } = await params;
  const supabase = await createClient();

  const { data, error } = await supabase.rpc(
    "admin_get_user_journals_paginated",
    {
      p_user_id: id,
      p_search: "",
      p_mode: "all",
      p_status: "all",
      p_decision: "all",
      p_date_from: null,
      p_date_to: null,
      p_limit: PAGE_SIZE,
      p_offset: 0,
    }
  );

  if (error?.code === "P0002") {
    notFound();
  }

  if (
    error ||
    !data ||
    !data.profile ||
    !data.summary ||
    !Array.isArray(data.journals)
  ) {
    console.error("Unable to load user journals:", error);
    throw new Error("Unable to load user journals.");
  }

  const user = data.profile as AdminUser;
  const summary = data.summary as JournalSummary;
  const journals = data.journals as AdminJournal[];
  const totalCount = Number(data.total_count);

  if (
    !Number.isSafeInteger(totalCount) ||
    totalCount < 0
  ) {
    throw new Error("Invalid journal count.");
  }

  const statistics = [
    {
      label: "Total journals",
      value: summary.total_count,
    },
    {
      label: "Completed",
      value: summary.completed_count,
    },
    {
      label: "Drafts",
      value: summary.draft_count,
    },
    {
      label: "Normal",
      value: summary.traditional_count,
    },
    {
      label: "AI-assisted",
      value: summary.ai_assisted_count,
    },
  ];

  return (
    <main className="space-y-6">
      <Link
        href="/admin/users"
        className="inline-block text-sm font-medium text-primary hover:underline"
      >
        ← Back to Users
      </Link>

      {/* Compact user profile */}
      <header className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl font-bold">
              {user.display_name || "Unnamed user"}
            </h1>

            <p className="mt-1 break-all text-sm text-muted-foreground">
              {user.email}
            </p>

            <p className="mt-2 text-xs text-muted-foreground">
              Registered:{" "}
              {new Date(
                user.created_at
              ).toLocaleDateString("en-GB", {
                timeZone: "UTC",
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-border px-3 py-1 text-xs font-medium capitalize">
              {user.role}
            </span>

            <span
              className={
                user.is_active
                  ? "rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  : "rounded-full bg-red-100 px-3 py-1 text-xs font-medium text-red-800 dark:bg-red-950 dark:text-red-300"
              }
            >
              {user.is_active ? "Active" : "Inactive"}
            </span>
          </div>
        </div>
      </header>

      {/* Compact journal statistics */}
      <section className="space-y-2">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {statistics.map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-border bg-card p-4"
            >
              <p className="text-xs font-medium text-muted-foreground">
                {stat.label}
              </p>

              <p className="mt-2 text-2xl font-semibold tabular-nums">
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        <p className="text-xs text-muted-foreground">
          Normal and AI-assisted counts include completed
          journals only. Deleted journals are excluded.
        </p>
      </section>

      {/* Live journal research table */}
      <UserJournalsTable
        key={user.id}
        userId={user.id}
        journals={journals}
        totalCount={totalCount}
        pageSize={PAGE_SIZE}
      />
    </main>
  );
}