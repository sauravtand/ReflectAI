import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";

import {
  PageHeader,
  Card,
  Badge,
} from "@/components/ui/stage2";

import { createClient } from "@/lib/supabase/server";

async function JournalsContent() {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <Card>
        <p>Please log in to view your journals.</p>
      </Card>
    );
  }

  const { data: journals, error } = await supabase
    .from("journal_entries")
    .select(
      "id,title,mode,status,final_content,created_at,completed_at",
    )
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) {
    return (
      <Card>
        <p className="text-red-700">
          Unable to load your journals.
        </p>
      </Card>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Journal history"
        title="Your journals"
        description="Continue your drafts or revisit completed journals."
      />

      <div className="mb-6 flex justify-end">
        <Link
          href="/journals/new"
          className="rounded-full bg-primary px-5 py-3 font-semibold text-primary-foreground"
        >
          + New Journal
        </Link>
      </div>

      <div className="grid gap-4">
        {journals?.map((journal) => {
          const isDraft = journal.status === "draft";

          return (
            <Card key={journal.id}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  <Badge
                    tone={
                      journal.mode === "ai_assisted"
                        ? "gold"
                        : "sage"
                    }
                  >
                    {journal.mode === "ai_assisted"
                      ? "AI-assisted"
                      : "Normal journal"}
                  </Badge>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${isDraft
                      ? "bg-amber-100 text-amber-900"
                      : "bg-emerald-100 text-emerald-900"
                      }`}
                  >
                    {isDraft ? "Draft" : "Completed"}
                  </span>
                </div>

                <time className="text-sm text-muted-foreground">
                  {new Date(journal.created_at).toLocaleDateString(
                    "en-GB",
                    {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    },
                  )}
                </time>
              </div>

              <h2 className="mt-4 font-serif text-2xl font-semibold">
                {journal.title || "Untitled Journal"}
              </h2>

              <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-muted-foreground">
                {journal.final_content}
              </p>

              <div className="mt-5 flex flex-wrap gap-3 border-t border-border pt-4">
                {isDraft ? (
                  <Link
                    href={`/journals/${journal.id}/edit`}
                    className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground"
                  >
                    Continue Writing
                  </Link>
                ) : (
                  <Link
                    href={`/journals/${journal.id}`}
                    className="rounded-full border border-border px-5 py-2 text-sm font-semibold hover:bg-muted"
                  >
                    View Journal
                  </Link>
                )}
              </div>
            </Card>
          );
        })}

        {(!journals || journals.length === 0) && (
          <Card>
            <div className="py-8 text-center">
              <h2 className="font-serif text-2xl font-semibold">
                No journals yet
              </h2>

              <p className="mt-3 text-muted-foreground">
                Start writing your first journal.
              </p>

              <Link
                href="/journals/new"
                className="mt-5 inline-block rounded-full bg-primary px-5 py-3 font-semibold text-primary-foreground"
              >
                Create Journal
              </Link>
            </div>
          </Card>
        )}
      </div>
    </>
  );
}

export default function JournalsPage() {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          className="animate-pulse rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground"
        >
          Loading journals...
        </div>
      }
    >
      <JournalsContent  />
    </Suspense>
  );
}
