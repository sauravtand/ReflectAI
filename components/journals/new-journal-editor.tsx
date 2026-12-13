"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  saveJournalDraft,
  finishAiAssistedJournal,
} from "@/app/(app)/journals/new/actions";
import { FinishJournalModal } from "@/components/ui/finish-journal-modal";

import { StartAiModal } from "@/components/journals/start-ai-modal";

import { AiJournalAssistant } from "@/components/journals/ai-journal-assistant";
import { TraditionalFinalEditor } from "@/components/journals/traditional-final-editor";
import { Badge, Card } from "@/components/ui/stage2";

type NewJournalEditorProps = {
  aiEnabled: boolean;
};

type JournalMode = "traditional" | "ai_assisted";

type Fragment = {
  id: string;
  text: string;
};

export function NewJournalEditor({
  aiEnabled,
}: NewJournalEditorProps) {
  const router = useRouter();

  const [title, setTitle] = useState("");



  const [fragments, setFragments] = useState<Fragment[]>([
    {
      id: crypto.randomUUID(),
      text: "",
    },
  ]);

  const [journalId, setJournalId] = useState<string | null>(null);
  const [showFinishModal, setShowFinishModal] = useState(false);

  const [showAiModal, setShowAiModal] = useState(false);

  const [autoGenerateAi, setAutoGenerateAi] = useState(false);

  const [journalMode, setJournalMode] =
    useState<JournalMode>("traditional");

  const [aiDecisionRecorded, setAiDecisionRecorded] =
    useState(false);

  const [savedOriginalContent, setSavedOriginalContent] =
    useState("");

  const [savedRevision, setSavedRevision] = useState(0);

  const [hasUnsavedChanges, setHasUnsavedChanges] =
    useState(false);

  const [saveMessage, setSaveMessage] = useState("");
  const [saveError, setSaveError] = useState("");

  const [isSaving, startSaving] = useTransition();

  const combinedContent = fragments
    .map((fragment) => fragment.text.trim())
    .filter(Boolean)
    .join("\n\n");

  const fragmentsLocked = aiDecisionRecorded;

  const showTraditionalFinalEditor =
    journalMode === "traditional" &&
    journalId !== null &&
    !hasUnsavedChanges;

  function clearMessages() {
    setSaveMessage("");
    setSaveError("");
  }

  function resetJournalEditor() {
    setTitle("");

    setFragments([
      {
        id: crypto.randomUUID(),
        text: "",
      },
    ]);

    setJournalId(null);
    setJournalMode("traditional");
    setAiDecisionRecorded(false);
    setSavedOriginalContent("");
    setSavedRevision(0);
    setHasUnsavedChanges(false);
    setSaveMessage("");
    setSaveError("");
  }

  function validateContent() {
    if (!combinedContent.trim()) {
      setSaveError(
        "Write at least one fragment before saving."
      );
      return false;
    }

    if (combinedContent.length > 12000) {
      setSaveError(
        "Your combined fragments cannot exceed 12,000 characters."
      );
      return false;
    }

    return true;
  }

  function getFragmentInputs() {
    return fragments.map((fragment, index) => ({
      sequenceNo: index + 1,
      text: fragment.text,
    }));
  }

  function handleSaveDraft() {
    if (fragmentsLocked || isSaving) return;

    clearMessages();

    if (!validateContent()) return;

    startSaving(async () => {
      try {
        const result = await saveJournalDraft({
          journalId,
          title,
          content: combinedContent,
          mode: journalMode,
          fragments: getFragmentInputs(),
        });

        if (!result.success) {
          setSaveError(result.error);
          return;
        }

        setJournalId(result.journalId);
        setSavedOriginalContent(combinedContent);
        setHasUnsavedChanges(false);

        // Do not reset an existing final editor.
        // Only its first saved version is used as the starting text.
        setSavedRevision((previous) =>
          previous === 0 ? 1 : previous
        );

        setSaveMessage("Draft saved successfully.");
      } catch {
        setSaveError("Unable to save your journal.");
      }
    });
  }

  function handleStartAiAssistance() {
    if (isSaving || fragmentsLocked) return;

    clearMessages();

    if (!aiEnabled) {
      setSaveError(
        "AI assistance is currently disabled by the administrator."
      );
      return;
    }

    if (combinedContent.trim().length < 10) {
      setSaveError(
        "Write at least 10 characters before starting AI assistance."
      );
      return;
    }

    if (combinedContent.length > 12000) {
      setSaveError(
        "Your combined fragments cannot exceed 12,000 characters."
      );
      return;
    }

    startSaving(async () => {
      try {
        const result = await saveJournalDraft({
          journalId,
          title,
          content: combinedContent,
          mode: "ai_assisted",
          fragments: getFragmentInputs(),
        });

        if (!result.success) {
          setSaveError(result.error);
          return;
        }

        setJournalId(result.journalId);
        setJournalMode("ai_assisted");
        setAutoGenerateAi(true);
        setShowAiModal(false);
        setSavedOriginalContent(combinedContent);
        setHasUnsavedChanges(false);

        setSaveMessage(
          "AI-assisted journal saved. You can now generate a reflection."
        );
      } catch {
        setSaveError("Unable to start AI assistance.");
      }
    });
  }

  function handleFinalContent() {
    // AI decisions are saved directly in Supabase.
    // Never replace the original fragments.

    setAiDecisionRecorded(true);

    setSaveMessage(
      "Your AI decision has been saved. You can now finish your journal."
    );

    setSaveError("");
  }

  function handleFinishAiEntry() {
    if (
      !journalId ||
      isSaving ||
      !aiDecisionRecorded
    ) {
      return;
    }


    clearMessages();

    startSaving(async () => {
      try {
        const result = await finishAiAssistedJournal({
          journalId,
        });

        if (!result.success) {
          setSaveError(result.error);
          return;
        }

        resetJournalEditor();

        router.push(`/journals/${result.journalId}`);
        router.refresh();
      } catch {
        setSaveError(
          "Unable to finish your AI-assisted journal."
        );
      }
    });
  }

  return (
    <>
      <Card className="mx-auto max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Badge>
            {journalMode === "ai_assisted"
              ? "AI-assisted journal"
              : "Normal journal"}
          </Badge>

          <span className="text-sm text-muted-foreground">
            {isSaving
              ? "Processing..."
              : hasUnsavedChanges
                ? "Unsaved changes"
                : journalId
                  ? "Draft saved"
                  : "Your changes are not saved yet"}
          </span>
        </div>

        <label
          htmlFor="journal-title"
          className="sr-only"
        >
          Journal title
        </label>

        <input
          id="journal-title"
          name="title"
          value={title}
          disabled={fragmentsLocked || isSaving}
          onChange={(event) => {
            setTitle(event.target.value);
            setHasUnsavedChanges(true);
            clearMessages();
          }}
          className="mt-6 w-full bg-transparent font-serif text-3xl font-semibold outline-none placeholder:text-muted-foreground disabled:opacity-70"
          placeholder="Give this moment a title..."
          maxLength={240}
        />

        <div className="mt-5 space-y-4">
          <h3 className="text-lg font-semibold">
            Journal Fragments
          </h3>

          {fragments.map((fragment, index) => (
            <div
              key={fragment.id}
              className="rounded-xl border border-input p-4"
            >
              <p className="mb-2 text-sm text-muted-foreground">
                Fragment {index + 1}
              </p>

              <textarea
                value={fragment.text}
                disabled={fragmentsLocked || isSaving}
                onChange={(event) => {
                  setFragments((previous) =>
                    previous.map((item, i) =>
                      i === index
                        ? {
                          ...item,
                          text: event.target.value,
                        }
                        : item
                    )
                  );

                  setHasUnsavedChanges(true);
                  clearMessages();
                }}
                className="min-h-24 w-full resize-y rounded-lg border border-input p-3 disabled:opacity-70"
                placeholder="Write a thought, event, feeling, or observation..."
              />
            </div>
          ))}

          <button
            type="button"
            disabled={fragmentsLocked || isSaving}
            onClick={() => {
              setFragments((previous) => [
                ...previous,
                {
                  id: crypto.randomUUID(),
                  text: "",
                },
              ]);

              setHasUnsavedChanges(true);
              clearMessages();
            }}
            className="rounded-full border border-border px-4 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-50"
          >
            + Add Fragment
          </button>
        </div>

        {saveError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800"
          >
            {saveError}
          </div>
        )}

        {saveMessage && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-800"
          >
            {saveMessage}
          </div>
        )}

        <div className="mt-4 flex flex-wrap justify-end gap-3">
          <Link
            href="/journals"
            className="rounded-full border border-border px-5 py-3 font-semibold"
          >
            Cancel
          </Link>

          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={isSaving || fragmentsLocked}
            className="rounded-full border border-border px-5 py-3 font-semibold transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? "Saving..." : "Save draft"}
          </button>

          {journalMode === "ai_assisted" && (
            <button
              type="button"
              onClick={() => setShowFinishModal(true)}
              disabled={
                isSaving ||
                !journalId ||
                !aiDecisionRecorded
              }
              className="rounded-full bg-primary px-5 py-3 font-semibold text-primary-foreground transition disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSaving ? "Finishing..." : "Finish entry"}
            </button>
          )}
        </div>
      </Card>

      {/* Normal journaling: manual final writing */}
      {!aiEnabled && showTraditionalFinalEditor && journalId && (
        <div className="mx-auto mt-6 max-w-3xl">
          <TraditionalFinalEditor
            key={`${journalId}-${savedRevision}`}
            journalId={journalId}
            originalContent={savedOriginalContent}
          />
        </div>
      )}

      {/* AI assistance is shown only when enabled */}
      {aiEnabled &&
        (journalMode === "ai_assisted" && journalId ? (
          <div className="mx-auto mt-6 max-w-3xl">
          <AiJournalAssistant
            journalId={journalId}
            title={title}
            content={combinedContent}
            autoGenerate={autoGenerateAi}
            onFinalContent={handleFinalContent}
          />
          </div>
        ) : (
          <Card className="mx-auto mt-6 max-w-3xl border-amber-300 bg-amber-50">
            <Badge tone="gold">
              AI-assisted journaling
            </Badge>

            <h2 className="mt-4 font-serif text-2xl font-semibold text-amber-950">
              Create a first-person reflection
            </h2>

            <p className="mt-2 text-sm leading-6 text-amber-900">
              Your original writing will first be saved
              separately. Gemini can then suggest a
              first-person reflection for you to review,
              edit, accept, or reject.
            </p>

            <button
              type="button"
              onClick={() => {
                clearMessages();

                if (combinedContent.trim().length < 10) {
                  setSaveError(
                    "Write at least 10 characters before starting AI assistance."
                  );
                  return;
                }

                setShowAiModal(true);
              }}
              disabled={isSaving}
              className="mt-5 rounded-full bg-amber-900 px-5 py-3 font-semibold text-white transition hover:bg-amber-950 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSaving
                ? "Preparing AI journal..."
                : "Start AI assistance"}
            </button>
          </Card>
        ))}
      <FinishJournalModal
        open={showFinishModal}
        isPending={isSaving}
        onClose={() => setShowFinishModal(false)}
        onConfirm={handleFinishAiEntry}
        mode="ai_assisted"
      />
      <StartAiModal
        open={showAiModal}
        isGenerating={isSaving}
        onClose={() => setShowAiModal(false)}
        onGenerate={handleStartAiAssistance}
      />
    </>
  );
}