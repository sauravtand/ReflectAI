export const instant = false;
import { connection } from "next/server";

import Link from "next/link";

import { PageHeader, Card, Badge } from "@/components/ui/stage2";
import { createClient } from "@/lib/supabase/server";

export default async function JournalsPage() {
  await connection();
  const supabase = await createClient();

  const { data: journals } = await supabase
    .from("journal_entries")
    .select("id,title,mode,final_content,created_at")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  <pre>
    {JSON.stringify(journals, null, 2)}
  </pre>


  return (
    <>
      <PageHeader
        eyebrow="Journal history"
        title="Your journals"
        description="View your previous journal entries."
      />

      <div className="grid gap-4">
        {journals?.map((journal) => (
          <Link key={journal.id} href={`/journals/${journal.id}`}>
            <Card className="transition hover:shadow-md">
              <div className="flex items-center justify-between">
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

                <span className="text-sm text-muted-foreground">
                  {new Date(
                    journal.created_at,
                  ).toLocaleDateString("en-GB")}
                </span>
              </div>

              <h2 className="mt-4 font-serif text-2xl font-semibold">
                {journal.title || "Untitled Journal"}
              </h2>

              <p className="mt-2 line-clamp-3 text-muted-foreground">
                {journal.final_content}
              </p>
            </Card>
          </Link>
        ))}

        {(!journals || journals.length === 0) && (
          <Card>
            <p className="text-muted-foreground">
              No journals found.
            </p>
          </Card>
        )}
      </div>
    </>
  );
}