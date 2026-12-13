import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";

import { createClient } from "@/lib/supabase/server";

import { TraditionalJournalWorkflow } from "@/components/journals/traditional-journal-workflow";

import { ContinueJournalEditor } from "@/components/journals/continue-journal-editor";

import { AiJournalReview } from "@/components/journals/ai-journal-review";
import { FinishAiJournalButton } from "@/components/journals/finish-ai-journal-button";

export default async function EditJournalPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();

  const { id } = await params;

  const supabase = await createClient();

  // Check authentication
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Load the existing journal
  const { data: journal, error } = await supabase
    .from("journal_entries")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .single();

  if (error || !journal) {
    notFound();
  }

  // Load saved original fragments
  const { data: fragments, error: fragmentsError } =
    await supabase
      .from("journal_fragments")
      .select("id, sequence_no, original_text")
      .eq("journal_id", id)
      .eq("user_id", user.id)
      .order("sequence_no", { ascending: true });

  if (fragmentsError) {
    throw new Error("Unable to load journal fragments.");
  }

  // Load latest AI interaction when applicable
  let latestAiInteraction: {
    id: string;
    decision: string;
    generated_content: string;
    final_accepted_content: string | null;
  } | null = null;

  if (journal.mode === "ai_assisted") {
    const { data, error: aiError } = await supabase
      .from("ai_interactions")
      .select(
        "id, decision, generated_content, final_accepted_content"
      )
      .eq("journal_id", id)
      .eq("user_id", user.id)
      .order("suggestion_position", {
        ascending: false,
      })
      .limit(1)
      .maybeSingle();

    if (aiError) {
      throw new Error("Unable to load AI interaction.");
    }

    latestAiInteraction = data;
  }

  const originalContent = (fragments ?? [])
    .map((fragment) => fragment.original_text)
    .filter(Boolean)
    .join("\n\n");

  const aiStarted = latestAiInteraction !== null;

  const aiDecisionRecorded =
    latestAiInteraction?.decision === "accepted" ||
    latestAiInteraction?.decision === "edited_accepted" ||
    latestAiInteraction?.decision === "rejected";

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <div>
        <h1 className="text-3xl font-semibold">
          {journal.title || "Untitled Journal"}
        </h1>

        <p className="mt-2 text-sm text-muted-foreground">
          {journal.status === "completed"
            ? "Completed journal"
            : "Continue your journal"}
        </p>
      </div>

      {/* Original fragments */}
      <section className="rounded-xl border p-6">
        <h2 className="mb-4 text-xl font-semibold">
          Your Original Fragments
        </h2>

        {!fragments?.length ? (
          <p className="text-muted-foreground">
            No fragments saved yet.
          </p>
        ) : (
          <div className="space-y-4">
            {fragments.map((fragment) => (
              <div
                key={fragment.id}
                className="rounded-lg border p-4"
              >
                <p className="mb-2 text-sm font-medium text-muted-foreground">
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

      {journal.status === "draft" ? (
        <div className="space-y-6">
          {/* Normal journal workflow */}
          {journal.mode === "traditional" && (
            <TraditionalJournalWorkflow
              journalId={id}
              originalContent={originalContent}
              nextSequenceNo={
                Math.max(
                  0,
                  ...(fragments ?? []).map(
                    (fragment) => fragment.sequence_no
                  )
                ) + 1
              }
            />
          )}
          {/* AI journal before generating a suggestion */}
          {journal.mode === "ai_assisted" && !aiStarted && (
            <>
              <ContinueJournalEditor
                journalId={id}
                mode="ai_assisted"
              />

              <AiJournalReview
                journalId={id}
                originalContent={originalContent}
              />
            </>
          )}

          {/* AI suggestion awaiting decision */}
          {journal.mode === "ai_assisted" &&
            aiStarted &&
            !aiDecisionRecorded && (
              <section className="space-y-4 rounded-xl border p-6">
                <h2 className="text-xl font-semibold">
                  AI Suggestion Pending
                </h2>

                <p className="text-sm text-muted-foreground">
                  Your AI suggestion has been saved.
                  Your original fragments remain unchanged.
                </p>

                <div className="whitespace-pre-wrap rounded-xl border p-4 leading-7">
                  {latestAiInteraction?.generated_content}
                </div>

                <p className="text-sm text-muted-foreground">
                  The pending suggestion must be reviewed
                  before completing the journal.
                </p>
              </section>
            )} 

          {/* AI decision already recorded */}
          {journal.mode === "ai_assisted" &&
            aiDecisionRecorded && (
              <section className="space-y-5 rounded-xl border p-6">
                <h2 className="text-xl font-semibold">
                  Your Journal Is Ready
                </h2>

                <p className="text-sm text-muted-foreground">
                  Your AI decision has been saved.
                  You can now finish your journal.
                </p>

                <div className="rounded-xl border p-4">
                  <h3 className="mb-3 font-semibold">
                    Final Journal
                  </h3>

                  <p className="whitespace-pre-wrap leading-7">
                    {latestAiInteraction?.decision === "rejected"
                      ? originalContent
                      : latestAiInteraction?.final_accepted_content}
                  </p>
                </div>

                <FinishAiJournalButton journalId={id} />
              </section>
            )}

          {/* Restore an existing pending AI suggestion */}
          {journal.mode === "ai_assisted" &&
            aiStarted &&
            !aiDecisionRecorded &&
            latestAiInteraction?.decision === "pending" && (
              <AiJournalReview
                journalId={id}
                originalContent={originalContent}
                initialSuggestion={{
                  interactionId: latestAiInteraction.id,
                  assistance: latestAiInteraction.generated_content,
                  model: "saved",
                }}
              />
            )}
        </div>
      ) : (
        <section className="rounded-xl border p-6">
          <p className="text-muted-foreground">
              This journal has been completed.
            You cannot add more fragments.
          </p>
        </section>
      )}
    </main>
  );
}