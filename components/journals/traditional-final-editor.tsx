"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { finishTraditionalJournalEdited } from "@/app/(app)/journals/new/actions";
import { FinishJournalModal } from "@/components/ui/finish-journal-modal";


type Props = {
  journalId: string;
  originalContent: string;
};

export function TraditionalFinalEditor({
  journalId,
  originalContent,
}: Props) {
  const router = useRouter();

  const [finalContent, setFinalContent] = useState(originalContent);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const [showFinishModal, setShowFinishModal] = useState(false);

  function handleFinish() {
    if (!finalContent.trim()) {
      setError("Please write your final journal before finishing.");
      return;
    }

    if (finalContent.length > 12000) {
      setError("Your final journal cannot exceed 12,000 characters.");
      return;
    }

    // const confirmed = window.confirm(
    //   "Are you sure you want to finish this journal? You will not be able to edit it afterward."
    // );

    // if (!confirmed) return;

    setError("");

    startTransition(async () => {
      try {
        const result = await finishTraditionalJournalEdited({
          journalId,
          finalContent: finalContent.trim(),
        });

        if (!result.success) {
          setError(result.error);
          return;
        }

        router.push(`/journals/${result.journalId}`);
        router.refresh();
      } catch {
        setError("Unable to finish your journal. Please try again.");
      }
    });
  }

  return (
    <>
      <section className="space-y-5 rounded-xl border border-border p-6">

        <div>
          <h2 className="text-xl font-semibold">
            Write Your Final Journal
          </h2>

          <p className="mt-2 text-sm text-muted-foreground">
            We have combined your saved fragments below.
            You can rewrite, reorganize, or expand your journal
            using your own words.
          </p>
        </div>

        <textarea
          value={finalContent}
          onChange={(event) => {
            setFinalContent(event.target.value);
            setError("");
          }}
          rows={12}
          maxLength={12000}
          disabled={isPending}
          className="w-full resize-y rounded-xl border border-input bg-background p-4 leading-7 outline-none focus:ring-2 focus:ring-primary"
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

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowFinishModal(true)}

            disabled={isPending || !finalContent.trim()}
            className="rounded-full bg-green-800 px-8 py-3 font-semibold text-white transition hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? "Finishing..." : "Finish Journal"}
          </button>
        </div>
      </section>
      <FinishJournalModal
        open={showFinishModal}
        isPending={isPending}
        onClose={() => setShowFinishModal(false)}
        onConfirm={handleFinish}
      />
    </>


  );
}