"use client";

import { useState, useTransition } from "react";

import {
  getTraditionalJournalFragments,
} from "@/app/(app)/journals/new/actions";

import { ContinueJournalEditor } from "@/components/journals/continue-journal-editor";
import { TraditionalFinalEditor } from "@/components/journals/traditional-final-editor";

type Props = {
  journalId: string;
  originalContent: string;
  nextSequenceNo: number;
  nextDisplayNumber?: number;
  aiEnabled?: boolean;
};

export function TraditionalJournalWorkflow({
  journalId,
  originalContent,
  nextSequenceNo,
  nextDisplayNumber = nextSequenceNo,
  aiEnabled = false,
}: Props) {
  const [stage, setStage] = useState<"fragments" | "final">("fragments");

  const [finalDraft, setFinalDraft] = useState(originalContent);
  const [savedContent, setSavedContent] = useState(originalContent);
  const [error, setError] = useState("");

  const [isLoading, startTransition] = useTransition();

  function handleStartFinalJournal() {
    setError("");

    startTransition(async () => {
      const result = await getTraditionalJournalFragments({
        journalId,
      });

      if (!result.success) {
        setError(result.error);
        return;
      }

      setSavedContent(result.content);
      setFinalDraft(result.content);
      setStage("final");
    });
  }

  function handleBackToFragments() {
    setStage("fragments");
  }

  return (
    <div className="space-y-6">
      {stage === "fragments" ? (
        <>
          <ContinueJournalEditor
            journalId={journalId}
            mode="traditional"
            nextSequenceNo={nextSequenceNo}
            nextDisplayNumber={nextDisplayNumber}
            onStartFinalJournal={handleStartFinalJournal}
            aiEnabled={aiEnabled}
          />

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          {isLoading && (
            <p className="text-sm text-muted-foreground">
              Loading your saved journal fragments...
            </p>
          )}
        </>
      ) : (
        <TraditionalFinalEditor
          journalId={journalId}
          originalContent={savedContent}
          initialContent={finalDraft}
          onContentChange={setFinalDraft}
          onBack={handleBackToFragments}
        />
      )}
    </div>
  );
}