"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { addFragmentToExistingJournal } from "@/app/(app)/journals/new/actions";
import { MediaFragmentEditor } from "@/components/journals/media-fragment-editor";

type Props = {
  journalId: string;
  mode: "traditional" | "ai_assisted";
  nextSequenceNo?: number;
  onStartFinalJournal?: () => void;
};

export function ContinueJournalEditor({
  journalId,
  nextSequenceNo = 1,
  onStartFinalJournal,
}: Props) {
  const router = useRouter();

  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showMediaEditor, setShowMediaEditor] = useState(false);

  const [fragmentNumber, setFragmentNumber] =
    useState(nextSequenceNo);

  const [isPending, startTransition] = useTransition();

  async function saveCurrentFragment(): Promise<boolean> {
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
      setFragmentNumber((previous) => previous + 1);

      router.refresh();

      return true;
    } catch {
      setError("Unable to save your fragment. Please try again.");
      return false;
    }
  }

  function handleAddFragment() {
    if (isPending) return;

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
    if (isPending) return;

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

  function handleMediaSaved() {
    setFragmentNumber((previous) => previous + 1);
    setShowMediaEditor(false);
    setSuccess("Media fragment saved successfully!");
    router.refresh();
  }

  return (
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
          Fragment {fragmentNumber}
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
          disabled={isPending}
          className="min-h-32 w-full resize-y rounded-lg border border-input bg-background p-4 leading-7 outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
        />

        <p className="mt-2 text-right text-xs text-muted-foreground">
          {text.length} / 12000 characters
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => setShowMediaEditor((previous) => !previous)}
          disabled={isPending}
          className="rounded-full border border-border px-5 py-3 text-sm font-semibold transition hover:bg-muted disabled:opacity-50"
        >
          {showMediaEditor
            ? "Close Media"
            : "📷 Add Photo / 🎤 Voice"}
        </button>
      </div>

      {showMediaEditor && (
        <div className="mt-5">
          <MediaFragmentEditor
            journalId={journalId}
            sequenceNo={fragmentNumber}
            onMediaSaved={handleMediaSaved}
          />
        </div>
      )}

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
        <MediaFragmentEditor
          journalId={journalId}
          sequenceNo={fragmentNumber}
          onMediaSaved={() => {
            setFragmentNumber((previous) => previous + 1);
            setError("");
            setSuccess("Media fragment saved successfully!");
            router.refresh();
          }}
        />
      </div>

      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button
          type="button"
          onClick={handleAddFragment}
          disabled={isPending || !text.trim()}
          className="rounded-full border border-border px-5 py-3 font-semibold transition hover:bg-muted disabled:opacity-50"
        >
          {isPending ? "Saving..." : "+ Add Fragment"}
        </button>

        <button
          type="button"
          onClick={handleFinalJournal}
          disabled={isPending}
          className="rounded-full bg-green-800 px-6 py-3 font-semibold text-white transition hover:bg-green-900 disabled:opacity-50"
        >
          Write Final Journal
        </button>
      </div>
    </section>
  );
}