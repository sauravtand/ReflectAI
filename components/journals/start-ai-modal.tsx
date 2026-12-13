"use client";

import { useEffect, useRef } from "react";

type StartAiModalProps = {
  open: boolean;
  isGenerating: boolean;
  onClose: () => void;
  onGenerate: () => void;
};

export function StartAiModal({
  open,
  isGenerating,
  onClose,
  onGenerate,
}: StartAiModalProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const generateButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    cancelButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isGenerating) {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, [open, isGenerating, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-100 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isGenerating) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="start-ai-title"
        aria-describedby="start-ai-description"
        className="w-full max-w-md rounded-3xl border border-border bg-card p-7 shadow-2xl"
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;

          const buttons = [
            cancelButtonRef.current,
            generateButtonRef.current,
          ].filter(
            (button): button is HTMLButtonElement =>
              Boolean(button && !button.disabled)
          );

          if (buttons.length < 2) return;

          if (
            event.shiftKey &&
            document.activeElement === buttons[0]
          ) {
            event.preventDefault();
            buttons[buttons.length - 1]?.focus();
          } else if (
            !event.shiftKey &&
            document.activeElement === buttons[buttons.length - 1]
          ) {
            event.preventDefault();
            buttons[0]?.focus();
          }
        }}
      >
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-3xl text-amber-900">
          ✨
        </div>

        <h2
          id="start-ai-title"
          className="mt-5 text-center font-serif text-2xl font-bold"
        >
          Start AI Assistance?
        </h2>

        <p
          id="start-ai-description"
          className="mt-3 text-center text-sm leading-7 text-muted-foreground"
        >
          Gemini will combine all your saved journal fragments
          into one coherent first-person reflection.
        </p>

        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-semibold text-amber-950">
            Important
          </p>

          <p className="mt-2 text-sm leading-6 text-amber-900">
            Once AI generation starts, you cannot add or
            modify any more original fragments in this journal.
          </p>

          <p className="mt-2 text-sm leading-6 text-amber-900">
            Make sure you have finished writing before
            continuing.
          </p>
        </div>

        <p className="mt-5 text-center text-sm text-muted-foreground">
          You can still accept, edit, reject, or regenerate
          the AI-generated reflection.
        </p>

        <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row">
          <button
            ref={cancelButtonRef}
            type="button"
            onClick={onClose}
            disabled={isGenerating}
            className="flex-1 rounded-full border border-border px-5 py-3 font-semibold transition hover:bg-muted disabled:opacity-50"
          >
            Keep Writing
          </button>

          <button
            ref={generateButtonRef}
            type="button"
            onClick={onGenerate}
            disabled={isGenerating}
            className="flex-1 rounded-full bg-amber-900 px-5 py-3 font-semibold text-white transition hover:bg-amber-950 disabled:opacity-50"
          >
            {isGenerating ? "Preparing..." : "Generate"}
          </button>
        </div>
      </div>
    </div>
  );
}