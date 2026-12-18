"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { createClient } from "@/lib/supabase/client";

export type AdminJournal = {
  id: string;
  title: string | null;
  mode: "traditional" | "ai_assisted";
  status: "draft" | "completed";
  study_day: number | null;
  created_at: string;
  completed_at: string | null;
  latest_decision: string | null;
  acceptance_value: number | null;
  edit_value: number | null;
  reject_rate: number | null;
  reject_count: number | null;
  suggestion_count: number;
  decided_count: number;
  regeneration_count: number;
  invalidated_count: number;
};

export type JournalSummary = {
  total_count: number;
  completed_count: number;
  draft_count: number;
  traditional_count: number;
  ai_assisted_count: number;
};

type Props = {
  userId: string;
  journals: AdminJournal[];
  totalCount: number;
  pageSize: number;
};

const EMPTY_FILTERS = {
  search: "",
  mode: "all",
  status: "all",
  decision: "all",
  dateFrom: "",
  dateTo: "",
};

const inputClass =
  "w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm";

function formatPercentage(value: number | null) {
  if (value === null || !Number.isFinite(Number(value))) {
    return "N/A";
  }

  return `${Number((Number(value) * 100).toFixed(2))}%`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-GB", {
    timeZone: "UTC",
  });
}

function formatDecision(value: string | null) {
  switch (value) {
    case "accepted":
      return "Accepted";
    case "edited_accepted":
      return "Edited & accepted";
    case "rejected":
      return "Rejected";
    case "pending":
      return "Pending";
    case "not_generated":
      return "Not generated";
    case "invalidated":
      return "Invalidated";
    default:
      return "N/A";
  }
}

function decisionClass(value: string | null) {
  switch (value) {
    case "accepted":
    case "edited_accepted":
      return "text-emerald-700 dark:text-emerald-400";
    case "rejected":
      return "text-red-700 dark:text-red-400";
    case "pending":
    case "invalidated":
      return "text-amber-700 dark:text-amber-400";
    default:
      return "text-muted-foreground";
  }
}

export function UserJournalsTable({
  userId,
  journals,
  totalCount,
  pageSize,
}: Props) {
  const [supabase] = useState(() => createClient());

  const [filters, setFilters] = useState({
    ...EMPTY_FILTERS,
  });

  const [currentPage, setCurrentPage] = useState(1);
  const [resultPage, setResultPage] = useState(1);
  const [tableJournals, setTableJournals] =
    useState(journals);

  const [matchingCount, setMatchingCount] =
    useState(totalCount);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  const requestId = useRef(0);

  const lastSuccessfulQuery = useRef(
    JSON.stringify([
      userId,
      EMPTY_FILTERS,
      1,
      pageSize,
      0,
    ])
  );

  const invalidDateRange = Boolean(
    filters.dateFrom &&
    filters.dateTo &&
    filters.dateFrom > filters.dateTo
  );

  useEffect(() => {
    const id = ++requestId.current;

    if (invalidDateRange) {
      return;
    }

    const normalizedFilters = {
      ...filters,
      search: filters.search.trim(),
    };

    const queryKey = JSON.stringify([
      userId,
      normalizedFilters,
      currentPage,
      pageSize,
      retry,
    ]);

    if (queryKey === lastSuccessfulQuery.current) {
      return;
    }

    const controller = new AbortController();

    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setError("");

      try {
        const { data, error: fetchError } =
          await supabase
            .rpc("admin_get_user_journals_paginated", {
              p_user_id: userId,
              p_search: normalizedFilters.search,
              p_mode: normalizedFilters.mode,
              p_status: normalizedFilters.status,
              p_decision: normalizedFilters.decision,
              p_date_from:
                normalizedFilters.dateFrom || null,
              p_date_to:
                normalizedFilters.dateTo || null,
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
          !Array.isArray(data.journals)
        ) {
          throw new Error(
            fetchError?.message ??
            "Invalid journal response."
          );
        }

        const count = Number(data.total_count);

        if (
          !Number.isSafeInteger(count) ||
          count < 0
        ) {
          throw new Error("Invalid journal count.");
        }

        const availablePages = Math.max(
          1,
          Math.ceil(count / pageSize)
        );

        if (currentPage > availablePages) {
          setCurrentPage(availablePages);
          return;
        }

        setTableJournals(
          data.journals as AdminJournal[]
        );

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

        console.error("Unable to load journals:", err);

        setError(
          "Unable to update journals. Please try again."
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
    userId,
    filters,
    currentPage,
    pageSize,
    supabase,
    retry,
    invalidDateRange,
  ]);
  function updateFilter(
    key: keyof typeof EMPTY_FILTERS,
    value: string
  ) {
    setIsLoading(false);
    setError("");

    setFilters((previous) => ({
      ...previous,
      [key]: value,
    }));

    setCurrentPage(1);
  }

  function clearFilters() {
    setIsLoading(false);
    setError("");
    setFilters({ ...EMPTY_FILTERS });
    setCurrentPage(1);
  }

  const totalPages = Math.max(
    1,
    Math.ceil(matchingCount / pageSize)
  );

  const firstResult =
    tableJournals.length > 0
      ? (resultPage - 1) * pageSize + 1
      : 0;

  const lastResult =
    tableJournals.length > 0
      ? (resultPage - 1) * pageSize +
      tableJournals.length
      : 0;

  return (
    <section className="space-y-5">
      <h2 className="text-xl font-semibold">
        Journal Research
      </h2>

      {/* Live filters */}
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div>
            <label
              htmlFor="journal-search"
              className="mb-2 block text-sm font-medium"
            >
              Search journals
            </label>

            <input
              id="journal-search"
              type="search"
              value={filters.search}
              maxLength={200}
              placeholder="Journal name"
              onChange={(event) =>
                updateFilter(
                  "search",
                  event.target.value
                )
              }
              className={inputClass}
            />
          </div>

          <div>
            <label
              htmlFor="journal-mode"
              className="mb-2 block text-sm font-medium"
            >
              Journal type
            </label>

            <select
              id="journal-mode"
              value={filters.mode}
              onChange={(event) =>
                updateFilter(
                  "mode",
                  event.target.value
                )
              }
              className={inputClass}
            >
              <option value="all">All types</option>
              <option value="traditional">
                Normal
              </option>
              <option value="ai_assisted">
                AI-assisted
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="journal-status"
              className="mb-2 block text-sm font-medium"
            >
              Status
            </label>

            <select
              id="journal-status"
              value={filters.status}
              onChange={(event) =>
                updateFilter(
                  "status",
                  event.target.value
                )
              }
              className={inputClass}
            >
              <option value="all">All statuses</option>
              <option value="completed">
                Completed
              </option>
              <option value="draft">Draft</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="journal-decision"
              className="mb-2 block text-sm font-medium"
            >
              AI decision
            </label>

            <select
              id="journal-decision"
              value={filters.decision}
              onChange={(event) =>
                updateFilter(
                  "decision",
                  event.target.value
                )
              }
              className={inputClass}
            >
              <option value="all">All decisions</option>
              <option value="accepted">
                Accepted
              </option>
              <option value="edited_accepted">
                Edited & accepted
              </option>
              <option value="rejected">
                Rejected
              </option>
              <option value="pending">
                Pending
              </option>
              <option value="not_generated">
                Not generated
              </option>
              <option value="invalidated">
                Invalidated
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="journal-date-from"
              className="mb-2 block text-sm font-medium"
            >
              Created from (UTC)
            </label>

            <input
              id="journal-date-from"
              type="date"
              value={filters.dateFrom}
              onChange={(event) =>
                updateFilter(
                  "dateFrom",
                  event.target.value
                )
              }
              className={inputClass}
            />
          </div>

          <div>
            <label
              htmlFor="journal-date-to"
              className="mb-2 block text-sm font-medium"
            >
              Created to (UTC)
            </label>

            <input
              id="journal-date-to"
              type="date"
              value={filters.dateTo}
              onChange={(event) =>
                updateFilter(
                  "dateTo",
                  event.target.value
                )
              }
              className={inputClass}
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted"
            >
              Clear filters
            </button>
          </div>
        </div>

        {invalidDateRange && (
          <p
            role="alert"
            className="mt-3 text-sm text-red-600 dark:text-red-400"
          >
            The start date cannot be after the end date.
            Showing previous results.
          </p>
        )}
      </div>

      {/* Loading and result count */}
      <div
        aria-live="polite"
        className="flex items-center justify-between gap-3"
      >
        <p className="text-sm text-muted-foreground">
          {matchingCount} matching journals
        </p>

        {isLoading && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span
              aria-hidden="true"
              className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
            />
            Updating...
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-300 p-3 text-sm text-red-600 dark:text-red-400"
        >
          <p>{error} Showing previous results.</p>

          <button
            type="button"
            onClick={() =>
              setRetry((previous) => previous + 1)
            }
            className="rounded-lg border border-current px-3 py-1.5 font-medium"
          >
            Retry
          </button>
        </div>
      )}

      {/* Journal table */}
      <div
        aria-busy={isLoading}
        className="overflow-hidden rounded-xl border border-border bg-card"
      >
        {tableJournals.length === 0 ? (
          <p className="p-6 text-muted-foreground">
            {isLoading
              ? "Loading journals..."
              : error || invalidDateRange
                ? "No previous results available."
                : "No journals match your filters."}
          </p>
        ) : (
          <div
            className={`overflow-x-auto transition-opacity ${isLoading ? "opacity-60" : "opacity-100"
              }`}
          >
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/50">
                <tr>
                  {[
                    "Journal name",
                    "Type",
                    "Status",
                    "AI decision",
                    "Accept rate",
                    "Edit rate",
                    "Reject rate",
                    "Reject count",
                    "Created",
                  ].map((heading, index) => (
                    <th
                      key={heading}
                      scope="col"
                      className={`whitespace-nowrap px-4 py-3 ${index >= 4 && index <= 7
                        ? "text-center"
                        : ""
                        }`}
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {tableJournals.map((journal) => (
                  <tr
                    key={journal.id}
                    className="border-b border-border last:border-b-0 hover:bg-muted/30"
                  >
                    <td className="min-w-45 px-4 py-4">
                      <Link
                        href={`/admin/users/${userId}/journals/${journal.id}`}
                        className="font-semibold text-primary hover:underline"
                      >
                        {journal.title?.trim() ||
                          "Untitled Journal"}
                      </Link>

                      {journal.study_day !== null && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Study day {journal.study_day}
                        </p>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-4">
                      {journal.mode === "ai_assisted"
                        ? "AI-assisted"
                        : "Normal"}
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={
                          journal.status === "completed"
                            ? "font-medium text-emerald-700 dark:text-emerald-400"
                            : "text-muted-foreground"
                        }
                      >
                        {journal.status === "completed"
                          ? "Completed"
                          : "Draft"}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-4 py-4">
                      <span
                        className={decisionClass(
                          journal.latest_decision
                        )}
                      >
                        {formatDecision(
                          journal.latest_decision
                        )}
                      </span>
                    </td>

                    <td className="px-4 py-4 text-center tabular-nums">
                      {formatPercentage(
                        journal.acceptance_value
                      )}
                    </td>

                    <td className="px-4 py-4 text-center tabular-nums">
                      {formatPercentage(
                        journal.edit_value
                      )}
                    </td>

                    <td className="px-4 py-4 text-center tabular-nums">
                      {formatPercentage(
                        journal.reject_rate
                      )}
                    </td>

                    <td className="px-4 py-4 text-center tabular-nums">
                      {journal.reject_count ?? "N/A"}
                    </td>

                    <td className="whitespace-nowrap px-4 py-4 text-muted-foreground">
                      {formatDate(journal.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Research metric definitions */}
      <details className="rounded-lg border border-border p-3 text-sm text-muted-foreground">
        <summary className="cursor-pointer font-medium">
          How research metrics are calculated
        </summary>

        <div className="mt-3 space-y-2 text-xs leading-relaxed">
          <p>
            <strong>Accept rate:</strong> The recorded
            acceptance value of the latest valid,
            decided AI suggestion, expressed as a
            percentage. This measures textual
            acceptance, not participant satisfaction.
          </p>

          <p>
            <strong>Edit rate:</strong> The normalized
            word-level Levenshtein distance between
            the latest accepted AI suggestion and
            the participant&apos;s final accepted
            version.
          </p>

          <p>
            <strong>Reject rate:</strong> The number
            of valid rejected suggestions divided by
            all valid decided suggestions, multiplied
            by 100.
          </p>

          <p>
            <strong>Reject count:</strong> The number
            of valid rejected suggestions for the
            journal.
          </p>

          <p>
            Invalidated suggestions are excluded
            from these measurements but retained in
            journal history. Acceptance and edit
            values are unavailable when the latest
            suggestion is pending or invalidated.
            Edit rate is also unavailable for a
            rejected final suggestion.
          </p>

          <p>
            Normal journals have no AI measurements
            and display N/A. Deleted journals are
            excluded. Percentages are rounded to
            two decimal places for display.
          </p>
        </div>
      </details>

      {/* Pagination */}
      <nav
        aria-label="Journal pagination"
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <p className="text-sm text-muted-foreground">
          Showing {firstResult}–{lastResult} of{" "}
          {matchingCount} journals
        </p>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={
              isLoading ||
              resultPage <= 1 ||
              !!error ||
              invalidDateRange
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
              !!error ||
              invalidDateRange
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
    </section>
  );
}