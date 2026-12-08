export const instant = false;

import { notFound } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { Badge, Card, PageHeader } from "@/components/ui/stage2";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const supabase = await createClient();

  const { data: journal, error } = await supabase
    .from("journal_entries")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .single();

  if (error || !journal) {
    notFound();
  }

  return (
    <>
      <PageHeader
        eyebrow="Journal entry"
        title={journal.title ?? "Untitled Journal"}
        description={new Date(journal.created_at).toLocaleDateString(
          "en-GB",
          {
            dateStyle: "long",
          },
        )}
      />

      <Card className="mx-auto max-w-3xl">
        <div className="flex justify-between">
          <Badge tone={journal.mode === "ai_assisted" ? "gold" : "sage"}>
            {journal.mode === "ai_assisted"
              ? "AI-assisted journal"
              : "Normal journal"}
          </Badge>

          <span className="text-sm text-muted-foreground">
            {new Date(journal.created_at).toLocaleString("en-GB")}
          </span>
        </div>

        <article className="journal-prose mt-8 space-y-5">
          <section>
            <h2 className="mb-3 text-xl font-semibold">
              Written by You
            </h2>

            <div className="whitespace-pre-wrap rounded-xl border border-border p-4 leading-7">
              {journal.final_content}
            </div>
          </section>
        </article>
      </Card>
    </>
  );
}