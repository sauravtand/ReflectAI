"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { finishAiAssistedJournal } from "@/app/(app)/journals/new/actions";
import { FinishJournalModal } from "@/components/ui/finish-journal-modal";

type Props = {
  journalId: string;
};

export function FinishAiJournalButton({ journalId }: Props) {
  const router = useRouter();

  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [showFinishModal, setShowFinishModal] = useState(false);

  function handleFinish() {

    setError("");

    startTransition(async () => {
      try {
        const result = await finishAiAssistedJournal({
          journalId,
        });

        if (!result.success) {
          setError(result.error);
          return;
        }

        router.push(`/journals/${result.journalId}`);
        router.refresh();
      } catch {
        setError(
          "Something went wrong while finishing your journal. Please try again."
        );
      }
    });
  }

  return (
    <div className="space-y-4">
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
          disabled={isPending}
          className="rounded-full bg-green-800 px-8 py-3 font-semibold text-white transition hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? "Finishing..." : "Finish AI Journal"}
        </button>
      </div>
      <FinishJournalModal
        open={showFinishModal}
        isPending={isPending}
        onClose={() => setShowFinishModal(false)}
        onConfirm={handleFinish}
        mode="ai_assisted"
      />
    </div>
  );
}