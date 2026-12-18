import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { Badge, Card, PageHeader } from "@/components/ui/stage2";
import { DeleteMediaFragmentButton } from "@/components/journals/delete-media-fragment-button";

async function JournalContent({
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

  // Retrieve all fragments, including deletion status.
  const { data: fragments, error: fragmentsError } =
    await supabase
      .from("journal_fragments")
      .select(
        "id, sequence_no, kind, original_text, media_path, media_mime_type, transcription, deleted_at, storage_deleted_at"
      )
      .eq("journal_id", id)
      .eq("user_id", user.id)
      .order("sequence_no", { ascending: true });

  if (fragmentsError) {
    throw new Error("Unable to load journal fragments.");
  }

  const allFragments = fragments ?? [];

  // Display only active fragments.
  const activeFragments = allFragments.filter(
    (fragment) => fragment.deleted_at === null
  );

  // Identify deleted media requiring storage cleanup.
  const pendingStorageCleanup = allFragments.filter(
    (fragment) =>
      fragment.deleted_at !== null &&
      fragment.storage_deleted_at === null &&
      (fragment.kind === "image" ||
        fragment.kind === "audio")
  );

  // Generate temporary signed URLs for active private media only.
  const fragmentsWithMedia = await Promise.all(
    activeFragments.map(async (fragment, index) => {
      let signedUrl: string | null = null;

      if (
        (fragment.kind === "image" ||
          fragment.kind === "audio") &&
        fragment.media_path
      ) {
        const expectedPrefix = `${user.id}/${id}/`;

        if (fragment.media_path.startsWith(expectedPrefix)) {
          const { data, error: mediaError } =
            await supabase.storage
              .from("journal-media")
              .createSignedUrl(fragment.media_path, 3600);

          if (mediaError) {
            console.error(
              "Unable to load journal media:",
              fragment.id,
              mediaError.message
            );
          } else {
            signedUrl = data?.signedUrl ?? null;
          }
        }
      }

      return {
        ...fragment,
        signedUrl,
        displayNumber: index + 1,
      };
    })
  );

  const isAiAssisted = journal.mode === "ai_assisted";

  // Check whether the latest AI suggestion is invalidated.
  let aiInvalidated = false;

  if (isAiAssisted && journal.status === "draft") {
    const { data: latestAiInteraction, error: aiError } =
      await supabase
        .from("ai_interactions")
        .select("id, invalidated_at")
        .eq("journal_id", id)
        .eq("user_id", user.id)
        .order("suggestion_position", {
          ascending: false,
          nullsFirst: false,
        })
        .order("requested_at", {
          ascending: false,
        })
        .order("id", {
          ascending: false,
        })
        .limit(1)
        .maybeSingle();

    if (aiError) {
      throw new Error("Unable to load AI interaction.");
    }

    aiInvalidated = Boolean(
      latestAiInteraction?.invalidated_at
    );
  }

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

        {/* Final journal */}
        <section className="mt-6 border-t border-border pt-6">
          <h2 className="mb-4 text-xl font-semibold">
            {isAiAssisted
              ? "Your journal"
              : "Your journal"}
          </h2>

          {aiInvalidated ? (
            <div
              role="status"
              className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
            >
              <h3 className="font-semibold">
                AI Suggestion Needs Regeneration
              </h3>

              <p className="text-sm leading-6">
                A media fragment was removed from your
                journal. Continue editing your journal
                to generate a new AI suggestion using
                your remaining fragments.
              </p>
            </div>
          ) : (
            <div className="whitespace-pre-wrap wrap-break-word leading-8">
              {journal.final_content ||
                (journal.status === "completed"
                  ? "No final written text. Your saved moments are available below."
                  : "This journal has not been completed yet.")}
            </div>
          )}
        </section>

        {/* Original active fragments */}
        <details className="mt-6 rounded-xl border border-border p-4">
          <summary className="cursor-pointer font-semibold">
            Saved moments ({fragmentsWithMedia.length})
          </summary>
          <div className="mt-4">

            {!fragmentsWithMedia.length ? (
              <p className="text-sm text-muted-foreground">
                No original fragments found.
              </p>
            ) : (
              <div className="space-y-4">
                {fragmentsWithMedia.map((fragment) => (
                  <div
                    key={fragment.id}
                    className="space-y-3 border-b border-border pb-4 last:border-b-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-muted-foreground">
                        Moment {fragment.displayNumber}
                      </p>

                      <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">
                        {fragment.kind === "image"
                          ? "Image"
                          : fragment.kind === "audio"
                            ? "Audio"
                            : "Text"}
                      </span>
                    </div>

                    {/* Text fragment */}
                    {fragment.kind === "text" && (
                      <p className="whitespace-pre-wrap leading-7">
                        {fragment.original_text}
                      </p>
                    )}

                    {/* Image fragment */}
                    {fragment.kind === "image" && (
                      <>
                        {fragment.signedUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={fragment.signedUrl}
                            alt={`Journal image fragment ${fragment.displayNumber}`}
                            className="max-h-64 w-auto max-w-full rounded-lg object-contain"
                            loading="lazy"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <p className="text-sm text-muted-foreground">
                            Unable to load this image.
                          </p>
                        )}
                      </>
                    )}

                    {/* Audio fragment */}
                    {fragment.kind === "audio" && (
                      <>
                        {fragment.signedUrl ? (
                          <audio
                            controls
                            preload="none"
                            src={fragment.signedUrl}
                            className="w-full"
                          >
                            Your browser does not support audio playback.
                          </audio>
                        ) : (
                          <p className="text-sm text-muted-foreground">
                            Unable to load this audio recording.
                          </p>
                        )}

                        {fragment.transcription && (
                          <div className="rounded-lg bg-muted p-4">
                            <h3 className="mb-2 text-sm font-semibold">
                              Transcription
                            </h3>

                            <p className="whitespace-pre-wrap text-sm leading-7">
                              {fragment.transcription}
                            </p>
                          </div>
                        )}
                      </>
                    )}

                    {/* Existing text associated with media */}
                    {fragment.kind !== "text" &&
                      fragment.original_text && (
                      <p className="whitespace-pre-wrap leading-7">
                        {fragment.original_text}
                      </p>
                      )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </details>

        {/* Retry incomplete storage deletion */}
        {pendingStorageCleanup.length > 0 && (
          <section className="mt-8 space-y-4 rounded-xl border border-amber-300 p-5 dark:border-amber-800">
            <h2 className="text-xl font-semibold">
              Pending Media Cleanup
            </h2>

            <p className="text-sm text-muted-foreground">
              The following media fragments have been
              removed from your journal, but their storage
              deletion has not yet been confirmed.
            </p>

            {pendingStorageCleanup.map((fragment) => (
              <div
                key={`cleanup-${fragment.id}`}
                className="space-y-3 rounded-lg border p-4"
              >
                <p className="text-sm font-medium">
                  {fragment.kind === "image"
                    ? "Deleted image"
                    : "Deleted audio recording"}
                </p>

                <DeleteMediaFragmentButton
                  journalId={id}
                  fragmentId={fragment.id}
                  kind={
                    fragment.kind === "image"
                      ? "image"
                      : "audio"
                  }
                  sequenceNo={fragment.sequence_no}
                  cleanupOnly
                />
              </div>
            ))}
          </section>
        )}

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

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          className="animate-pulse rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground"
        >
          Loading journal...
        </div>
      }
    >
      <JournalContent params={params} />
    </Suspense>
  );
}
