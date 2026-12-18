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

  function generateSuggestion(
    regenerationOf: string | null = null
  ) {
    setError("");
    setMessage("");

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
      }
    });
  }

  function handleDecision(
    decision: "accepted" | "edited_accepted" | "rejected"
  ) {
    if (!suggestion || invalidatedId) return;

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
    if (!suggestion || invalidatedId) return;

    const previousId = suggestion.interactionId;

    setError("");
    setMessage("");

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
      }
    });
  }

  return (
    <section className="space-y-6 rounded-xl border p-6">
      <div>
        <h2 className="text-xl font-semibold">
          AI Journal Assistance
        </h2>

        <p className="mt-2 text-sm text-muted-foreground">
          Review an AI-generated version of your journal.
          You remain in control of the final writing.
        </p>
      </div>

      {invalidatedId && (
        <div
          role="status"
          className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
        >
          <h3 className="font-semibold">
            AI Suggestion Needs Regeneration
          </h3>

          <p className="text-sm leading-6">
            A media fragment was removed from your journal.
            Your previous AI suggestion is no longer valid.
            Generate a new suggestion using your remaining
            journal fragments.
          </p>

          <p className="text-sm">
            This does not count as a rejection of your
            previous AI suggestion.
          </p>
        </div>
      )}

      <div className="rounded-xl border p-4">
        <h3 className="mb-3 font-semibold">
          Your Original Writing
        </h3>

        <p className="whitespace-pre-wrap leading-7">
          {originalContent}
        </p>
      </div>

      {!suggestion && (
        <button
          type="button"
          onClick={() =>
            generateSuggestion(invalidatedId ?? rejectedId)
          }
          disabled={isPending}
          className="rounded-full bg-green-800 px-6 py-3 font-semibold text-white disabled:opacity-50"
        >
          {isPending
            ? "Generating..."
            : invalidatedId
              ? "Regenerate AI Suggestion"
              : rejectedId
                ? "Generate Another Suggestion"
                : "Generate AI Journal"}
        </button>
      )}

      {suggestion && !invalidatedId && (
        <div className="space-y-5 rounded-xl border p-4">
          <h3 className="font-semibold">
            AI-Suggested Journal
          </h3>

          {isEditing ? (
            <textarea
              value={editedContent}
              onChange={(event) =>
                setEditedContent(event.target.value)
              }
              rows={10}
              maxLength={12000}
              disabled={isPending}
              className="w-full rounded-xl border bg-background p-4 leading-7"
            />
          ) : (
            <p className="whitespace-pre-wrap leading-7">
              {suggestion.assistance}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleDecision("accepted")}
              className="rounded-full bg-green-800 px-5 py-2 text-white disabled:opacity-50"
            >
              Accept
            </button>

            {!isEditing ? (
              <button
                type="button"
                disabled={isPending}
                onClick={() => setIsEditing(true)}
                className="rounded-full border px-5 py-2 disabled:opacity-50"
              >
                Edit
              </button>
            ) : (
              <button
                type="button"
                  disabled={
                    isPending || !editedContent.trim()
                  }
                onClick={() =>
                  handleDecision("edited_accepted")
                }
                className="rounded-full border px-5 py-2 disabled:opacity-50"
              >
                Save Edited Version
              </button>
            )}

            <button
              type="button"
              disabled={isPending}
              onClick={() => handleDecision("rejected")}
              className="rounded-full border px-5 py-2 disabled:opacity-50"
            >
              Reject
            </button>

            <button
              type="button"
              disabled={isPending}
              onClick={handleRegenerate}
              className="rounded-full border px-5 py-2 disabled:opacity-50"
            >
              Regenerate
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      {message && (
        <p role="status" className="text-sm text-green-700">
          {message}
        </p>
      )}
    </section>
  );
}