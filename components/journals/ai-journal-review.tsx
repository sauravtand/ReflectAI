"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  decideAiSuggestion,
} from "@/app/(app)/journals/new/ai-actions";

type AiResponse = {
  assistance: string;
  interactionId: string;
  model: string;
};

type Props = {
  journalId: string;
  originalContent: string;
  initialSuggestion?: AiResponse | null;
  lastRejectedInteractionId?: string | null;
  invalidatedInteractionId?: string | null;
};

export function AiJournalReview({
  journalId,
  originalContent,
  initialSuggestion = null,
  lastRejectedInteractionId = null,
  invalidatedInteractionId = null,
}: Props) {
  const router = useRouter();

  const [suggestion, setSuggestion] =
    useState<AiResponse | null>(
      invalidatedInteractionId ? null : initialSuggestion
    );

  const [editedContent, setEditedContent] = useState(
    invalidatedInteractionId
      ? ""
      : initialSuggestion?.assistance ?? ""
  );

  const [isEditing, setIsEditing] = useState(false);

  const [rejectedId, setRejectedId] = useState<string | null>(
    lastRejectedInteractionId
  );

  const [invalidatedId, setInvalidatedId] = useState<string | null>(
    invalidatedInteractionId
  );

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [isPending, startTransition] = useTransition();
  const [isGenerating, setIsGenerating] = useState(false);
  const isBusy = isPending || isGenerating;

  function generateSuggestion(
    regenerationOf: string | null = null
  ) {
    if (isBusy) return;
    setError("");
    setMessage("");

    setIsGenerating(true);
    startTransition(async () => {
      try {
        const response = await fetch("/api/ai/journal", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            journalId,
            regenerationOf,
          }),
        });

        const result = await response.json();

        if (!response.ok) {
          setError(
            result.error || "Unable to generate AI suggestion."
          );
          return;
        }

        setSuggestion(result);
        setEditedContent(result.assistance);
        setIsEditing(false);
        setRejectedId(null);
        setInvalidatedId(null);

        router.refresh();
      } catch {
        setError("Unable to connect to AI assistance.");
      } finally {
        setIsGenerating(false);
      }
    });
  }

  function handleDecision(
    decision: "accepted" | "edited_accepted" | "rejected"
  ) {
    if (isBusy || !suggestion || invalidatedId) return;

    setError("");
    setMessage("");

    startTransition(async () => {
      try {
        const result = await decideAiSuggestion(
          decision === "edited_accepted"
            ? {
              interactionId: suggestion.interactionId,
              decision: "edited_accepted",
              editedContent: editedContent.trim(),
            }
            : {
              interactionId: suggestion.interactionId,
              decision,
            }
        );

        if (!result.success) {
          setError(result.error);
          router.refresh();
          return;
        }

        if (decision === "rejected") {
          setRejectedId(suggestion.interactionId);
          setMessage(
            "AI suggestion rejected. Your original writing is preserved."
          );
        } else {
          setMessage(
            "Your journal choice has been saved successfully."
          );
        }

        setSuggestion(null);
        setIsEditing(false);

        router.refresh();
      } catch {
        setError("Unable to save your decision.");
      }
    });
  }

  function handleRegenerate() {
    if (isBusy || !suggestion || invalidatedId) return;

    const previousId = suggestion.interactionId;

    setError("");
    setMessage("");

    setIsGenerating(true);
    startTransition(async () => {
      try {
        // Voluntary regeneration records a rejection.
        const decisionResult = await decideAiSuggestion({
          interactionId: previousId,
          decision: "rejected",
        });

        if (!decisionResult.success) {
          setError(decisionResult.error);
          router.refresh();
          return;
        }

        setRejectedId(previousId);
        setSuggestion(null);
        setIsEditing(false);

        // Request a new suggestion linked to the rejected one.
        const response = await fetch("/api/ai/journal", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            journalId,
            regenerationOf: previousId,
          }),
        });

        const result = await response.json();

        if (!response.ok) {
          setError(
            result.error ||
            "Unable to regenerate. You can try again."
          );

          router.refresh();
          return;
        }

        setSuggestion(result);
        setEditedContent(result.assistance);
        setRejectedId(null);
        setInvalidatedId(null);

        router.refresh();
      } catch {
        setError(
          "Unable to regenerate the suggestion. Please try again."
        );

        router.refresh();
      } finally {
        setIsGenerating(false);
      }
    });
  }

  return (
    <section className="space-y-5 rounded-xl border border-border p-4 sm:p-6" aria-busy={isBusy}>
      <div>
        <h2 className="text-xl font-semibold">AI reflection</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Review your suggested reflection. Your original moments remain saved.
        </p>
      </div>

      {invalidatedId && (
        <div role="status" className="rounded-lg border border-amber-300 p-3 text-sm dark:border-amber-800">
          A media moment was removed. Generate a new reflection using your remaining moments.
          This does not count as a rejection.
        </div>
      )}

      {isGenerating && (
        <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-lg border border-border p-4">
          <span aria-hidden="true" className="h-8 w-8 shrink-0 animate-spin rounded-full border-4 border-muted border-t-amber-800" />
          <div>
            <p className="font-medium">Generating your reflection...</p>
            <p className="text-sm text-muted-foreground">Please keep this page open.</p>
          </div>
        </div>
      )}

      {!suggestion && !isGenerating && (
        <button type="button" onClick={() => generateSuggestion(invalidatedId ?? rejectedId)} disabled={isBusy}
          className="w-full rounded-full bg-amber-900 px-5 py-3 font-semibold text-white hover:bg-amber-950 disabled:opacity-50">
          {isPending ? "Saving..." : invalidatedId ? "Regenerate reflection" : rejectedId ? "Generate another reflection" : "Generate reflection"}
        </button>
      )}

      {suggestion && !invalidatedId && !isGenerating && (
        <div className="space-y-4">
          {isEditing ? (
            <textarea aria-label="Edit suggested reflection" value={editedContent}
              onChange={(event) => setEditedContent(event.target.value)} rows={8} maxLength={12000} disabled={isBusy}
              className="w-full resize-y rounded-lg border border-input bg-background p-3 leading-7" />
          ) : (
            <p className="whitespace-pre-wrap wrap-break-word leading-7">{suggestion.assistance}</p>
          )}
          {isEditing ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={isBusy || !editedContent.trim()} onClick={() => handleDecision("edited_accepted")}
                className="rounded-full bg-green-800 px-5 py-3 font-medium text-white disabled:opacity-50">Save edited version</button>
              <button type="button" disabled={isBusy} onClick={() => { setEditedContent(suggestion.assistance); setIsEditing(false); }}
                className="rounded-full border px-5 py-3 disabled:opacity-50">Cancel editing</button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <button type="button" disabled={isBusy} onClick={() => handleDecision("accepted")} className="rounded-full bg-green-800 px-5 py-3 text-white disabled:opacity-50">Accept</button>
              <button type="button" disabled={isBusy} onClick={() => setIsEditing(true)} className="rounded-full border px-5 py-3 disabled:opacity-50">Edit</button>
              <button type="button" disabled={isBusy} onClick={() => handleDecision("rejected")} className="rounded-full border px-5 py-3 disabled:opacity-50">Reject</button>
              <button type="button" disabled={isBusy} onClick={handleRegenerate} className="rounded-full border px-5 py-3 disabled:opacity-50">Regenerate</button>
            </div>
          )}
        </div>
      )}
      {isPending && !isGenerating && <p role="status" className="text-sm text-muted-foreground">Saving your choice...</p>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {message && <p role="status" className="text-sm text-green-700">{message}</p>}
      {originalContent.trim() && (
        <details className="border-t border-border pt-3">
          <summary className="cursor-pointer text-sm font-medium">Original writing</summary>
          <p className="mt-3 whitespace-pre-wrap wrap-break-word text-sm leading-7">{originalContent}</p>
        </details>
      )}
    </section>
  );
}
