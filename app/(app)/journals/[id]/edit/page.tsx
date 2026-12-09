import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { ContinueJournalEditor } from "@/components/journals/continue-journal-editor";
import { AiJournalReview } from "@/components/journals/ai-journal-review";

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

  // Load saved fragments
  const { data: fragments, error: fragmentsError } =
    await supabase
      .from("journal_fragments")
      .select("sequence_no, original_text")
      .eq("journal_id", id)
      .eq("user_id", user.id)
      .order("sequence_no", { ascending: true });

  if (fragmentsError) {
    throw new Error("Unable to load journal fragments.");
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <div>
        <h1 className="text-3xl font-semibold">
          {journal.title || "Untitled Journal"}
        </h1>

        <p className="mt-2 text-sm text-muted-foreground">
          Continue writing your journal
        </p>
      </div>

      <section className="rounded-xl border p-6">
        <h2 className="mb-4 text-xl font-semibold">
          Your Saved Fragments
        </h2>

        {!fragments?.length ? (
          <p className="text-muted-foreground">
            No fragments saved yet.
          </p>
        ) : (
          <div className="space-y-4">
            {fragments.map((fragment) => (
              <div
                key={fragment.sequence_no}
                className="rounded-lg border p-4"
              >
                <p className="mb-2 text-sm font-medium text-muted-foreground">
                  Fragment {fragment.sequence_no}
                </p>

                <p className="whitespace-pre-wrap">
                  {fragment.original_text}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Allow writing only while journal is a draft */}
      {journal.status === "draft" ? (
        <div className="space-y-6">
          <ContinueJournalEditor
            journalId={id}
            mode={journal.mode as "traditional" | "ai_assisted"}
          />

          {journal.mode === "ai_assisted" && (
            <AiJournalReview
              journalId={id}
              originalContent={(fragments ?? [])
                .map((fragment) => fragment.original_text)
                .filter(Boolean)
                .join("\n\n")}
            />
          )}
        </div>
      ) : (
        <section className="rounded-xl border p-6">
          <p className="text-muted-foreground">
            This journal has been finished.
            You cannot add more fragments.
          </p>
        </section>
      )}
    </main>
  );
}