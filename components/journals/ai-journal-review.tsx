"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  decideAiSuggestion,
} from "@/app/(app)/journals/new/ai-actions";

type Props = {
  journalId: string;
  originalContent: string;
};

type AiResponse = {
  assistance: string;
  interactionId: string;
  model: string;
};

export function AiJournalReview({
  journalId,
  originalContent,
}: Props) {
  const router = useRouter();

  const [suggestion, setSuggestion] =
    useState<AiResponse | null>(null);

  const [editedContent, setEditedContent] = useState("");
  const [isEditing, setIsEditing] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [isPending, startTransition] = useTransition();

  async function generateSuggestion(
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
      } catch {
        setError("Unable to connect to AI assistance.");
      }
    });
  }

  async function handleDecision(
    decision: "accepted" | "edited_accepted" | "rejected"
  ) {
    if (!suggestion) return;

    setError("");
    setMessage("");

    startTransition(async () => {
      try {
        const result = await decideAiSuggestion(
          decision === "edited_accepted"
            ? {
              interactionId: suggestion.interactionId,
              decision: "edited_accepted",
              editedContent,
            }
            : {
              interactionId: suggestion.interactionId,
              decision,
            }
        );

        if (!result.success) {
          setError(result.error);
          return;
        }

        if (decision === "rejected") {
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
          onClick={() => generateSuggestion()}
          disabled={isPending}
          className="rounded-full bg-green-800 px-6 py-3 font-semibold text-white disabled:opacity-50"
        >
          {isPending
            ? "Generating..."
            : "Generate AI Journal"}
        </button>
      )}

      {suggestion && (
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
                disabled={isPending || !editedContent.trim()}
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
              onClick={async () => {
                const previousId = suggestion.interactionId;

                const result = await decideAiSuggestion({
                  interactionId: previousId,
                  decision: "rejected",
                });

                if (!result.success) {
                  setError(result.error);
                  return;
                }

                await generateSuggestion(previousId);
              }}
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
