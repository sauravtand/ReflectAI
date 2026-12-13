"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { finishTraditionalJournalEdited } from "@/app/(app)/journals/new/actions";
import { FinishJournalModal } from "@/components/ui/finish-journal-modal";

type Props = {
  journalId: string;
  originalContent: string;

  initialContent?: string;
  onContentChange?: (content: string) => void;
  onBack?: () => void;
};

export function TraditionalFinalEditor({
  journalId,
  originalContent,
  initialContent,
  onContentChange,
  onBack,
}: Props) {
  const router = useRouter();

  const [finalContent, setFinalContent] = useState(
    initialContent ?? originalContent
  );

  const [error, setError] = useState("");
  const [showFinishModal, setShowFinishModal] = useState(false);

  const [isPending, startTransition] = useTransition();

  function updateContent(value: string) {
    setFinalContent(value);
    onContentChange?.(value);
    setError("");
  }

  function handleBack() {
    onContentChange?.(finalContent);
    onBack?.();
  }

  function handleFinish() {
    if (!finalContent.trim()) {
      setError(
        "Please write your final journal before finishing."
      );
      setShowFinishModal(false);
      return;
    }

    if (finalContent.length > 12000) {
      setError(
        "Your final journal cannot exceed 12,000 characters."
      );
      setShowFinishModal(false);
      return;
    }

    setError("");

    startTransition(async () => {
      try {
        const result = await finishTraditionalJournalEdited({
          journalId,
          finalContent: finalContent.trim(),
        });

        if (!result.success) {
          setError(result.error);
          setShowFinishModal(false);
          return;
        }

        router.push(`/journals/${result.journalId}`);
        router.refresh();
      } catch {
        setError(
          "Unable to finish your journal. Please try again."
        );
        setShowFinishModal(false);
      }
    });
  }

  return (
    <>
      <section
        id="traditional-final-journal"
        className="space-y-5 rounded-xl border border-border p-6"
      >
        <div>
          <h2 className="text-xl font-semibold">
            Write Your Final Journal
          </h2>

          <p className="mt-2 text-sm text-muted-foreground">
            Your saved fragments have been combined below.
            Rewrite, reorganize, or expand your reflection
            using your own words.
          </p>
        </div>

        <textarea
          value={finalContent}
          onChange={(event) =>
            updateContent(event.target.value)
          }
          rows={12}
          maxLength={12000}
          disabled={isPending}
          className="w-full resize-y rounded-xl border border-input bg-background p-4 leading-7 outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
          placeholder="Write your complete journal here..."
        />

        <p className="text-right text-sm text-muted-foreground">
          {finalContent.length} / 12000 characters
        </p>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800"
          >
            {error}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-3">
          {onBack && (
            <button
              type="button"
              onClick={handleBack}
              disabled={isPending}
              className="rounded-full border border-border px-6 py-3 font-semibold transition hover:bg-muted disabled:opacity-50"
            >
              Back to Fragments
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (!finalContent.trim()) {
                setError(
                  "Please write your final journal before finishing."
                );
                return;
              }

              setShowFinishModal(true);
            }}
            disabled={isPending || !finalContent.trim()}
            className="rounded-full bg-green-800 px-8 py-3 font-semibold text-white transition hover:bg-green-900 disabled:opacity-50"
          >
            Finish Journal
          </button>
        </div>
      </section>

      <FinishJournalModal
        open={showFinishModal}
        isPending={isPending}
        onClose={() => setShowFinishModal(false)}
        onConfirm={handleFinish}
        mode="traditional"
      />
    </>
  );
}