"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  deleteJournalMediaFragment,
} from "@/app/(app)/journals/new/actions";

import {
  DeleteMediaFragmentModal,
} from "@/components/ui/delete-media-fragment-modal";

type Props = {
  journalId: string;
  fragmentId: string;
  kind: "image" | "audio";
  sequenceNo: number;
  cleanupOnly?: boolean;
  showAiWarning?: boolean;
};

export function DeleteMediaFragmentButton({
  journalId,
  fragmentId,
  kind,
  sequenceNo,
  cleanupOnly = false,
  showAiWarning = false,
}: Props) {
  const router = useRouter();

  const [isPending, startTransition] = useTransition();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [cleanupPending, setCleanupPending] =
    useState(cleanupOnly);
  const [isDeleted, setIsDeleted] = useState(false);

  function handleDeleteClick() {
    if (isPending || isDeleted) return;

    // Storage cleanup has already been authorized.
    if (cleanupPending) {
      handleConfirmDelete();
      return;
    }

    // Open the custom confirmation modal.
    setError("");
    setMessage("");
    setIsModalOpen(true);
  }

  function handleCloseModal() {
    if (isPending) return;

    setIsModalOpen(false);
  }

  function handleConfirmDelete() {
    if (isPending || isDeleted) return;

    setError("");
    setMessage("");

    startTransition(async () => {
      try {
        const result = await deleteJournalMediaFragment({
          journalId,
          fragmentId,
        });

        if (!result.success) {
          setError(result.error);

          if (result.cleanupPending) {
            setCleanupPending(true);
          }

          router.refresh();
          return;
        }

        setIsDeleted(true);
        setCleanupPending(false);

        setMessage(
          result.invalidatedCount > 0
            ? "Media deleted. Affected AI suggestions must be regenerated."
            : "Media deletion confirmed."
        );

        router.refresh();
      } catch {
        setError(
          "Unable to confirm media deletion. Please refresh your journal and try again."
        );

        router.refresh();
      } finally {
        setIsModalOpen(false);
      }
    });
  }

  return (
    <div className="space-y-2">
      {cleanupPending && !isDeleted && (
        <p
          role="status"
          className="text-sm text-amber-700 dark:text-amber-300"
        >
          This media fragment has been removed from your
          journal, but storage cleanup is still pending.
        </p>
      )}

      {!isDeleted && (
        <button
          type="button"
          onClick={handleDeleteClick}
          disabled={isPending}
          className="rounded-full border border-red-300 px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950"
        >
          {isPending
            ? cleanupPending
              ? "Retrying cleanup..."
              : "Deleting..."
            : cleanupPending
              ? "Retry Storage Cleanup"
              : kind === "image"
                ? "Delete Image"
                : "Delete Audio"}
        </button>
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

      <DeleteMediaFragmentModal
        open={isModalOpen}
        isPending={isPending}
        kind={kind}
        sequenceNo={sequenceNo}
        showAiWarning={showAiWarning}
        onClose={handleCloseModal}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}