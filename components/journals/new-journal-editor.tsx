
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import {
  createEmptyJournalDraft,
  finishTraditionalJournal,
  saveJournalDraftFragments,
  finishAiAssistedJournal,
} from "@/app/(app)/journals/new/actions";

import { FinishJournalModal } from "@/components/ui/finish-journal-modal";
import { StartAiModal } from "@/components/journals/start-ai-modal";
import { AiJournalAssistant } from "@/components/journals/ai-journal-assistant";
import { TraditionalFinalEditor } from "@/components/journals/traditional-final-editor";
import { MediaFragmentEditor } from "@/components/journals/media-fragment-editor";
import { createClient } from "@/lib/supabase/client";
import Image from "next/image";
import { Badge, Card } from "@/components/ui/stage2";

type NewJournalEditorProps = {
  aiEnabled: boolean;
};

type JournalMode = "traditional" | "ai_assisted";

type Fragment = {
  id: string;
  databaseId: string | null;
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
      databaseId: null,
      text: "",
    },
  ]);

  const [journalId, setJournalId] = useState<string | null>(null);

  const journalIdRef = useRef<string | null>(null);
  const [media, setMedia] = useState<{ id: string; kind: "image" | "audio"; url: string | null; sequenceNo: number }[]>([]);
  const [mediaBusy, setMediaBusy] = useState(false);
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

  const fragmentsLocked = journalMode === "ai_assisted" || aiDecisionRecorded;

  const showTraditionalFinalEditor =
    !aiEnabled &&
    journalMode === "traditional" &&
    journalId !== null &&
    !hasUnsavedChanges && !mediaBusy && !isSaving &&
    (savedOriginalContent.length > 0 || media.length > 0);

  function clearMessages() {
    setSaveMessage("");
    setSaveError("");
  }

  function resetJournalEditor() {
    setTitle("");

    setFragments([
      {
        id: crypto.randomUUID(),
        databaseId: null,
        text: "",
      },
    ]);

    setJournalId(null);
    journalIdRef.current = null;
    setMedia([]);
    setJournalMode("traditional");
    setAiDecisionRecorded(false);
    setSavedOriginalContent("");
    setSavedRevision(0);
    setHasUnsavedChanges(false);
    setSaveMessage("");
    setSaveError("");
  }

  function validateContent(allowEmpty = false) {
    const hasEmptySavedFragment = fragments.some(
      (fragment) =>
        fragment.databaseId !== null &&
        !fragment.text.trim()
    );

    if (hasEmptySavedFragment) {
      setSaveError(
        "An existing saved fragment cannot be empty."
      );
      return false;
    }

    if (!combinedContent.trim() && media.length === 0 && !allowEmpty) {
      setSaveError(
        "Add text, a photo, or an audio fragment before saving."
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

  function getFragmentInputs(submittedFragments: Fragment[]) {
    return submittedFragments.map((fragment) => ({
      id: fragment.databaseId,
      text: fragment.text,
    }));
  }

  function applySavedFragmentIds(
    submittedFragments: Fragment[],
    fragmentIds: string[]
  ) {
    const nonEmptyFragments = submittedFragments.filter(
      (fragment) => fragment.text.trim().length > 0
    );

    if (nonEmptyFragments.length !== fragmentIds.length) {
      throw new Error(
        "The returned fragment count does not match the saved fragments."
      );
    }

    const databaseIdsByLocalId = new Map<string, string>();

    nonEmptyFragments.forEach((fragment, index) => {
      const databaseId = fragmentIds[index];

      if (!databaseId) {
        throw new Error("Missing database fragment ID.");
      }

      databaseIdsByLocalId.set(
        fragment.id,
        databaseId
      );
    });

    setFragments((previous) =>
      previous.map((fragment) => {
        const databaseId = databaseIdsByLocalId.get(
          fragment.id
        );

        if (!databaseId) {
          return fragment;
        }

        return {
          ...fragment,
          databaseId,
        };
      })
    );
  }

  async function ensureMediaJournalId(): Promise<string> {
    clearMessages();
    if (!validateContent(true)) throw new Error("Invalid journal content.");
    let id = journalIdRef.current;
    if (combinedContent || media.length > 0) {
      const result = await saveJournalDraftFragments({
        journalId: id, title, mode: "traditional",
        fragments: getFragmentInputs(fragments),
      });
      if (!result.success) { setSaveError(result.error); throw new Error(result.error); }
      id = result.journalId;
      applySavedFragmentIds(fragments, result.fragmentIds);
    } else if (!id) {
      const result = await createEmptyJournalDraft({ title });
      if (!result.success) { setSaveError(result.error); throw new Error(result.error); }
      id = result.journalId;
    }
    journalIdRef.current = id;
    setJournalId(id);
    setSavedOriginalContent(combinedContent);
    setHasUnsavedChanges(false);
    setSavedRevision((previous) => previous + 1);
    return id;
  }

  async function refreshMedia() {
    const id = journalIdRef.current;
    if (!id) return;
    const supabase = createClient();
    const { data, error } = await supabase.from("journal_fragments")
      .select("id, kind, media_path, sequence_no")
      .eq("journal_id", id).is("deleted_at", null)
      .in("kind", ["image", "audio"]).order("sequence_no");
    if (error) { setSaveError("Media saved, but preview could not be loaded. Open the saved draft to view it."); return; }
    const items = await Promise.all((data ?? []).map(async (item) => {
      const signed = item.media_path ? await supabase.storage.from("journal-media").createSignedUrl(item.media_path, 3600) : null;
      return { id: item.id, kind: item.kind as "image" | "audio", url: signed?.data?.signedUrl ?? null, sequenceNo: item.sequence_no };
    }));
    setMedia(items);
  }
  function handleFinishMediaOnly() {
    if (
      aiEnabled ||
      !journalId ||
      isSaving ||
      mediaBusy ||
      hasUnsavedChanges
    ) return;
    startSaving(async () => {
      try {
        const result = await finishTraditionalJournal({ journalId });
        if (!result.success) { setSaveError(result.error); return; }
        router.push(`/journals/${result.journalId}`);
        router.refresh();
      } catch { setSaveError("Unable to finish your journal."); }
    });
  }

  function handleSaveDraft() {
    if (fragmentsLocked || isSaving || mediaBusy) return;

    clearMessages();

    if (!validateContent()) return;

    const submittedFragments = fragments;

    startSaving(async () => {
      try {
        const result = await saveJournalDraftFragments({
          journalId,
          title,
          mode: journalMode,
          fragments: getFragmentInputs(submittedFragments),
        });

        if (!result.success) {
          setSaveError(result.error);
          return;
        }

        applySavedFragmentIds(
          submittedFragments,
          result.fragmentIds
        );

        journalIdRef.current = result.journalId;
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
    if (isSaving || fragmentsLocked || mediaBusy) return;

    clearMessages();

    if (!aiEnabled) {
      setSaveError(
        "AI assistance is currently disabled by the administrator."
      );
      return;
    }

    if (!validateContent()) return;

    // if (combinedContent.trim().length < 10) {
    //   setSaveError(
    //     "Write at least 10 characters before starting AI assistance."
    //   );
    //   return;
    // }
    // if (!validateContent()) return;

    const submittedFragments = fragments;

    startSaving(async () => {
      try {
        const result = await saveJournalDraftFragments({
          journalId,
          title,
          mode: "ai_assisted",
          fragments: getFragmentInputs(submittedFragments),
        });

        if (!result.success) {
          setSaveError(result.error);
          return;
        }

        applySavedFragmentIds(
          submittedFragments,
          result.fragmentIds
        );

        journalIdRef.current = result.journalId;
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
          disabled={fragmentsLocked || isSaving || mediaBusy}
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
                disabled={fragmentsLocked || isSaving || mediaBusy}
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
            disabled={fragmentsLocked || isSaving || mediaBusy}
            onClick={() => {
              setFragments((previous) => [
                ...previous,
                {
                  id: crypto.randomUUID(),
                  databaseId: null,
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

        {media.length > 0 && (
          <div className="mt-6 space-y-4">
            <h3 className="font-semibold">Saved media fragments</h3>
            {media.map((item) => (
              <div key={item.id} className="rounded-xl border p-4">
                {item.url ? item.kind === "image" ? (
                  <Image src={item.url} alt="Journal photo" width={600} height={400} unoptimized className="max-h-72 w-auto object-contain" />
                ) : <audio src={item.url} controls className="w-full" /> : <p>Media preview unavailable.</p>}
              </div>
            ))}
          </div>
        )}
        {!fragmentsLocked && (
          <fieldset disabled={isSaving} className="mt-6 min-w-0">
            <MediaFragmentEditor journalId={journalId} sequenceNo={1}
              ensureJournalId={ensureMediaJournalId}
              onMediaSaved={() => { void refreshMedia(); }}
              onBusyChange={setMediaBusy} />
          </fieldset>
        )}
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
            disabled={isSaving || fragmentsLocked || mediaBusy}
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
      {showTraditionalFinalEditor && journalId && savedOriginalContent && (
        <div className="mx-auto mt-6 max-w-3xl">
          <TraditionalFinalEditor
            key={`${journalId}-${savedRevision}`}
            journalId={journalId}
            originalContent={savedOriginalContent}
          />
        </div>
      )}

      {showTraditionalFinalEditor && journalId && !savedOriginalContent && media.length > 0 && (
        <Card className="mx-auto mt-6 max-w-3xl">
          <button type="button" onClick={() => setShowFinishModal(true)} className="rounded-full bg-primary px-5 py-3 font-semibold text-primary-foreground">Finish entry</button>
        </Card>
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
              Your original text, photos, and audio will be
              preserved separately. Gemini will analyse your
              photos, transcribe your audio, and combine your
              fragments into a first-person reflection for
              you to review, edit, accept, or reject.
            </p>

            <button
              type="button"
              onClick={() => {
                clearMessages();

                if (!validateContent()) return;

                setShowAiModal(true);
              }}
              disabled={isSaving || mediaBusy}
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
        onConfirm={journalMode === "traditional" ? handleFinishMediaOnly : handleFinishAiEntry}
        mode={journalMode}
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
