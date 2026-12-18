import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";

import { createClient } from "@/lib/supabase/server";

import { TraditionalJournalWorkflow } from "@/components/journals/traditional-journal-workflow";
import { ContinueJournalEditor } from "@/components/journals/continue-journal-editor";
import { AiJournalReview } from "@/components/journals/ai-journal-review";
import { FinishAiJournalButton } from "@/components/journals/finish-ai-journal-button";
import { DeleteMediaFragmentButton } from "@/components/journals/delete-media-fragment-button";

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
  const { data: canUseAi, error: aiAccessError } =
    await supabase.rpc("can_use_ai");

  const aiEnabled = !aiAccessError && canUseAi === true;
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

  // Load all fragments, including logically deleted fragments.
  // Deleted fragments retain their historical sequence numbers.
  const { data: fragments, error: fragmentsError } =
    await supabase
      .from("journal_fragments")
      .select(
        "id, sequence_no, kind, original_text, media_path, media_mime_type, transcription, deleted_at, storage_deleted_at, storage_deletion_error"
      )
      .eq("journal_id", id)
      .eq("user_id", user.id)
      .order("sequence_no", { ascending: true });

  if (fragmentsError) {
    throw new Error("Unable to load journal fragments.");
  }

  const allFragments = fragments ?? [];

  // Calculate the next sequence number using all historical fragments.
  const nextSequenceNo =
    allFragments.reduce(
      (highest, fragment) =>
        Math.max(highest, fragment.sequence_no),
      0
    ) + 1;

  // Only active fragments are displayed or used as original content.
  const activeFragments = allFragments.filter(
    (fragment) => fragment.deleted_at === null
  );

  // Calculate the next visible fragment number.
  const nextDisplayNumber = activeFragments.length + 1;

  // Deleted media that still requires physical storage cleanup.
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

  // Load latest AI interaction when applicable.
  let latestAiInteraction: {
    id: string;
    decision: string;
    generated_content: string;
    final_accepted_content: string | null;
    invalidated_at: string | null;
    invalidation_reason: string | null;
  } | null = null;

  if (journal.mode === "ai_assisted") {
    const { data, error: aiError } = await supabase
      .from("ai_interactions")
      .select(
        "id, decision, generated_content, final_accepted_content, invalidated_at, invalidation_reason"
      )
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

    latestAiInteraction = data;
  }

  // Exclude logically deleted fragments from original content.
  const originalContent = activeFragments
    .map((fragment) => fragment.original_text?.trim())
    .filter(Boolean)
    .join("\n\n");

  const aiStarted = latestAiInteraction !== null;

  const aiInvalidated = Boolean(
    latestAiInteraction?.invalidated_at
  );

  // An invalidated decision remains in research history,
  // but cannot be used to complete the current journal.
  const aiDecisionRecorded =
    !aiInvalidated &&
    (
      latestAiInteraction?.decision === "accepted" ||
      latestAiInteraction?.decision === "edited_accepted" ||
      latestAiInteraction?.decision === "rejected"
    );

  // Reset the traditional workflow when a fragment is deleted.
  const deletionRevision = allFragments
    .filter((fragment) => fragment.deleted_at !== null)
    .map(
      (fragment) =>
        `${fragment.id}:${fragment.deleted_at}`
    )
    .join("|");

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

      {/* Original active fragments */}
      <section className="rounded-xl border p-6">
        <h2 className="mb-4 text-xl font-semibold">
          Your Original Fragments
        </h2>

        {!fragmentsWithMedia.length ? (
          <p className="text-muted-foreground">
            No fragments saved yet.
          </p>
        ) : (
          <div className="space-y-4">
              {fragmentsWithMedia.map((fragment) => (
              <div
                key={fragment.id}
                  className="space-y-3 rounded-lg border p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-muted-foreground">
                      Fragment {fragment.displayNumber}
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
                          className="max-h-[480px] w-full rounded-xl object-contain"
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
                          preload="metadata"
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

                  {/* Allow media deletion while the journal is a draft. */}
                  {journal.status === "draft" &&
                    (fragment.kind === "image" ||
                      fragment.kind === "audio") && (
                      <DeleteMediaFragmentButton
                        journalId={id}
                        fragmentId={fragment.id}
                        kind={fragment.kind}
                        sequenceNo={fragment.displayNumber}
                        showAiWarning={
                          journal.mode === "ai_assisted" && aiStarted
                        }
                      />
                    )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Retry incomplete storage deletion without displaying deleted media. */}
      {pendingStorageCleanup.length > 0 && (
        <section className="space-y-4 rounded-xl border border-amber-300 p-6 dark:border-amber-800">
          <h2 className="text-xl font-semibold">
            Pending Media Cleanup
          </h2>

          <p className="text-sm text-muted-foreground">
            The following media fragments have been removed
            from your journal, but their storage deletion
            has not yet been confirmed.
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

      {journal.status === "draft" ? (
        <div className="space-y-6">
          {/* Normal journal workflow */}
          {journal.mode === "traditional" && (
            <TraditionalJournalWorkflow
              key={`traditional-${id}-${deletionRevision}`}
              journalId={id}
              originalContent={originalContent}
              nextSequenceNo={nextSequenceNo}
              nextDisplayNumber={nextDisplayNumber}
              aiEnabled={aiEnabled}
            />
          )}

          {/* AI journal before generating a suggestion */}
          {journal.mode === "ai_assisted" && !aiStarted && (
            <>
              <ContinueJournalEditor
                journalId={id}
                mode="ai_assisted"
                nextSequenceNo={nextSequenceNo}
                nextDisplayNumber={nextDisplayNumber}
              />

              <AiJournalReview
                key={`ai-initial-${id}-${deletionRevision}`}
                journalId={id}
                originalContent={originalContent}
              />
            </>
          )}

          {/* AI suggestion invalidated by media deletion */}
          {journal.mode === "ai_assisted" &&
            aiInvalidated &&
            latestAiInteraction && (
              <AiJournalReview
                key={`ai-invalidated-${latestAiInteraction.id}-${latestAiInteraction.invalidated_at}-${deletionRevision}`}
                journalId={id}
                originalContent={originalContent}
                invalidatedInteractionId={
                  latestAiInteraction.id
                }
              />
            )}

          {/* Valid AI suggestion awaiting decision */}
          {journal.mode === "ai_assisted" &&
            aiStarted &&
            !aiInvalidated &&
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

          {/* Valid AI decision already recorded */}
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

              {aiEnabled &&
                latestAiInteraction?.decision === "rejected" && (
                  <AiJournalReview
                    key={`ai-rejected-${latestAiInteraction.id}`}
                    journalId={id}
                    originalContent={originalContent}
                    lastRejectedInteractionId={latestAiInteraction.id}
                  />
                )}

              <FinishAiJournalButton journalId={id} />
              </section>
            )}

          {/* Restore an existing valid pending AI suggestion */}
          {journal.mode === "ai_assisted" &&
            aiStarted &&
            !aiInvalidated &&
            !aiDecisionRecorded &&
            latestAiInteraction?.decision === "pending" && (
              <AiJournalReview
              key={`ai-pending-${latestAiInteraction.id}`}
                journalId={id}
                originalContent={originalContent}
                initialSuggestion={{
                  interactionId: latestAiInteraction.id,
                  assistance:
                    latestAiInteraction.generated_content,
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