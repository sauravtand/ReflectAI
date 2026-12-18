"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  addFragmentToExistingJournal,
  startAiAssistanceForExistingJournal,
} from "@/app/(app)/journals/new/actions";

import { MediaFragmentEditor } from "@/components/journals/media-fragment-editor";
import { StartAiModal } from "@/components/journals/start-ai-modal";

type Props = {
  journalId: string;
  mode: "traditional" | "ai_assisted";
  nextSequenceNo?: number;
  nextDisplayNumber?: number;
  onStartFinalJournal?: () => void;
  aiEnabled?: boolean;
};

export function ContinueJournalEditor({
  journalId,
  mode,
  nextSequenceNo = 1,
  nextDisplayNumber = nextSequenceNo,
  onStartFinalJournal,
  aiEnabled = false,
}: Props) {
  const router = useRouter();

  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showAiModal, setShowAiModal] = useState(false);
  const [isMediaBusy, setIsMediaBusy] = useState(false);

  const [isPending, startTransition] = useTransition();

  const isBusy = isPending || isMediaBusy;

  async function saveCurrentFragment(
    refresh = true
  ): Promise<boolean> {
    const content = text.trim();

    if (!content) {
      return true;
    }

    try {
      const result = await addFragmentToExistingJournal({
        journalId,
        text: content,
      });

      if (!result.success) {
        setError(result.error);
        return false;
      }

      setText("");

      if (refresh) {
        router.refresh();
      }

      return true;
    } catch {
      setError("Unable to save your fragment. Please try again.");
      return false;
    }
  }

  function handleAddFragment() {
    if (isBusy) return;

    if (!text.trim()) {
      setError("Write something before adding another fragment.");
      return;
    }

    setError("");
    setSuccess("");

    startTransition(async () => {
      const saved = await saveCurrentFragment();

      if (saved) {
        setSuccess("Text fragment saved!");
      }
    });
  }

  function handleFinalJournal() {
    if (isBusy || aiEnabled || mode !== "traditional") return;

    setError("");
    setSuccess("");

    startTransition(async () => {
      const saved = await saveCurrentFragment();

      if (!saved) return;

      if (onStartFinalJournal) {
        onStartFinalJournal();
      } else {
        document
          .getElementById("traditional-final-journal")
          ?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
      }
    });
  }

  function handleStartAiAssistance() {
    if (isBusy || !aiEnabled || mode !== "traditional") {
      return;
    }

    setError("");
    setSuccess("");

    startTransition(async () => {
      try {
        const saved = await saveCurrentFragment(false);

        if (!saved) {
          setShowAiModal(false);
          return;
        }

        const result = await startAiAssistanceForExistingJournal({
          journalId,
        });

        if (!result.success) {
          setError(result.error);
          setShowAiModal(false);
          router.refresh();
          return;
        }

        setShowAiModal(false);
        router.refresh();
      } catch {
        setError("Unable to start AI assistance. Please try again.");
        setShowAiModal(false);
        router.refresh();
      }
    });
  }

  function handleMediaSaved() {
    setError("");
    setSuccess("");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-border p-6">
        <h2 className="text-xl font-semibold">
          Continue Writing
        </h2>

        <p className="mt-2 text-sm text-muted-foreground">
          Add your thoughts, photos, or voice recordings
          throughout the day.
        </p>

        <div className="mt-6 rounded-xl border border-input p-4">
          <p className="mb-3 text-sm font-medium text-muted-foreground">
            Fragment {nextDisplayNumber}
          </p>

          <textarea
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setError("");
              setSuccess("");
            }}
            placeholder="Write a thought, event, feeling, or observation..."
            rows={6}
            maxLength={12000}
            disabled={isBusy}
            className="min-h-32 w-full resize-y rounded-lg border border-input bg-background p-4 leading-7 outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
          />

          <p className="mt-2 text-right text-xs text-muted-foreground">
            {text.length} / 12000 characters
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800"
          >
            {error}
          </p>
        )}

        {success && (
          <p
            role="status"
            className="mt-4 text-sm text-green-700"
          >
            {success}
          </p>
        )}

        <div className="mt-6">
          <fieldset disabled={isPending}>
            <MediaFragmentEditor
              journalId={journalId}
              sequenceNo={nextSequenceNo}
              onMediaSaved={handleMediaSaved}
              onBusyChange={setIsMediaBusy}
            />
          </fieldset>
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={handleAddFragment}
            disabled={isBusy || !text.trim()}
            className="rounded-full border border-border px-5 py-3 font-semibold transition hover:bg-muted disabled:opacity-50"
          >
            {isPending ? "Saving..." : "+ Add Fragment"}
          </button>

          {mode === "traditional" && !aiEnabled && (
            <button
              type="button"
              onClick={handleFinalJournal}
              disabled={isBusy}
              className="rounded-full bg-green-800 px-6 py-3 font-semibold text-white transition hover:bg-green-900 disabled:opacity-50"
            >
              Write Final Journal
            </button>
          )}
        </div>
      </section>

      {aiEnabled && mode === "traditional" && (
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-6">
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
            AI-assisted journaling
          </span>

          <h2 className="mt-4 font-serif text-2xl font-semibold text-amber-950">
            Create a first-person reflection
          </h2>

          <p className="mt-2 text-sm leading-6 text-amber-900">
            Your original journal fragments will remain saved
            separately. Gemini can suggest a first-person
            reflection for you to review, edit, accept, or reject.
          </p>

          <button
            type="button"
            onClick={() => {
              setError("");
              setSuccess("");
              setShowAiModal(true);
            }}
            disabled={isBusy}
            className="mt-5 rounded-full bg-amber-900 px-5 py-3 font-semibold text-white transition hover:bg-amber-950 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending
              ? "Processing..."
              : "Start AI assistance"}
          </button>
        </section>
      )}

      <StartAiModal
        open={showAiModal}
        isGenerating={isPending}
        onClose={() => {
          if (!isPending) {
            setShowAiModal(false);
          }
        }}
        onGenerate={handleStartAiAssistance}
      />
    </div>
  );
}