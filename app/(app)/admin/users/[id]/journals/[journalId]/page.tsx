import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { requireAdmin } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";

type Props = {
  params: Promise<{
    id: string;
    journalId: string;
  }>;
};

type Fragment = {
  id: string;
  sequence_no: number;
  kind: string;
  original_text: string | null;
  media_path: string | null;
  media_mime_type: string | null;
  transcription: string | null;
  ai_original_transcription: string | null;
  ai_image_description: string | null;
  ai_media_processed_at: string | null;
  ai_media_model: string | null;
  captured_at: string;
  created_at: string;
  deleted_at: string | null;
  storage_deleted_at: string | null;
  storage_deletion_error: string | null;
};

type AiInteraction = {
  id: string;
  suggestion_position: number | null;
  regeneration_of: string | null;
  decision: string;
  user_original_content: string | null;
  generated_content: string;
  edited_content: string | null;
  final_accepted_content: string | null;
  acceptance_value: number | null;
  levenshtein_distance: number | null;
  normalized_levenshtein_distance: number | null;
  ai_word_count: number | null;
  final_word_count: number | null;
  decision_time_ms: number | null;
  model_provider: string | null;
  model_name: string | null;
  prompt_version_id: string;
  requested_at: string;
  responded_at: string | null;
  decided_at: string | null;
  invalidated_at: string | null;
  invalidation_reason: string | null;
  input_snapshot: unknown;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const BATCH_SIZE = 100;
const SIGNED_URL_EXPIRY = 3600;

function formatDate(value: string | null) {
  if (!value) return "N/A";

  return new Date(value).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });
}

function formatPercentage(value: number | null) {
  if (
    value === null ||
    !Number.isFinite(Number(value))
  ) {
    return "N/A";
  }

  return `${Number((Number(value) * 100).toFixed(2))}%`;
}

function formatDecision(value: string) {
  switch (value) {
    case "accepted":
      return "Accepted";
    case "edited_accepted":
      return "Edited & accepted";
    case "rejected":
      return "Rejected";
    case "pending":
      return "Pending";
    default:
      return value;
  }
}

function formatKind(value: string) {
  switch (value) {
    case "text":
      return "Written moment";
    case "image":
      return "Image";
    case "audio":
      return "Audio recording";
    default:
      return value;
  }
}

function Measurement({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <p className="text-xs text-muted-foreground">
        {label}
      </p>

      <p className="mt-1 wrap-break-word font-semibold tabular-nums">
        {value}
      </p>
    </div>
  );
}

function ContentBlock({
  title,
  content,
  sameAs,
}: {
  title: string;
  content: string | null;
  sameAs?: string;
}) {
  return (
    <div className="space-y-2">
      <h4 className="text-sm font-semibold">
        {title}
      </h4>

      <div className="whitespace-pre-wrap wrap-break-word rounded-lg border border-border bg-background p-4 text-sm leading-7">
        {sameAs
          ? `Same as ${sameAs}.`
          : content?.trim()
            ? content
            : "No written content available."}
      </div>
    </div>
  );
}

async function AdminJournalDetailContent({
  params,
}: Props) {
  await connection();
  await requireAdmin();

  const { id: userId, journalId } = await params;

  if (
    !UUID_PATTERN.test(userId) ||
    !UUID_PATTERN.test(journalId)
  ) {
    notFound();
  }

  const supabase = await createClient();

  // Load only the selected journal and its owner.
  const [journalResult, profileResult] =
    await Promise.all([
      supabase
        .from("journal_entries")
        .select(`
          id,
          user_id,
          title,
          mode,
          status,
          study_day,
          final_content,
          created_at,
          updated_at,
          completed_at
        `)
        .eq("id", journalId)
        .eq("user_id", userId)
        .is("deleted_at", null)
        .in("status", ["draft", "completed"])
        .maybeSingle(),

      supabase
        .from("profiles")
        .select("id, display_name")
        .eq("id", userId)
        .maybeSingle(),
    ]);

  if (journalResult.error || profileResult.error) {
    console.error(
      "Unable to load journal details:",
      journalResult.error,
      profileResult.error
    );

    throw new Error("Unable to load journal details.");
  }

  if (!journalResult.data || !profileResult.data) {
    notFound();
  }

  const journal = journalResult.data;
  const profile = profileResult.data;

  const isAiJournal = journal.mode === "ai_assisted";

  // Fetch complete fragment history in batches.
  // Deleted fragments are intentionally included.
  async function loadFragments(): Promise<Fragment[]> {
    const fragments: Fragment[] = [];

    for (let offset = 0; ; offset += BATCH_SIZE) {
      const { data, error } = await supabase
        .from("journal_fragments")
        .select(`
          id,
          sequence_no,
          kind,
          original_text,
          media_path,
          media_mime_type,
          transcription,
          ai_original_transcription,
          ai_image_description,
          ai_media_processed_at,
          ai_media_model,
          captured_at,
          created_at,
          deleted_at,
          storage_deleted_at,
          storage_deletion_error
        `)
        .eq("journal_id", journalId)
        .eq("user_id", userId)
        .order("sequence_no", { ascending: true })
        .order("id", { ascending: true })
        .range(offset, offset + BATCH_SIZE - 1);

      if (error) {
        console.error(
          "Unable to load journal fragments:",
          error
        );

        throw new Error(
          "Unable to load journal fragments."
        );
      }

      const batch = (data ?? []) as Fragment[];

      fragments.push(...batch);

      if (batch.length < BATCH_SIZE) break;
    }

    return fragments;
  }

  // Fetch all AI suggestions, including invalidated ones.
  async function loadInteractions(): Promise<
    AiInteraction[]
  > {
    const interactions: AiInteraction[] = [];

    for (let offset = 0; ; offset += BATCH_SIZE) {
      const { data, error } = await supabase
        .from("ai_interactions")
        .select(`
          id,
          suggestion_position,
          regeneration_of,
          decision,
          user_original_content,
          generated_content,
          edited_content,
          final_accepted_content,
          acceptance_value,
          levenshtein_distance,
          normalized_levenshtein_distance,
          ai_word_count,
          final_word_count,
          decision_time_ms,
          model_provider,
          model_name,
          prompt_version_id,
          requested_at,
          responded_at,
          decided_at,
          invalidated_at,
          invalidation_reason,
          input_snapshot
        `)
        .eq("journal_id", journalId)
        .eq("user_id", userId)
        .order("suggestion_position", {
          ascending: false,
          nullsFirst: false,
        })
        .order("requested_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + BATCH_SIZE - 1);

      if (error) {
        console.error(
          "Unable to load AI history:",
          error
        );

        throw new Error("Unable to load AI history.");
      }

      const batch = (data ?? []) as AiInteraction[];

      interactions.push(...batch);

      if (batch.length < BATCH_SIZE) break;
    }

    return interactions;
  }

  const [fragments, interactions] = await Promise.all([
    loadFragments(),
    loadInteractions(),
  ]);

  const activeFragments = fragments.filter(
    (fragment) => fragment.deleted_at === null
  );

  const deletedFragments = fragments.filter(
    (fragment) => fragment.deleted_at !== null
  );

  // Only sign active media belonging to this user
  // and this journal.
  const mediaPaths = [
    ...new Set(
      activeFragments
        .filter(
          (fragment) =>
            fragment.kind === "image" ||
            fragment.kind === "audio"
        )
        .map((fragment) => fragment.media_path)
        .filter(
          (path): path is string =>
            typeof path === "string" &&
            path.startsWith(
              `${userId}/${journalId}/`
            ) &&
            !path.includes("..") &&
            !path.includes("\\")
        )
    ),
  ];

  const signedUrls = new Map<string, string>();

  // Sign media in batches instead of one request per file.
  for (
    let offset = 0;
    offset < mediaPaths.length;
    offset += BATCH_SIZE
  ) {
    const paths = mediaPaths.slice(
      offset,
      offset + BATCH_SIZE
    );

    const { data, error } = await supabase.storage
      .from("journal-media")
      .createSignedUrls(paths, SIGNED_URL_EXPIRY);

    if (error) {
      console.error(
        "Unable to sign journal media:",
        error
      );

      continue;
    }

    for (const item of data ?? []) {
      if (
        item.path &&
        item.signedUrl &&
        !item.error
      ) {
        signedUrls.set(item.path, item.signedUrl);
      }
    }
  }

  // Match the metric definitions used by the journal table.
  const latestInteraction = interactions[0] ?? null;

  const validInteractions = interactions.filter(
    (interaction) =>
      interaction.invalidated_at === null
  );

  const decidedInteractions = validInteractions.filter(
    (interaction) =>
      [
        "accepted",
        "edited_accepted",
        "rejected",
      ].includes(interaction.decision)
  );

  const rejectedInteractions =
    decidedInteractions.filter(
      (interaction) =>
        interaction.decision === "rejected"
    );

  const invalidatedCount =
    interactions.length - validInteractions.length;

  const regenerationCount = validInteractions.filter(
    (interaction) =>
      interaction.regeneration_of !== null
  ).length;

  const rejectRate =
    decidedInteractions.length > 0
      ? rejectedInteractions.length /
      decidedInteractions.length
      : null;

  const latestDecision = !isAiJournal
    ? "N/A"
    : !latestInteraction
      ? "Not generated"
      : latestInteraction.invalidated_at
        ? "Invalidated"
        : formatDecision(latestInteraction.decision);

  const currentOriginal = activeFragments
    .map((fragment) => fragment.original_text?.trim() ?? "")
    .filter(Boolean)
    .join("\n\n");

  const chronologicalInteractions = [
    ...interactions,
  ].reverse();

  const suggestionLabels = new Map(
    chronologicalInteractions.map(
      (interaction, index) => [
        interaction.id,
        interaction.suggestion_position ?? index + 1,
      ]
    )
  );

  return (
    <main className="space-y-6">
      <Link
        href={`/admin/users/${userId}`}
        className="inline-block text-sm font-medium text-primary hover:underline"
      >
        ← Back to user journals
      </Link>

      {/* Journal header */}
      <header className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Journal research details
            </p>

            <h1 className="mt-2 wrap-break-word font-serif text-3xl font-bold">
              {journal.title?.trim() ||
                "Untitled Journal"}
            </h1>

            <Link
              href={`/admin/users/${userId}`}
              className="mt-2 inline-block text-sm text-primary hover:underline"
            >
              {profile.display_name || "Unnamed user"}
            </Link>
          </div>

          <div className="flex flex-wrap gap-2">
            <span className="rounded-full border border-border px-3 py-1 text-xs font-medium">
              {isAiJournal
                ? "AI-assisted"
                : "Normal"}
            </span>

            <span
              className={
                journal.status === "completed"
                  ? "rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  : "rounded-full bg-muted px-3 py-1 text-xs font-medium"
              }
            >
              {journal.status === "completed"
                ? "Completed"
                : "Draft"}
            </span>
          </div>
        </div>

        <div className="mt-5 grid gap-3 text-xs text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
          <p>
            Created: {formatDate(journal.created_at)}
          </p>

          <p>
            Updated: {formatDate(journal.updated_at)}
          </p>

          <p>
            Completed:{" "}
            {formatDate(journal.completed_at)}
          </p>

          <p>
            Study day: {journal.study_day ?? "N/A"}
          </p>
        </div>

        <p className="mt-3 text-xs text-muted-foreground">
          All timestamps are displayed in UTC.
        </p>
      </header>

      {/* Research summary */}
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">
          Journal summary
        </h2>

        <div className="grid grid-cols-2 gap-3">
          <Measurement
            label="Reject rate"
            value={
              isAiJournal
                ? formatPercentage(rejectRate)
                : "N/A"
            }
          />

          <Measurement
            label="Reject count"
            value={
              isAiJournal
                ? rejectedInteractions.length
                : "N/A"
            }
          />
        </div>

        {isAiJournal && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Measurement
              label="Latest decision"
              value={latestDecision}
            />

            <Measurement
              label="Total suggestions"
              value={interactions.length}
            />

            <Measurement
              label="Valid decisions"
              value={decidedInteractions.length}
            />

            <Measurement
              label="Valid regenerations"
              value={regenerationCount}
            />

            <Measurement
              label="Invalidated suggestions"
              value={invalidatedCount}
            />
          </div>
        )}

        <p className="text-xs leading-relaxed text-muted-foreground">
          {isAiJournal
            ? "Acceptance and edit values are shown within each suggestion below. Rejection rate uses all valid decided suggestions. Invalidated suggestions remain in the history but are excluded from these measurements."
            : "Normal journals do not have AI research measurements."}
        </p>
      </section>

      {/* Original moments */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">
            Original moments
          </h2>

          <p className="text-sm text-muted-foreground">
            {activeFragments.length} active ·{" "}
            {deletedFragments.length} deleted
          </p>
        </div>

        {activeFragments.length === 0 ? (
          <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
            No active moments available.
          </p>
        ) : (
          activeFragments.map((fragment, index) => {
            const mediaUrl = fragment.media_path
              ? signedUrls.get(fragment.media_path)
              : undefined;

            return (
              <article
                key={fragment.id}
                className="space-y-4 rounded-xl border border-border bg-card p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">
                      Moment {index + 1}
                    </h3>

                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatKind(fragment.kind)}
                      {" · "}
                      Sequence {fragment.sequence_no}
                    </p>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    {formatDate(fragment.captured_at)}
                  </p>
                </div>

                {fragment.kind === "text" && (
                  <ContentBlock
                    title="Participant writing"
                    content={fragment.original_text}
                  />
                )}

                {fragment.kind === "image" && (
                  <div className="space-y-3">
                    {mediaUrl ? (
                      // Private, temporary Supabase URL.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={mediaUrl}
                        alt={`Journal moment ${index + 1}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="max-h-96 max-w-full rounded-lg border border-border object-contain"
                      />
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Image unavailable.
                      </p>
                    )}

                    {fragment.ai_image_description && (
                      <ContentBlock
                        title="AI image description"
                        content={
                          fragment.ai_image_description
                        }
                      />
                    )}
                  </div>
                )}

                {fragment.kind === "audio" && (
                  <div className="space-y-4">
                    {mediaUrl ? (
                      <audio
                        controls
                        preload="none"
                        className="w-full max-w-xl"
                      >
                        <source
                          src={mediaUrl}
                          type={
                            fragment.media_mime_type ??
                            undefined
                          }
                        />
                        Your browser does not support
                        audio playback.
                      </audio>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Audio unavailable.
                      </p>
                    )}

                    {fragment.ai_original_transcription && (
                      <ContentBlock
                        title="Original AI transcription"
                        content={
                          fragment.ai_original_transcription
                        }
                      />
                    )}

                    {fragment.transcription &&
                      fragment.transcription !==
                      fragment.ai_original_transcription && (
                        <ContentBlock
                          title="Current saved transcription"
                          content={fragment.transcription}
                        />
                      )}

                    {!fragment.transcription &&
                      !fragment.ai_original_transcription && (
                        <p className="text-xs text-muted-foreground">
                          No transcription available.
                        </p>
                      )}
                  </div>
                )}

                {fragment.kind !== "text" &&
                  fragment.original_text?.trim() && (
                    <ContentBlock
                      title="Participant text"
                      content={fragment.original_text}
                    />
                  )}

                {fragment.ai_media_processed_at && (
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <p>
                      AI media model:{" "}
                      {fragment.ai_media_model || "N/A"}
                    </p>

                    <p>
                      Processed:{" "}
                      {formatDate(
                        fragment.ai_media_processed_at
                      )}
                    </p>
                  </div>
                )}
              </article>
            );
          })
        )}

        {/* Deleted fragment metadata */}
        {deletedFragments.length > 0 && (
          <details className="rounded-xl border border-border bg-card">
            <summary className="cursor-pointer p-4 text-sm font-semibold">
              Deleted moments ({deletedFragments.length})
            </summary>

            <div className="space-y-3 border-t border-border p-4">
              {deletedFragments.map((fragment) => (
                <div
                  key={fragment.id}
                  className="space-y-2 rounded-lg border border-border p-3 text-sm"
                >
                  <p className="font-medium">
                    Sequence {fragment.sequence_no}
                    {" · "}
                    {formatKind(fragment.kind)}
                  </p>

                  <p className="text-xs text-muted-foreground">
                    Deleted:{" "}
                    {formatDate(fragment.deleted_at)}
                  </p>

                  {(fragment.kind === "image" ||
                    fragment.kind === "audio") && (
                      <p className="text-xs text-muted-foreground">
                        Storage status:{" "}
                        {fragment.storage_deleted_at
                          ? "Deletion confirmed"
                          : "Deletion not confirmed"}
                      </p>
                    )}

                  {fragment.storage_deletion_error && (
                    <p className="text-xs text-red-600 dark:text-red-400">
                      Storage cleanup requires attention.
                    </p>
                  )}
                </div>
              ))}

              <p className="text-xs text-muted-foreground">
                Deleted original media is not displayed.
                Related historical AI data may still exist.
              </p>
            </div>
          </details>
        )}
      </section>

      {/* Complete AI interaction history */}
      {(isAiJournal || interactions.length > 0) && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">
              AI interaction history
            </h2>

            <p className="text-sm text-muted-foreground">
              {interactions.length} suggestions
            </p>
          </div>

          {interactions.length === 0 ? (
            <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
              No AI suggestions have been generated.
            </p>
          ) : (
            chronologicalInteractions.map(
              (interaction, index) => (
                <details
                  key={interaction.id}
                  open={
                    interaction.id ===
                    latestInteraction?.id
                  }
                  className="rounded-xl border border-border bg-card"
                >
                  <summary className="cursor-pointer p-5">
                    <div className="inline-flex flex-wrap items-center gap-3">
                      <span className="font-semibold">
                        Suggestion{" "}
                        {interaction.suggestion_position ??
                          index + 1}
                      </span>

                      <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">
                        {formatDecision(
                          interaction.decision
                        )}
                      </span>

                      {interaction.invalidated_at && (
                        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          Invalidated
                        </span>
                      )}

                      {interaction.id ===
                        latestInteraction?.id && (
                          <span className="text-xs text-muted-foreground">
                            Latest suggestion
                          </span>
                        )}
                    </div>
                  </summary>

                  <div className="space-y-5 border-t border-border p-5">
                    {interaction.invalidated_at && (
                      <div className="space-y-2 rounded-lg border border-amber-300 p-3 text-sm dark:border-amber-800">
                        <p className="font-semibold">
                          Excluded from current research
                          measurements
                        </p>

                        <p>
                          Invalidated:{" "}
                          {formatDate(
                            interaction.invalidated_at
                          )}
                        </p>

                        <p>
                          Reason:{" "}
                          {interaction.invalidation_reason ||
                            "Not recorded"}
                        </p>
                      </div>
                    )}

                    {interaction.regeneration_of && (
                      <p className="text-sm text-muted-foreground">
                        Regenerated from suggestion{" "}
                        {suggestionLabels.get(
                          interaction.regeneration_of
                        ) ??
                          interaction.regeneration_of}
                        .
                      </p>
                    )}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <Measurement
                        label="AI provider"
                        value={
                          interaction.model_provider ||
                          "N/A"
                        }
                      />

                      <Measurement
                        label="AI model"
                        value={
                          interaction.model_name || "N/A"
                        }
                      />
                    </div>

                    <ContentBlock
                      title="Original participant writing at generation"
                      sameAs={interaction.user_original_content && interaction.user_original_content === currentOriginal ? "the original moments above" : undefined}
                      content={
                        interaction.user_original_content
                      }
                    />

                    <ContentBlock
                      title="AI-generated suggestion"
                      sameAs={interaction.generated_content === journal.final_content && journal.final_content?.trim() ? "the saved journal content below" : undefined}
                      content={
                        interaction.generated_content
                      }
                    />

                    {interaction.edited_content !== null && (
                      <ContentBlock
                        title="Participant-edited version"
                        sameAs={interaction.edited_content === journal.final_content && journal.final_content?.trim() ? "the saved journal content below" : interaction.edited_content === interaction.generated_content ? "the AI-generated suggestion above" : undefined}
                        content={
                          interaction.edited_content
                        }
                      />
                    )}

                    {interaction.final_accepted_content !==
                      null && (
                        <ContentBlock
                          title="Final accepted version"
                          sameAs={interaction.final_accepted_content === journal.final_content && journal.final_content?.trim() ? "the saved journal content below" : interaction.final_accepted_content === interaction.generated_content ? "the AI-generated suggestion above" : interaction.final_accepted_content === interaction.edited_content ? "the participant-edited version above" : undefined}
                          content={
                            interaction.final_accepted_content
                          }
                        />
                      )}

                    <div className="space-y-3">
                      <h4 className="text-sm font-semibold">
                        Recorded research measurements
                      </h4>

                      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                        <Measurement
                          label="Acceptance value"
                          value={formatPercentage(
                            interaction.acceptance_value
                          )}
                        />

                        <Measurement
                          label="Edit rate"
                          value={formatPercentage(
                            interaction.normalized_levenshtein_distance
                          )}
                        />

                        <Measurement
                          label="Levenshtein distance"
                          value={
                            interaction.levenshtein_distance ??
                            "N/A"
                          }
                        />

                        <Measurement
                          label="AI word count"
                          value={
                            interaction.ai_word_count ??
                            "N/A"
                          }
                        />

                        <Measurement
                          label="Final word count"
                          value={
                            interaction.final_word_count ??
                            "N/A"
                          }
                        />

                        <Measurement
                          label="Decision time"
                          value={
                            interaction.decision_time_ms !==
                              null
                              ? `${(
                                interaction.decision_time_ms /
                                1000
                              ).toFixed(2)} seconds`
                              : "N/A"
                          }
                        />
                      </div>
                    </div>

                    <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                      <p>
                        Requested:{" "}
                        {formatDate(
                          interaction.requested_at
                        )}
                      </p>

                      <p>
                        Responded:{" "}
                        {formatDate(
                          interaction.responded_at
                        )}
                      </p>

                      <p>
                        Decided:{" "}
                        {formatDate(
                          interaction.decided_at
                        )}
                      </p>
                    </div>

                    {/* <details className="rounded-lg border border-border p-3">
                      <summary className="cursor-pointer text-sm font-medium">
                        Technical research data
                      </summary>

                      <div className="mt-3 space-y-3">
                        <p className="break-all text-xs text-muted-foreground">
                          Interaction ID:{" "}
                          {interaction.id}
                        </p>

                        <p className="break-all text-xs text-muted-foreground">
                          Prompt version ID:{" "}
                          {interaction.prompt_version_id}
                        </p>

                        <p className="text-xs text-muted-foreground">
                          Historical input snapshot.
                          May contain retained derived
                          content from deleted moments.
                        </p>

                        <pre className="max-h-96 overflow-auto whitespace-pre-wrap wrap-break-word rounded-lg bg-muted/40 p-3 text-xs">
                          {JSON.stringify(
                            interaction.input_snapshot,
                            null,
                            2
                          )}
                        </pre>
                      </div>
                    </details> */}
                  </div>
                </details>
              )
            )
          )}
        </section>
      )}

      {/* Final journal */}
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">
          {journal.status === "completed"
            ? "Final journal"
            : "Current draft content"}
        </h2>

        <div className="whitespace-pre-wrap wrap-break-word rounded-xl border border-border bg-card p-5 leading-8">
          {journal.final_content?.trim()
            ? journal.final_content
            : "No written journal content available."}
        </div>

        {journal.completed_at && (
          <p className="text-xs text-muted-foreground">
            Completed: {formatDate(journal.completed_at)}
          </p>
        )}
      </section>
    </main>
  );
}

export default function AdminJournalDetailPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          className="animate-pulse rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground"
        >
          Loading journal research details...
        </div>
      }
    >
      <AdminJournalDetailContent params={params} />
    </Suspense>
  );
}
