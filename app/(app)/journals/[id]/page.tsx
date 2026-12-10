import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { Badge, Card, PageHeader } from "@/components/ui/stage2";

export default async function Page({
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

  // Load the journal belonging to the logged-in user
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

  // Retrieve all original fragments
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

  const isAiAssisted = journal.mode === "ai_assisted";

  return (
    <>
      <PageHeader
        eyebrow="Journal entry"
        title={journal.title ?? "Untitled Journal"}
        description={new Date(
          journal.created_at
        ).toLocaleDateString("en-GB", {
          dateStyle: "long",
        })}
      />

      <Card className="mx-auto max-w-3xl">
        {/* Journal information */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Badge tone={isAiAssisted ? "gold" : "sage"}>
            {isAiAssisted
              ? "AI-assisted journal"
              : "Normal journal"}
          </Badge>

          <span className="text-sm text-muted-foreground">
            {new Date(
              journal.created_at
            ).toLocaleString("en-GB")}
          </span>
        </div>

        <p className="mt-3 text-sm text-muted-foreground">
          Status:{" "}
          <span className="font-semibold capitalize">
            {journal.status}
          </span>
        </p>

        {/* Original fragments */}
        <section className="mt-8">
          <h2 className="mb-4 text-xl font-semibold">
            Your Original Fragments
          </h2>

          {!fragments || fragments.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No original fragments found.
            </p>
          ) : (
            <div className="space-y-4">
              {fragments.map((fragment) => (
                <div
                  key={fragment.id}
                  className="rounded-xl border border-border p-4"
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

        {/* Final journal */}
        <section className="mt-10">
          <h2 className="mb-4 text-xl font-semibold">
            {isAiAssisted
              ? "Final AI-Assisted Journal"
              : "Your Complete Journal"}
          </h2>

          <div className="whitespace-pre-wrap rounded-xl border border-border p-5 leading-8">
            {journal.final_content ||
              "This journal has not been completed yet."}
          </div>
        </section>

        {/* Completion information */}
        {journal.completed_at && (
          <p className="mt-6 text-sm text-muted-foreground">
            Completed on{" "}
            {new Date(
              journal.completed_at
            ).toLocaleString("en-GB", {
              dateStyle: "long",
              timeStyle: "short",
            })}
          </p>
        )}
      </Card>
    </>
  );
}