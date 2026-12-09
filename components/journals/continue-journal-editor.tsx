"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  addFragmentToExistingJournal,
  finishTraditionalJournal,
} from "@/app/(app)/journals/new/actions";

type Props = {
  journalId: string;
  mode: "traditional" | "ai_assisted";
};

export function ContinueJournalEditor({
  journalId,
  mode,
}: Props) {
  const router = useRouter();

  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [isPending, startTransition] = useTransition();

  function handleSave() {
    if (!text.trim()) {
      setError("Please write something before saving.");
      return;
    }

    setError("");
    setSuccess("");

    startTransition(async () => {
      try {
        const result = await addFragmentToExistingJournal({
          journalId,
          text: text.trim(),
        });

        if (!result.success) {
          setError(result.error);
          return;
        }

        setText("");
        setSuccess("Fragment saved successfully!");
        router.refresh();
      } catch {
        setError("Unable to save your fragment.");
      }
    });
  }

  function handleFinish() {
    if (mode === "ai_assisted") {
      setError(
        "AI-assisted journal completion will be added next."
      );
      return;
    }

    if (text.trim()) {
      setError(
        "You have unsaved writing. Please click Save Draft before finishing."
      );
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to finish this journal? You will not be able to add more fragments."
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    startTransition(async () => {
      try {
        const result = await finishTraditionalJournal({
          journalId,
        });

        if (!result.success) {
          setError(result.error);
          return;
        }

        router.push(`/journals/${result.journalId}`);
        router.refresh();
      } catch {
        setError("Unable to finish your journal.");
      }
    });
  }

  return (
    <section className="rounded-xl border p-6">
      <h2 className="mb-2 text-xl font-semibold">
        Continue Writing
      </h2>

      <p className="mb-4 text-sm text-muted-foreground">
        Add another part of your day to this journal.
        Your previous fragments will remain saved.
      </p>

      <textarea
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setError("");
          setSuccess("");
        }}
        placeholder="What happened next?"
        rows={7}
        maxLength={12000}
        disabled={isPending}
        className="w-full resize-y rounded-xl border border-border bg-background p-4 leading-7 outline-none focus:ring-2 focus:ring-green-700"
      />

      <div className="mt-2 text-right text-sm text-muted-foreground">
        {text.length} / 12000 characters
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      )}

      {success && (
        <p role="status" className="mt-3 text-sm text-green-700">
          {success}
        </p>
      )}

      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={isPending || !text.trim()}
          className="rounded-full border border-green-800 px-6 py-3 font-semibold text-green-800 transition hover:bg-green-50 disabled:opacity-50"
        >
          {isPending ? "Saving..." : "Save Draft"}
        </button>

        <button
          type="button"
          onClick={handleFinish}
          disabled={isPending}
          className="rounded-full bg-green-800 px-6 py-3 font-semibold text-white transition hover:bg-green-900 disabled:opacity-50"
        >
          {isPending ? "Processing..." : "Finish Journal"}
        </button>
      </div>
    </section>
  );
}