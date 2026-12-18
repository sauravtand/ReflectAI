"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { createClient } from "@/lib/supabase/client";

export type AdminUser = {
  id: string;
  email: string;
  display_name: string | null;
  role: string;
  is_active: boolean;
  created_at: string;
  journal_count: number;
  traditional_count: number;
  ai_assisted_count: number;
};

type Props = {
  users: AdminUser[];
  totalCount: number;
  page: number;
  pageSize: number;
  initialSearch: string;
  initialRole: string;
  initialStatus: string;
};

export function UsersTable({
  users,
  totalCount,
  page,
  pageSize,
  initialSearch,
  initialRole,
  initialStatus,
}: Props) {
  const [supabase] = useState(() => createClient());

  const [search, setSearch] = useState(initialSearch);
  const [role, setRole] = useState(initialRole);
  const [status, setStatus] = useState(initialStatus);

  const [currentPage, setCurrentPage] = useState(page);
  const [resultPage, setResultPage] = useState(page);
  const [tableUsers, setTableUsers] = useState(users);
  const [matchingCount, setMatchingCount] =
    useState(totalCount);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  const requestId = useRef(0);

  const lastSuccessfulQuery = useRef(
    JSON.stringify([
      initialSearch.trim(),
      initialRole,
      initialStatus,
      page,
      pageSize,
    ])
  );

  useEffect(() => {
    const query = search.trim();

    const queryKey = JSON.stringify([
      query,
      role,
      status,
      currentPage,
      pageSize,
    ]);

    const id = ++requestId.current;

    if (
      queryKey === lastSuccessfulQuery.current &&
      retry === 0
    ) {
      setIsLoading(false);
      setError("");
      return;
    }

    const controller = new AbortController();

    setIsLoading(true);
    setError("");

    const timer = window.setTimeout(async () => {
      try {
        const { data, error: fetchError } =
          await supabase
            .rpc("admin_get_users_paginated", {
              p_search: query,
              p_role: role,
              p_status: status,
              p_limit: pageSize,
              p_offset:
                (currentPage - 1) * pageSize,
            })
            .abortSignal(controller.signal);

        if (
          controller.signal.aborted ||
          id !== requestId.current
        ) {
          return;
        }

        if (
          fetchError ||
          !data ||
          !Array.isArray(data.users)
        ) {
          throw new Error(
            fetchError?.message ??
            "Invalid users response."
          );
        }

        const count = Number(data.total_count);

        if (
          !Number.isSafeInteger(count) ||
          count < 0
        ) {
          throw new Error("Invalid user count.");
        }

        const availablePages = Math.max(
          1,
          Math.ceil(count / pageSize)
        );

        if (currentPage > availablePages) {
          setCurrentPage(availablePages);
          return;
        }

        setTableUsers(data.users as AdminUser[]);
        setMatchingCount(count);
        setResultPage(currentPage);

        lastSuccessfulQuery.current = queryKey;
      } catch (err) {
        if (
          controller.signal.aborted ||
          id !== requestId.current
        ) {
          return;
        }

        console.error("Unable to load users:", err);

        setError(
          "Unable to update users. Please try again."
        );
      } finally {
        if (
          !controller.signal.aborted &&
          id === requestId.current
        ) {
          setIsLoading(false);
        }
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    search,
    role,
    status,
    currentPage,
    pageSize,
    supabase,
    retry,
  ]);

  function clearFilters() {
    setSearch("");
    setRole("all");
    setStatus("all");
    setCurrentPage(1);
  }

  const totalPages = Math.max(
    1,
    Math.ceil(matchingCount / pageSize)
  );

  const firstResult =
    tableUsers.length > 0
      ? (resultPage - 1) * pageSize + 1
      : 0;

  const lastResult =
    tableUsers.length > 0
      ? (resultPage - 1) * pageSize +
      tableUsers.length
      : 0;

  return (
    <div className="space-y-5">
      {/* Live filters */}
      <section className="rounded-xl border border-border bg-card p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="md:col-span-2">
            <label
              htmlFor="user-search"
              className="mb-2 block text-sm font-medium"
            >
              Search users
            </label>

            <input
              id="user-search"
              type="search"
              value={search}
              maxLength={200}
              onChange={(event) => {
                setSearch(event.target.value);
                setCurrentPage(1);
              }}
              placeholder="Name or email"
              className="w-full rounded-lg border border-input bg-background px-3 py-2.5"
            />
          </div>

          <div>
            <label
              htmlFor="user-role"
              className="mb-2 block text-sm font-medium"
            >
              Role
            </label>

            <select
              id="user-role"
              value={role}
              onChange={(event) => {
                setRole(event.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-lg border border-input bg-background px-3 py-2.5"
            >
              <option value="all">All roles</option>
              <option value="admin">Admin</option>
              <option value="participant">
                Participant
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="user-status"
              className="mb-2 block text-sm font-medium"
            >
              Status
            </label>

            <select
              id="user-status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-lg border border-input bg-background px-3 py-2.5"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">
                Inactive
              </option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={clearFilters}
          className="mt-4 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
        >
          Clear filters
        </button>
      </section>

      {/* Result count and loading status */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">
          User profiles
        </h2>

        <div
          aria-live="polite"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          {isLoading ? (
            <>
              <span
                aria-hidden="true"
                className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
              />
              Updating...
            </>
          ) : (
            `${matchingCount} matching users`
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-300 p-3 text-sm text-red-600 dark:text-red-400"
        >
          <p>{error} Showing previous results.</p>

          <button
            type="button"
            onClick={() => setRetry((value) => value + 1)}
            className="rounded-lg border border-current px-3 py-1.5 font-medium"
          >
            Retry
          </button>
        </div>
      )}

      {/* Only the table results update */}
      <section
        aria-busy={isLoading}
        className="overflow-hidden rounded-xl border border-border bg-card"
      >
        {tableUsers.length === 0 ? (
          <p className="p-6 text-muted-foreground">
            {isLoading
              ? "Loading users..."
              : error
                ? "No previous results available."
                : "No users match your filters."}
          </p>
        ) : (
            <div
              className={`overflow-x-auto transition-opacity ${isLoading ? "opacity-60" : "opacity-100"
                }`}
            >
            <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/50">
                <tr>
                    <th scope="col" className="px-4 py-3">
                      User
                    </th>

                    <th
                      scope="col"
                      className="px-4 py-3 text-center"
                    >
                      Journals written
                    </th>

                    <th
                      scope="col"
                      className="px-4 py-3 text-center"
                    >
                      Normal
                  </th>

                    <th
                      scope="col"
                      className="px-4 py-3 text-center"
                    >
                      AI-assisted
                  </th>

                    <th scope="col" className="px-4 py-3">
                    Role
                  </th>

                    <th scope="col" className="px-4 py-3">
                    Status
                  </th>

                    <th scope="col" className="px-4 py-3">
                    Registered
                  </th>
                </tr>
              </thead>

              <tbody>
                  {tableUsers.map((user) => (
                  <tr
                    key={user.id}
                      className="border-b border-border last:border-b-0 hover:bg-muted/30"
                  >
                      <td className="px-4 py-4">
                      <Link
                        href={`/admin/users/${user.id}`}
                        className="font-semibold text-primary hover:underline"
                      >
                          {user.display_name ||
                            "Unnamed user"}
                      </Link>

                        <p className="mt-1 break-all text-xs text-muted-foreground">
                          {user.email}
                        </p>
                    </td>

                      <td className="px-4 py-4 text-center font-semibold tabular-nums">
                        {user.journal_count}
                    </td>

                      <td className="px-4 py-4 text-center tabular-nums">
                        {user.traditional_count}
                      </td>

                      <td className="px-4 py-4 text-center tabular-nums">
                        {user.ai_assisted_count}
                      </td>

                      <td className="px-4 py-4 capitalize">
                      {user.role}
                    </td>

                      <td className="px-4 py-4">
                      <span
                        className={
                          user.is_active
                              ? "font-medium text-emerald-700 dark:text-emerald-400"
                              : "font-medium text-red-700 dark:text-red-400"
                        }
                      >
                        {user.is_active
                          ? "Active"
                          : "Inactive"}
                      </span>
                    </td>

                      <td className="whitespace-nowrap px-4 py-4 text-muted-foreground">
                      {new Date(
                        user.created_at
                        ).toLocaleDateString("en-GB", {
                          timeZone: "UTC",
                        })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="text-xs text-muted-foreground">
        Journal counts include completed,
        non-deleted journals only.
      </p>

      {/* Pagination without navigation */}
      <nav
        aria-label="User pagination"
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <p className="text-sm text-muted-foreground">
          Showing {firstResult}–{lastResult} of{" "}
          {matchingCount} users
        </p>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={
              isLoading || resultPage <= 1 || !!error
            }
            onClick={() =>
              setCurrentPage(resultPage - 1)
            }
            className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
          >
            Previous
          </button>

          <span className="text-sm tabular-nums">
            Page {resultPage} of {totalPages}
          </span>

          <button
            type="button"
            disabled={
              isLoading ||
              resultPage >= totalPages ||
              !!error
            }
            onClick={() =>
              setCurrentPage(resultPage + 1)
            }
            className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </nav>
    </div>
  );
}