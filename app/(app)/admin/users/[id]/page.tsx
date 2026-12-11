import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { requireAdmin } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";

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

type Journal = {
  id: string;
  title: string | null;
  mode: "traditional" | "ai_assisted";
  created_at: string;
  completed_at: string | null;
  final_content: string | null;
};

type Fragment = {
  id: string;
  journal_id: string;
  sequence_no: number;
  original_text: string;
};

type AiInteraction = {
  id: string;
  journal_id: string;
  suggestion_position: number | null;
  generated_content: string;
  edited_content: string | null;
  final_accepted_content: string | null;
  decision: string;
  regeneration_of: string | null;
  acceptance_value: number | null;
  levenshtein_distance: number | null;
  normalized_levenshtein_distance: number | null;
  ai_word_count: number | null;
  final_word_count: number | null;
  decision_time_ms: number | null;
  requested_at: string;
  decided_at: string | null;
};

function formatDate(value: string | null) {
  if (!value) return "Not available";

  return new Date(value).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatValue(value: number | null) {
  if (value === null) return "N/A";
  return Number(value).toFixed(7);
}

function formatDecision(decision: string) {
  switch (decision) {
    case "accepted":
      return "Accepted";
    case "edited_accepted":
      return "Edited & Accepted";
    case "rejected":
      return "Rejected";
    case "pending":
      return "Pending";
    default:
      return decision;
  }
}

export default async function AdminUserProfilePage({
  params,
}: Props) {
  await connection();
  await requireAdmin();

  const { id } = await params;
  const supabase = await createClient();

  // Load registered users
  const { data: usersData, error: usersError } =
    await supabase.rpc("admin_get_user_profiles");

  if (usersError) {
    throw new Error(
      `Unable to load users: ${usersError.message}`
    );
  }

  const users = (usersData ?? []) as AdminUser[];
  const selectedUser = users.find((user) => user.id === id);

  if (!selectedUser) {
    notFound();
  }

  // Load completed journals
  const { data: journalsData, error: journalsError } =
    await supabase
      .from("journal_entries")
      .select(
        "id, title, mode, created_at, completed_at, final_content"
      )
      .eq("user_id", id)
      .eq("status", "completed")
      .is("deleted_at", null)
      .order("completed_at", { ascending: false });

  if (journalsError) {
    throw new Error(
      `Unable to load journals: ${journalsError.message}`
    );
  }

  const journals = (journalsData ?? []) as Journal[];
  const journalIds = journals.map((journal) => journal.id);

  // Load original fragments and AI interactions
  let fragments: Fragment[] = [];
  let interactions: AiInteraction[] = [];

  if (journalIds.length > 0) {
    const [fragmentsResult, interactionsResult] =
      await Promise.all([
        supabase
          .from("journal_fragments")
          .select("id, journal_id, sequence_no, original_text")
          .eq("user_id", id)
          .in("journal_id", journalIds)
          .order("sequence_no", { ascending: true }),

        supabase
          .from("ai_interactions")
          .select(`
            id,
            journal_id,
            suggestion_position,
            generated_content,
            edited_content,
            final_accepted_content,
            decision,
            regeneration_of,
            acceptance_value,
            levenshtein_distance,
            normalized_levenshtein_distance,
            ai_word_count,
            final_word_count,
            decision_time_ms,
            requested_at,
            decided_at
          `)
          .eq("user_id", id)
          .in("journal_id", journalIds)
          .order("suggestion_position", { ascending: true }),
      ]);

    if (fragmentsResult.error) {
      throw new Error(
        `Unable to load fragments: ${fragmentsResult.error.message}`
      );
    }

    if (interactionsResult.error) {
      throw new Error(
        `Unable to load AI interactions: ${interactionsResult.error.message}`
      );
    }

    fragments = (fragmentsResult.data ?? []) as Fragment[];
    interactions =
      (interactionsResult.data ?? []) as AiInteraction[];
  }

  // Group fragments and interactions by journal
  const fragmentsByJournal = new Map<string, Fragment[]>();
  const interactionsByJournal = new Map<
    string,
    AiInteraction[]
  >();

  for (const fragment of fragments) {
    const existing =
      fragmentsByJournal.get(fragment.journal_id) ?? [];

    existing.push(fragment);
    fragmentsByJournal.set(fragment.journal_id, existing);
  }

  for (const interaction of interactions) {
    const existing =
      interactionsByJournal.get(interaction.journal_id) ?? [];

    existing.push(interaction);

    interactionsByJournal.set(
      interaction.journal_id,
      existing
    );
  }

  // Completed journal statistics
  const normalCount = journals.filter(
    (journal) => journal.mode === "traditional"
  ).length;

  const aiCount = journals.filter(
    (journal) => journal.mode === "ai_assisted"
  ).length;

  // AI statistics for completed journals
  const accepted = interactions.filter(
    (interaction) => interaction.decision === "accepted"
  ).length;

  const edited = interactions.filter(
    (interaction) =>
      interaction.decision === "edited_accepted"
  ).length;

  const rejected = interactions.filter(
    (interaction) => interaction.decision === "rejected"
  ).length;

  const regenerated = interactions.filter(
    (interaction) => interaction.regeneration_of !== null
  ).length;

  const statistics = [
    { label: "Completed Journals", value: journals.length },
    { label: "Normal Journals", value: normalCount },
    { label: "AI Journals", value: aiCount },
    { label: "Accepted", value: accepted },
    { label: "Edited & Accepted", value: edited },
    { label: "Rejected", value: rejected },
    { label: "Regenerations", value: regenerated },
  ];

  return (
    <main className="space-y-8">
      <Link
        href="/admin/users"
        className="inline-block text-sm font-semibold text-primary hover:underline"
      >
        ← Back to Users
      </Link>

      {/* User profile */}
      <header className="rounded-2xl border border-border bg-card p-6">
        <p className="text-sm font-semibold uppercase tracking-widest text-primary">
          User Profile
        </p>

        <h1 className="mt-3 font-serif text-4xl font-bold">
          {selectedUser.display_name || "Unnamed User"}
        </h1>

        <p className="mt-2 text-muted-foreground">
          {selectedUser.email}
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          <span className="rounded-full border px-4 py-2 text-sm capitalize">
            {selectedUser.role}
          </span>

          <span
            className={
              selectedUser.is_active
                ? "rounded-full bg-emerald-100 px-4 py-2 text-sm font-semibold text-emerald-800"
                : "rounded-full bg-red-100 px-4 py-2 text-sm font-semibold text-red-800"
            }
          >
            {selectedUser.is_active
              ? "Active"
              : "Inactive"}
          </span>
        </div>

        <p className="mt-4 text-sm text-muted-foreground">
          Registered: {formatDate(selectedUser.created_at)}
        </p>
      </header>

      {/* Research summary */}
      <section>
        <h2 className="mb-5 text-2xl font-semibold">
          Journal & AI Research Summary
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {statistics.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-border bg-card p-5"
            >
              <p className="text-sm text-muted-foreground">
                {stat.label}
              </p>

              <p className="mt-3 text-3xl font-bold">
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        <p className="mt-3 text-xs text-muted-foreground">
          AI statistics above include interactions associated
          with completed journals only.
        </p>
      </section>

      {/* Completed journal history */}
      <section className="space-y-5">
        <h2 className="text-2xl font-semibold">
          Completed Journal History
        </h2>

        {journals.length === 0 ? (
          <div className="rounded-2xl border bg-card p-6">
            <p className="text-muted-foreground">
              This user has no completed journals.
            </p>
          </div>
        ) : (
          journals.map((journal) => {
            const journalFragments =
              fragmentsByJournal.get(journal.id) ?? [];

            const journalInteractions =
              interactionsByJournal.get(journal.id) ?? [];

            return (
              <details
                key={journal.id}
                className="rounded-2xl border border-border bg-card"
              >
                <summary className="cursor-pointer p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-xl font-semibold">
                        {journal.title || "Untitled Journal"}
                      </h3>

                      <p className="mt-2 text-sm text-muted-foreground">
                        {journal.mode === "ai_assisted"
                          ? "AI-Assisted Journal"
                          : "Normal Journal"}
                      </p>
                    </div>

                    <span className="text-sm text-muted-foreground">
                      {formatDate(journal.completed_at)}
                    </span>
                  </div>
                </summary>

                <div className="space-y-8 border-t border-border p-6">
                  {/* Original fragments */}
                  <section>
                    <h4 className="mb-4 text-lg font-semibold">
                      Original Fragments
                    </h4>

                    {journalFragments.length === 0 ? (
                      <p className="text-muted-foreground">
                        No fragments found.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {journalFragments.map((fragment) => (
                          <div
                            key={fragment.id}
                            className="rounded-xl border p-4"
                          >
                            <p className="mb-2 text-sm font-semibold text-muted-foreground">
                              Fragment {fragment.sequence_no}
                            </p>

                            <p className="whitespace-pre-wrap leading-7">
                              {fragment.original_text}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Final journal */}
                  <section>
                    <h4 className="mb-4 text-lg font-semibold">
                      Final Journal
                    </h4>

                    <div className="whitespace-pre-wrap rounded-xl border p-5 leading-8">
                      {journal.final_content ||
                        "No final content available."}
                    </div>
                  </section>

                  {/* AI research history */}
                  {journal.mode === "ai_assisted" && (
                    <section>
                      <h4 className="mb-4 text-lg font-semibold">
                        AI Interaction History
                      </h4>

                      {journalInteractions.length === 0 ? (
                        <p className="text-muted-foreground">
                          No AI interactions found.
                        </p>
                      ) : (
                        <div className="space-y-5">
                          {journalInteractions.map(
                            (interaction, index) => (
                              <div
                                key={interaction.id}
                                className="space-y-4 rounded-xl border p-5"
                              >
                                <div className="flex flex-wrap justify-between gap-3">
                                  <h5 className="font-semibold">
                                    Suggestion{" "}
                                    {interaction.suggestion_position ??
                                      index + 1}
                                  </h5>

                                  <span className="rounded-full bg-muted px-3 py-1 text-sm font-semibold">
                                    {formatDecision(
                                      interaction.decision
                                    )}
                                  </span>
                                </div>

                                {interaction.regeneration_of && (
                                  <p className="text-sm text-amber-700">
                                    Regenerated from a previously
                                    rejected suggestion.
                                  </p>
                                )}

                                {/* AI generated text */}
                                <div>
                                  <p className="mb-2 text-sm font-semibold">
                                    Gemini Suggestion
                                  </p>

                                  <div className="whitespace-pre-wrap rounded-lg border p-4 leading-7">
                                    {interaction.generated_content}
                                  </div>
                                </div>

                                {/* User edited text */}
                                {interaction.edited_content && (
                                  <div>
                                    <p className="mb-2 text-sm font-semibold">
                                      User Edited Version
                                    </p>

                                    <div className="whitespace-pre-wrap rounded-lg border p-4 leading-7">
                                      {interaction.edited_content}
                                    </div>
                                  </div>
                                )}

                                {/* Research measurements */}
                                <div>
                                  <h6 className="mb-3 font-semibold">
                                    Research Measurements
                                  </h6>

                                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                    {[
                                      {
                                        label: "Acceptance Value",
                                        value: formatValue(
                                          interaction.acceptance_value
                                        ),
                                      },
                                      {
                                        label: "Levenshtein Distance",
                                        value:
                                          interaction.levenshtein_distance ??
                                          "N/A",
                                      },
                                      {
                                        label: "Normalized Distance",
                                        value: formatValue(
                                          interaction.normalized_levenshtein_distance
                                        ),
                                      },
                                      {
                                        label: "AI Word Count",
                                        value:
                                          interaction.ai_word_count ??
                                          "N/A",
                                      },
                                      {
                                        label: "Final Word Count",
                                        value:
                                          interaction.final_word_count ??
                                          "N/A",
                                      },
                                      {
                                        label: "Decision Time",
                                        value:
                                          interaction.decision_time_ms !==
                                            null
                                            ? `${(
                                              interaction.decision_time_ms /
                                              1000
                                            ).toFixed(2)} seconds`
                                            : "N/A",
                                      },
                                    ].map((measurement) => (
                                      <div
                                        key={measurement.label}
                                        className="rounded-lg bg-muted/40 p-3"
                                      >
                                        <p className="text-xs text-muted-foreground">
                                          {measurement.label}
                                        </p>

                                        <p className="mt-1 font-semibold">
                                          {measurement.value}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                </div>

                                <p className="text-xs text-muted-foreground">
                                  Requested:{" "}
                                  {formatDate(
                                    interaction.requested_at
                                  )}
                                  {" | "}
                                  Decided:{" "}
                                  {formatDate(
                                    interaction.decided_at
                                  )}
                                </p>
                              </div>
                            )
                          )}
                        </div>
                      )}
                    </section>
                  )}
                </div>
              </details>
            );
          })
        )}
      </section>
    </main>
  );
}