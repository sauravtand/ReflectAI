"use client";

import { useEffect, useId, useRef } from "react";

type DeleteMediaFragmentModalProps = {
  open: boolean;
  isPending: boolean;
  kind: "image" | "audio";
  sequenceNo: number;
  showAiWarning?: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

export function DeleteMediaFragmentModal({
  open,
  isPending,
  kind,
  sequenceNo,
  showAiWarning = false,
  onClose,
  onConfirm,
}: DeleteMediaFragmentModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  const titleId = useId();
  const descriptionId = useId();

  const mediaLabel =
    kind === "image" ? "image" : "audio recording";

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!open || !dialog) return;

    const previousOverflow = document.body.style.overflow;
    const previousFocus =
      document.activeElement as HTMLElement | null;

    document.body.style.overflow = "hidden";

    if (!dialog.open) {
      dialog.showModal();
    }

    cancelButtonRef.current?.focus();

    return () => {
      if (dialog.open) {
        dialog.close();
      }

      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      aria-busy={isPending}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-3xl border border-border bg-card p-7 text-foreground shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm"
      onCancel={(event) => {
        event.preventDefault();

        if (!isPending) {
          onClose();
        }
      }}
      onClick={(event) => {
        if (
          event.target === event.currentTarget &&
          !isPending
        ) {
          const bounds =
            event.currentTarget.getBoundingClientRect();

          const outside =
            event.clientX < bounds.left ||
            event.clientX > bounds.right ||
            event.clientY < bounds.top ||
            event.clientY > bounds.bottom;

          if (outside) {
            onClose();
          }
        }
      }}
    >
      {/* Warning icon */}
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="30"
          height="30"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 6h18" />
          <path d="M19 6v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6" />
          <path d="M8 6V3h8v3" />
          <path d="M10 11v6" />
          <path d="M14 11v6" />
        </svg>
      </div>

      {/* Modal title */}
      <h2
        id={titleId}
        className="mt-5 text-center font-serif text-2xl font-bold"
      >
        {kind === "image"
          ? "Delete this image?"
          : "Delete this audio recording?"}
      </h2>

      <div
        id={descriptionId}
        className="mt-3 space-y-3 text-center text-sm leading-7 text-muted-foreground"
      >
        <p>
          You are about to delete the {mediaLabel} from{" "}
          <span className="font-semibold text-foreground">
            Fragment {sequenceNo}
          </span>
          .
        </p>

        <p>
          The original media file will be removed from
          storage.
        </p>

        <p className="font-semibold text-red-700 dark:text-red-400">
          This action cannot be undone.
        </p>

        {/* Only display when AI history exists */}
        {showAiWarning && (
          <div className="rounded-xl border border-border bg-muted/50 p-4 text-left text-xs leading-6">
            Any affected AI suggestion will need to be
            regenerated. Existing research history and
            derived content may be retained.
          </div>
        )}
      </div>

      {/* Modal actions */}
      <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row">
        <button
          ref={cancelButtonRef}
          type="button"
          onClick={onClose}
          disabled={isPending}
          className="flex-1 rounded-full border border-border px-5 py-3 font-semibold transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
        >
          Cancel
        </button>

        <button
          type="button"
          onClick={onConfirm}
          disabled={isPending}
          className="flex-1 rounded-full bg-red-700 px-5 py-3 font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending
            ? "Deleting..."
            : kind === "image"
              ? "Delete Image"
              : "Delete Audio"}
        </button>
      </div>
    </dialog>
  );
}