import Link from "next/link";
import { Badge, Card } from "@/components/ui/stage2";
import type { JournalEntry } from "@/lib/fixtures/journals";
export function JournalCard({ entry }: { entry: JournalEntry }) {
  return (
    <Link
      href={`/journals/${entry.id}`}
      className="block rounded-2xl focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
    >
      <Card className="h-full transition hover:-translate-y-0.5 hover:shadow-md">
        <div className="flex items-center justify-between gap-3">
          <Badge tone={entry.mode === "ai" ? "gold" : "sage"}>
            {entry.mode === "ai" ? "AI-assisted" : "Normal journal"}
          </Badge>
          <time className="text-sm text-muted-foreground">
            {new Date(entry.date + "T12:00:00").toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
            })}
          </time>
        </div>
        <h2 className="mt-4 font-serif text-2xl font-semibold">{entry.title}</h2>
        <p className="mt-2 line-clamp-2 text-muted-foreground">{entry.excerpt}</p>
        <p className="mt-5 text-sm text-muted-foreground">
          {entry.minutes} min · {entry.words} words
        </p>
      </Card>
    </Link>
  );
}
