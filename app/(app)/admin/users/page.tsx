import { Suspense } from "react";
import { connection } from "next/server";

import { requireAdmin } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import {
  UsersTable,
  type AdminUser,
} from "@/components/admin/users-table";

type SearchParams = {
  search?: string;
  role?: string;
  status?: string;
  page?: string;
};

const PAGE_SIZE = 25;

async function AdminUsersContent({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await connection();
  await requireAdmin();

  const params = await searchParams;

  const search =
    typeof params.search === "string"
      ? params.search.trim().slice(0, 200)
      : "";

  const role =
    params.role === "admin" ||
      params.role === "participant"
      ? params.role
      : "all";

  const status =
    params.status === "active" ||
      params.status === "inactive"
      ? params.status
      : "all";

  const requestedPage = Number(params.page ?? "1");

  const page =
    Number.isSafeInteger(requestedPage) &&
      requestedPage >= 1 &&
      requestedPage <= 1000000
      ? requestedPage
      : 1;

  const supabase = await createClient();

  const { data, error } = await supabase.rpc(
    "admin_get_users_paginated",
    {
      p_search: search,
      p_role: role,
      p_status: status,
      p_limit: PAGE_SIZE,
      p_offset: (page - 1) * PAGE_SIZE,
    }
  );

  if (error || !data || !Array.isArray(data.users)) {
    console.error(
      "Unable to load registered users:",
      error?.message ?? "Invalid response"
    );

    throw new Error("Unable to load registered users.");
  }

  const users = data.users as AdminUser[];
  const totalCount = Number(data.total_count);

  return (
    <main className="space-y-6">
      <header>
        <p className="text-sm font-semibold uppercase tracking-widest text-primary">
          Administration
        </p>

        <h1 className="mt-2 font-serif text-4xl font-bold">
          Registered Users
        </h1>

        <p className="mt-3 text-muted-foreground">
          View registered users, journal counts,
          and individual research history.
        </p>
      </header>

      <UsersTable
        users={users}
        totalCount={totalCount}
        page={page}
        pageSize={PAGE_SIZE}
        initialSearch={search}
        initialRole={role}
        initialStatus={status}
      />
    </main>
  );
}

export default function AdminUsersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          className="animate-pulse rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground"
        >
          Loading registered users...
        </div>
      }
    >
      <AdminUsersContent searchParams={searchParams} />
    </Suspense>
  );
}
