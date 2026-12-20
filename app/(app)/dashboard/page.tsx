import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import {
  Badge,
  Card,
  PageHeader,
  PrimaryLink,
} from "@/components/ui/stage2";

type Journal = {
  id: string;
  title: string | null;
  mode: "traditional" | "ai_assisted";
  status: "draft" | "completed" | "deleted";
  created_at: string;
  completed_at: string | null;
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <DashboardContent />
    </Suspense>
  );
}

function DashboardLoading() {
  return (
    <main className="space-y-5 sm:space-y-8" aria-busy="true" aria-label="Loading dashboard">
      <div className="space-y-3">
        <div className="h-4 w-40 animate-pulse rounded bg-muted" />
        <div className="h-9 w-64 max-w-full animate-pulse rounded bg-muted" />
      </div>
      <div className="hidden h-40 animate-pulse rounded-xl bg-muted sm:block" />
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-2 sm:gap-4 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="h-12 animate-pulse rounded-xl bg-muted sm:h-24" />
        ))}
      </div>
      <p className="sr-only">Loading dashboard...</p>
    </main>
  );
}

async function DashboardContent() {
  await connection();

  const supabase = await createClient();

  // Authenticate user
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  // Load user profile
  const { data: profile, error: profileError } =
    await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .single();

  if (profileError) {
    throw new Error("Unable to load your profile.");
  }

  // Load actual journal records
  const { data, error: journalsError } = await supabase
    .from("journal_entries")
    .select(
      "id, title, mode, status, created_at, completed_at"
    )
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .neq("status", "deleted")
    .order("created_at", { ascending: false });

  if (journalsError) {
    throw new Error("Unable to load your journals.");
  }

  const journals = (data ?? []) as Journal[];

  // Calculate real statistics
  const totalJournals = journals.length;

  const completedJournals = journals.filter(
    (journal) => journal.status === "completed"
  );

  const draftJournals = journals.filter(
    (journal) => journal.status === "draft"
  );

  const normalJournals = journals.filter(
    (journal) => journal.mode === "traditional"
  ).length;

  const aiJournals = journals.filter(
    (journal) => journal.mode === "ai_assisted"
  ).length;

  // Show the latest completed journals
  const recentCompleted = [...completedJournals]
    .sort(
      (a, b) =>
        new Date(
          b.completed_at ?? b.created_at
        ).getTime() -
        new Date(
          a.completed_at ?? a.created_at
        ).getTime()
    )
    .slice(0, 3);

  const firstName =
    profile?.display_name?.trim().split(/\s+/)[0] ||
    "there";

  const today = new Date().toLocaleDateString(
    "en-GB",
    {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Europe/Copenhagen",
    }
  );

  const todayKey = new Date().toLocaleDateString(
    "en-CA",
    {
      timeZone: "Europe/Copenhagen",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }
  );

  const completedToday = completedJournals.some(
    (journal) =>
      journal.completed_at &&
      new Date(
        journal.completed_at
      ).toLocaleDateString("en-CA", {
        timeZone: "Europe/Copenhagen",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }) === todayKey
  );

  const statistics = [
    {
      label: "Total Journals",
      value: totalJournals,
    },
    {
      label: "Completed",
      value: completedJournals.length,
    },
    {
      label: "Drafts",
      value: draftJournals.length,
    },
    {
      label: "Normal Journals",
      value: normalJournals,
    },
    {
      label: "AI-Assisted",
      value: aiJournals,
    },
  ];

  return (
    <main className="space-y-5 sm:space-y-8">
      {/* Welcome */}
      <PageHeader
        eyebrow={today}
        title={`Welcome back, ${firstName}!`}
        description="Take a moment to reflect, continue writing, or revisit your recent journals."
        action={
          <PrimaryLink href="/journals/new">
            New Journal
          </PrimaryLink>
        }
      />

      {/* Today's journal */}
      <div className="hidden sm:block"><Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Badge
              tone={
                completedToday ? "sage" : "gold"
              }
            >
              {completedToday
                ? "Reflection completed"
                : "Today's reflection"}
            </Badge>

            <h2 className="mt-4 font-serif text-2xl font-semibold">
              {completedToday
                ? "You've completed a journal today!"
                : "Make time for your reflection"}
            </h2>

            <p className="mt-2 text-muted-foreground">
              {completedToday
                ? "Your writing has been saved. You can revisit it anytime."
                : "Capture your thoughts, experiences, and moments from today."}
            </p>
          </div>

          <Link
            href={
              completedToday
                ? "/journals"
                : "/journals/new"
            }
            className="rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground"
          >
            {completedToday
              ? "View Journals"
              : "Start Writing"}
          </Link>
        </div>
      </Card></div>

      {/* Journal statistics */}
      <section>
        <h2 className="mb-3 font-serif text-lg font-semibold sm:mb-5 sm:text-2xl">
          Your Journaling Progress
        </h2>

        {/* Compact mobile statistics */}
        <div className="rounded-xl border border-border bg-card p-3 sm:hidden">
          <div className="grid grid-cols-3 divide-x divide-border text-center">
            {statistics.slice(0, 3).map((stat, index) => (
              <div key={stat.label} className="px-1 py-1">
                <p className="text-xl font-bold tabular-nums">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {index === 0 ? "Total" : stat.label}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
            <span>
              Normal: <strong className="text-foreground">{normalJournals}</strong>
            </span>
            <span>
              AI-assisted: <strong className="text-foreground">{aiJournals}</strong>
            </span>
          </div>
        </div>

        {/* Existing desktop statistics */}
        <div className="hidden gap-4 sm:grid sm:grid-cols-2 lg:grid-cols-5">
          {statistics.map((stat) => (
            <Card key={stat.label}>
              <p className="text-sm text-muted-foreground">
                {stat.label}
              </p>

              <p className="mt-3 text-3xl font-bold">
                {stat.value}
              </p>
            </Card>
          ))}
        </div>
      </section>

{/* Continue writing */}
      <section>
        <div className="mb-3 flex items-center justify-between sm:mb-5">
          <h2 className="font-serif text-lg font-semibold sm:text-2xl">
            Continue Writing
          </h2>

          <Link
            href="/journals"
            className="text-sm font-semibold text-primary hover:underline"
          >
            View all
          </Link>
        </div>

        {draftJournals.length === 0 ? (
          <Card>
            <p className="text-muted-foreground">
              No unfinished journals.
            </p>

            <Link
              href="/journals/new"
              className="mt-4 inline-block font-semibold text-primary hover:underline"
            >
              Start a new journal →
            </Link>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {draftJournals.slice(0, 4).map((journal) => (
              <Card key={journal.id}>
                <Badge
                  tone={
                    journal.mode === "ai_assisted"
                      ? "gold"
                      : "sage"
                  }
                >
                  {journal.mode === "ai_assisted"
                    ? "AI-assisted"
                    : "Normal"}
                </Badge>

                <h3 className="mt-4 text-lg font-semibold">
                  {journal.title || "Untitled Journal"}
                </h3>

                <p className="mt-2 text-sm text-muted-foreground">
                  Started {formatDate(journal.created_at)}
                </p>

                <Link
                  href={`/journals/${journal.id}/edit`}
                  className="mt-5 inline-block rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground"
                >
                  Continue Writing
                </Link>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Recent completed journals */}
      <section>
        <div className="mb-3 flex items-center justify-between sm:mb-5">
          <h2 className="font-serif text-lg font-semibold sm:text-2xl">
            Recent Journals
          </h2>

          <Link
            href="/journals"
            className="text-sm font-semibold text-primary hover:underline"
          >
            View all
          </Link>
        </div>

        {recentCompleted.length === 0 ? (
          <Card>
            <p className="text-muted-foreground">
              Your completed journals will appear here.
            </p>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {recentCompleted.map((journal) => (
              <Card key={journal.id}>
                <Badge
                  tone={
                    journal.mode === "ai_assisted"
                      ? "gold"
                      : "sage"
                  }
                >
                  {journal.mode === "ai_assisted"
                    ? "AI-assisted"
                    : "Normal"}
                </Badge>

                <h3 className="mt-4 text-lg font-semibold">
                  {journal.title || "Untitled Journal"}
                </h3>

                <p className="mt-2 text-sm text-muted-foreground">
                  Completed{" "}
                  {formatDate(
                    journal.completed_at ??
                    journal.created_at
                  )}
                </p>

                <Link
                  href={`/journals/${journal.id}`}
                  className="mt-5 inline-block font-semibold text-primary hover:underline"
                >
                  View Journal →
                </Link>
              </Card>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}