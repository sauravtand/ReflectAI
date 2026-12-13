"use client";

import { useEffect, useRef } from "react";

type FinishJournalModalProps = {
  open: boolean;
  isPending: boolean;
  onClose: () => void;
  onConfirm: () => void;
  mode?: "traditional" | "ai_assisted";
};

export function FinishJournalModal({
  open,
  isPending,
  onClose,
  onConfirm,
  mode = "traditional",
}: FinishJournalModalProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement as HTMLElement | null;

    document.body.style.overflow = "hidden";
    cancelButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isPending) {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, [open, isPending, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z100 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isPending) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="finish-journal-title"
        aria-describedby="finish-journal-description"
        className="w-full max-w-md rounded-3xl border border-border bg-card p-7 shadow-2xl"
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;

          const buttons = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>(
              "button:not(:disabled)"
            )
          );

          if (!buttons.length) return;

          const first = buttons[0];
          const last = buttons[buttons.length - 1];

          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (
            !event.shiftKey &&
            document.activeElement === last
          ) {
            event.preventDefault();
            first?.focus();
          }
        }}
      >
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-3xl">
          ✓
        </div>

        <h2
          id="finish-journal-title"
          className="mt-5 text-center font-serif text-2xl font-bold"
        >
          Ready to finish your journal?
        </h2>

        <p
          id="finish-journal-description"
          className="mt-3 text-center text-sm leading-7 text-muted-foreground"
        >
          {mode === "ai_assisted"
            ? "Your AI decision has been saved. Finishing will complete this journal using your selected final reflection. Your original fragments and AI research records will remain preserved."
            : "Your writing will be saved as a completed journal. You can return to read it anytime, but you won't be able to add more fragments afterward."}
        </p>

        <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row">
          <button
            ref={cancelButtonRef}
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="flex-1 rounded-full border border-border px-5 py-3 font-semibold transition hover:bg-muted disabled:opacity-50"
          >
            {mode === "ai_assisted" ? "Review Journal" : "Keep Writing"}
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className="flex-1 rounded-full bg-emerald-800 px-5 py-3 font-semibold text-white transition hover:bg-emerald-900 disabled:opacity-50"
          >
            {isPending ? "Finishing..." : "Finish Journal"}
          </button>
        </div>
      </div>
    </div>
  );
}