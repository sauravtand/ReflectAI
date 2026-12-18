"use server";

import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";

const journalInputSchema = z.object({
  title: z.string().trim().max(240),
  content: z.string().trim().min(1).max(12000),
  mode: z.enum(["traditional", "ai_assisted"]),
});

const updateJournalSchema = journalInputSchema.extend({
  journalId: z.string().uuid(),
});

export type JournalFragmentInput = {
  sequenceNo: number;
  text: string;
};

export type SaveJournalResult =
  | {
      success: true;
      journalId: string;
    }
  | {
      success: false;
      error: string;
    };

export async function createJournalDraft(
  input: z.infer<typeof journalInputSchema>,
): Promise<SaveJournalResult> {
  await requireUser();

  const parsedInput = journalInputSchema.safeParse(input);

  if (!parsedInput.success) {
    return {
      success: false,
      error:
        "Enter journal content between 1 and 12,000 characters. The title can contain up to 240 characters.",
    };
  }

  const supabase = await createClient();

  const { data: journalId, error } = await supabase.rpc("create_journal_draft", {
    p_title: parsedInput.data.title,
    p_original_content: parsedInput.data.content,
    p_mode: parsedInput.data.mode,
  });

  if (error || !journalId) {
    console.error("Unable to create journal draft:", error?.message ?? "No journal ID returned");

    return {
      success: false,
      error: error?.message ?? "The journal could not be saved. Please try again.",
    };
  }

  return {
    success: true,
    journalId,
  };
}

export async function updateJournalDraft(
  input: z.infer<typeof updateJournalSchema>,
): Promise<SaveJournalResult> {
  await requireUser();

  const parsedInput = updateJournalSchema.safeParse(input);

  if (!parsedInput.success) {
    return {
      success: false,
      error: "The journal draft is invalid. Enter content between 1 and 12,000 characters.",
    };
  }

  const supabase = await createClient();

  const { data: journalId, error } = await supabase.rpc("update_journal_draft", {
    p_journal_id: parsedInput.data.journalId,
    p_title: parsedInput.data.title,
    p_content: parsedInput.data.content,
    p_mode: parsedInput.data.mode,
  });

  if (error || !journalId) {
    console.error("Unable to update journal draft:", error?.message ?? "No journal ID returned");

    return {
      success: false,
      error: error?.message ?? "The journal draft could not be updated. Please try again.",
    };
  }

  return {
    success: true,
    journalId,
  };
}

export async function saveJournalDraftFragments(input: {
  journalId: string | null;
  title: string;
  mode: "traditional" | "ai_assisted";
  fragments: {
    id: string | null;
    text: string;
  }[];
}): Promise<
  | {
      success: true;
      journalId: string;
      fragmentIds: string[];
    }
  | {
      success: false;
      error: string;
    }
> {
  await requireUser();

  const schema = z.object({
    journalId: z.string().uuid().nullable(),
    title: z.string().trim().max(240),
    mode: z.enum(["traditional", "ai_assisted"]),
    fragments: z.array(
      z.object({
        id: z.string().uuid().nullable(),
        text: z.string().trim().max(12000),
      }),
    ),
  });

  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: "Invalid journal title or fragments.",
    };
  }

  const supabase = await createClient();

  const { data, error } = await supabase.rpc("save_journal_draft_fragments", {
    p_journal_id: parsed.data.journalId,
    p_title: parsed.data.title,
    p_mode: parsed.data.mode,
    p_fragments: parsed.data.fragments,
  });

  if (error || !data) {
    console.error("Unable to save journal fragments:", error?.message ?? "No save result returned");

    return {
      success: false,
      error: error?.message ?? "Unable to save your journal.",
    };
  }

  const resultSchema = z.object({
    journalId: z.string().uuid(),
    fragmentIds: z.array(z.string().uuid()),
  });

  const result = resultSchema.safeParse(data);

  const expectedFragmentCount = parsed.data.fragments.filter(
    (fragment) => fragment.text.length > 0,
  ).length;

  if (!result.success || result.data.fragmentIds.length !== expectedFragmentCount) {
    console.error("Unexpected journal save response:", data);

    return {
      success: false,
      error:
        "The database returned an unexpected save result. Please check your journal before saving again.",
    };
  }

  return {
    success: true,
    journalId: result.data.journalId,
    fragmentIds: result.data.fragmentIds,
  };
}

export async function saveJournalDraft(input: {
  journalId: string | null;
  title: string;
  content: string;
  mode: "traditional" | "ai_assisted";
  fragments?: JournalFragmentInput[];
}): Promise<SaveJournalResult> {
  const result = input.journalId
    ? await updateJournalDraft({
        journalId: input.journalId,
        title: input.title,
        content: input.content,
        mode: input.mode,
      })
    : await createJournalDraft({
        title: input.title,
        content: input.content,
        mode: input.mode,
      });

  if (!result.success) {
    return result;
  }

  if (input.fragments && input.fragments.length > 0) {
    const supabase = await createClient();

    for (const fragment of input.fragments) {
      if (!fragment.text.trim()) {
        continue;
      }

      // await supabase.rpc("add_journal_fragment", {
      //   p_journal_id: result.journalId,
      //   p_text: fragment.text,
      //   p_sequence_no: fragment.sequenceNo,
      // });

      const { error: fragmentError } = await supabase.rpc("add_journal_fragment", {
        p_journal_id: result.journalId,
        p_text: fragment.text,
        p_sequence_no: fragment.sequenceNo,
      });

      if (fragmentError) {
        console.error("Unable to save fragment:", fragmentError.message);

        return {
          success: false,
          error:
            "The journal was created or updated, but some fragments could not be saved. Please check your journal before continuing.",
        };
      }
    }
  }

  return result;
}

export async function addFragmentToExistingJournal(input: {
  journalId: string;
  text: string;
}): Promise<SaveJournalResult> {
  const { user } = await requireUser();

  const schema = z.object({
    journalId: z.string().uuid(),
    text: z.string().trim().min(1).max(12000),
  });

  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: "Please enter a valid journal fragment.",
    };
  }

  const supabase = await createClient();

  // Check that this journal belongs to the logged-in user
  const { data: journal, error: journalError } = await supabase
    .from("journal_entries")
    .select("id, status")
    .eq("id", parsed.data.journalId)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .single();

  if (journalError || !journal) {
    return {
      success: false,
      error: "Journal not found.",
    };
  }

  // Only allow adding fragments to draft journals
  if (journal.status !== "draft") {
    return {
      success: false,
      error: "You cannot add fragments to a finished journal.",
    };
  }

  // Find the latest fragment number
  const { data: latestFragment, error: latestError } = await supabase
    .from("journal_fragments")
    .select("sequence_no")
    .eq("journal_id", parsed.data.journalId)
    .eq("user_id", user.id)
    .order("sequence_no", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestError) {
    return {
      success: false,
      error: "Unable to determine the next fragment number.",
    };
  }

  const nextSequenceNo = (latestFragment?.sequence_no ?? 0) + 1;

  // Save the new fragment
  const { error: fragmentError } = await supabase.rpc("add_journal_fragment", {
    p_journal_id: parsed.data.journalId,
    p_text: parsed.data.text,
    p_sequence_no: nextSequenceNo,
  });

  if (fragmentError) {
    console.error("Unable to add journal fragment:", fragmentError.message);

    return {
      success: false,
      error: "Unable to save fragment. Please try again.",
    };
  }

  return {
    success: true,
    journalId: parsed.data.journalId,
  };
}

export async function finishTraditionalJournal(input: {
  journalId: string;
}): Promise<SaveJournalResult> {
  const { user } = await requireUser();

  const schema = z.object({
    journalId: z.string().uuid(),
  });

  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: "Invalid journal ID.",
    };
  }

  const supabase = await createClient();

  // Verify that the journal belongs to the logged-in user
  const { data: journal, error: journalError } = await supabase
    .from("journal_entries")
    .select("id, mode, status")
    .eq("id", parsed.data.journalId)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .single();

  if (journalError || !journal) {
    return {
      success: false,
      error: "Journal not found.",
    };
  }

  // Only traditional journals can use this action
  if (journal.mode !== "traditional") {
    return {
      success: false,
      error: "This action is only for normal journals.",
    };
  }

  // Only draft journals can be finished
  if (journal.status !== "draft") {
    return {
      success: false,
      error: "This journal has already been finished.",
    };
  }

  // Call the Supabase database function
  const { data: journalId, error } = await supabase.rpc("finish_traditional_journal", {
    p_journal_id: parsed.data.journalId,
  });

  if (error || !journalId) {
    console.error("Unable to finish journal:", error?.message ?? "No journal ID returned");

    return {
      success: false,
      error: error?.message ?? "Unable to finish journal.",
    };
  }

  return {
    success: true,
    journalId,
  };
}

export async function finishAiAssistedJournal(input: {
  journalId: string;
}): Promise<SaveJournalResult> {
  const { user } = await requireUser();

  const schema = z.object({
    journalId: z.string().uuid(),
  });

  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: "Invalid journal ID.",
    };
  }

  const supabase = await createClient();

  // Verify journal ownership and status
  const { data: journal, error: journalError } = await supabase
    .from("journal_entries")
    .select("id, mode, status")
    .eq("id", parsed.data.journalId)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .single();

  if (journalError || !journal) {
    return {
      success: false,
      error: "Journal not found.",
    };
  }

  if (journal.mode !== "ai_assisted") {
    return {
      success: false,
      error: "This action is only for AI-assisted journals.",
    };
  }

  if (journal.status !== "draft") {
    return {
      success: false,
      error: "This journal has already been completed.",
    };
  }

  // Complete the AI-assisted journal
  const { data: journalId, error } = await supabase.rpc("finish_ai_assisted_journal", {
    p_journal_id: parsed.data.journalId,
  });

  if (error || !journalId) {
    console.error(
      "Unable to finish AI-assisted journal:",
      error?.message ?? "No journal ID returned",
    );

    return {
      success: false,
      error: error?.message ?? "Unable to finish AI-assisted journal.",
    };
  }

  return {
    success: true,
    journalId,
  };
}

export async function finishTraditionalJournalEdited(input: {
  journalId: string;
  finalContent: string;
}): Promise<SaveJournalResult> {
  const { user } = await requireUser();

  const schema = z.object({
    journalId: z.string().uuid(),
    finalContent: z.string().trim().min(1).max(12000),
  });

  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: "Please write a final journal between 1 and 12,000 characters.",
    };
  }

  const supabase = await createClient();

  // Verify journal ownership
  const { data: journal, error: journalError } = await supabase
    .from("journal_entries")
    .select("id, mode, status")
    .eq("id", parsed.data.journalId)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .single();

  if (journalError || !journal) {
    return {
      success: false,
      error: "Journal not found.",
    };
  }

  // Only normal draft journals can use this action
  if (journal.mode !== "traditional") {
    return {
      success: false,
      error: "This action is only for normal journals.",
    };
  }

  if (journal.status !== "draft") {
    return {
      success: false,
      error: "This journal has already been completed.",
    };
  }

  // Save the manually edited final journal
  const { data: journalId, error } = await supabase.rpc("finish_traditional_journal_edited", {
    p_journal_id: parsed.data.journalId,
    p_final_content: parsed.data.finalContent,
  });

  if (error || !journalId) {
    console.error(
      "Unable to finish traditional journal:",
      error?.message ?? "No journal ID returned",
    );

    return {
      success: false,
      error: error?.message ?? "Unable to finish your journal. Please try again.",
    };
  }

  return {
    success: true,
    journalId,
  };
}

export async function getTraditionalJournalFragments(input: {
  journalId: string;
}): Promise<{ success: true; content: string } | { success: false; error: string }> {
  const { user } = await requireUser();

  const schema = z.object({
    journalId: z.string().uuid(),
  });

  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    return { success: false, error: "Invalid journal ID." };
  }

  const supabase = await createClient();

  const { data: journal, error: journalError } = await supabase
    .from("journal_entries")
    .select("id, mode, status")
    .eq("id", parsed.data.journalId)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .single();

  if (journalError || !journal) {
    return { success: false, error: "Journal not found." };
  }

  if (journal.mode !== "traditional" || journal.status !== "draft") {
    return {
      success: false,
      error: "This journal is not an editable traditional draft.",
    };
  }

  const { data: fragments, error } = await supabase
    .from("journal_fragments")
    .select("original_text, sequence_no")
    .eq("journal_id", parsed.data.journalId)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .order("sequence_no", { ascending: true });

  if (error) {
    console.error("Unable to retrieve fragments:", error.message);

    return {
      success: false,
      error: "Unable to load your journal fragments.",
    };
  }

  const content = (fragments ?? [])
    .map((fragment) => fragment.original_text?.trim())
    .filter((text): text is string => Boolean(text))
    .join("\n\n");

  return {
    success: true,
    content,
  };
}

export async function deleteJournalMediaFragment(input: {
  journalId: string;
  fragmentId: string;
}): Promise<
  | {
      success: true;
      journalId: string;
      fragmentId: string;
      invalidatedCount: number;
    }
  | {
      success: false;
      error: string;
      cleanupPending: boolean;
    }
> {
  const { user } = await requireUser();

  const schema = z.object({
    journalId: z.string().uuid(),
    fragmentId: z.string().uuid(),
  });

  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: "Invalid journal or media fragment ID.",
      cleanupPending: false,
    };
  }

  const { journalId, fragmentId } = parsed.data;

  const supabase = await createClient();

  // Retrieve the owned media fragment.
  const { data: fragment, error: fragmentError } = await supabase
    .from("journal_fragments")
    .select("id, kind, media_path, deleted_at")
    .eq("id", fragmentId)
    .eq("journal_id", journalId)
    .eq("user_id", user.id)
    .single();

  if (fragmentError || !fragment || !["image", "audio"].includes(fragment.kind)) {
    return {
      success: false,
      error: "Media fragment not found.",
      cleanupPending: false,
    };
  }

  let storagePath: string | null = fragment.media_path;
  let invalidatedCount = 0;

  // Mark the fragment as deleted and invalidate affected AI suggestions.
  // Already deleted fragments can proceed directly to storage cleanup.
  if (!fragment.deleted_at) {
    const { data, error } = await supabase.rpc("delete_journal_media_fragment", {
      p_journal_id: journalId,
      p_fragment_id: fragmentId,
    });

    if (error || !data) {
      console.error(
        "Unable to delete media fragment:",
        error?.message ?? "No deletion result returned",
      );

      return {
        success: false,
        error: error?.message ?? "Unable to delete the media fragment.",
        cleanupPending: false,
      };
    }

    const deletionSchema = z.object({
      fragment_id: z.string().uuid(),
      journal_id: z.string().uuid(),
      storage_bucket: z.literal("journal-media"),
      storage_path: z.string().min(1),
      storage_cleanup_required: z.boolean(),
      invalidated_count: z.number().int().nonnegative(),
    });

    const deletion = deletionSchema.safeParse(data);

    if (
      !deletion.success ||
      deletion.data.fragment_id !== fragmentId ||
      deletion.data.journal_id !== journalId
    ) {
      return {
        success: false,
        error: "Unexpected deletion response. Refresh your journal and retry storage cleanup.",
        cleanupPending: true,
      };
    }

    storagePath = deletion.data.storage_path;
    invalidatedCount = deletion.data.invalidated_count;
  }

  // Never remove a file outside the authenticated user's journal.
  const expectedPrefix = `${user.id}/${journalId}/`;

  if (
    !storagePath ||
    !storagePath.startsWith(expectedPrefix) ||
    storagePath.length <= expectedPrefix.length
  ) {
    return {
      success: false,
      error: "Invalid media storage path.",
      cleanupPending: true,
    };
  }

  // Remove the physical file through the Supabase Storage API.
  let storageError: string | null = null;

  try {
    const { error } = await supabase.storage.from("journal-media").remove([storagePath]);

    if (error) {
      storageError = error.message;

      console.error("Unable to remove journal media from storage:", error.message);
    }
  } catch (error) {
    storageError = error instanceof Error ? error.message : "Unexpected storage removal error.";
  }

  // Independently confirm whether the storage object still exists.
  const { data: confirmationData, error: confirmationError } = await supabase.rpc(
    "confirm_journal_media_storage_deletion",
    {
      p_journal_id: journalId,
      p_fragment_id: fragmentId,
      p_error: storageError,
    },
  );

  if (confirmationError || !confirmationData) {
    console.error(
      "Unable to confirm storage deletion:",
      confirmationError?.message ?? "No confirmation result returned",
    );

    return {
      success: false,
      error:
        "The media fragment was marked as deleted, but storage removal could not be confirmed. Please retry cleanup.",
      cleanupPending: true,
    };
  }

  const confirmationSchema = z.object({
    fragment_id: z.string().uuid(),
    journal_id: z.string().uuid(),
    storage_deleted: z.boolean(),
    storage_cleanup_required: z.boolean(),
    error: z.string().nullable(),
  });

  const confirmation = confirmationSchema.safeParse(confirmationData);

  if (
    !confirmation.success ||
    confirmation.data.fragment_id !== fragmentId ||
    confirmation.data.journal_id !== journalId
  ) {
    return {
      success: false,
      error: "Unexpected storage confirmation response. Please retry cleanup.",
      cleanupPending: true,
    };
  }

  if (!confirmation.data.storage_deleted || confirmation.data.storage_cleanup_required) {
    return {
      success: false,
      error:
        "The media fragment was removed from your journal, but storage cleanup is still pending. Please retry.",
      cleanupPending: true,
    };
  }

  return {
    success: true,
    journalId,
    fragmentId,
    invalidatedCount,
  };
}
export async function createEmptyJournalDraft(input: {
  title: string;
}): Promise<SaveJournalResult> {
  await requireUser();

  const schema = z.object({
    title: z.string().trim().max(240),
  });

  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: "Invalid journal title.",
    };
  }

  const supabase = await createClient();

  const { data, error } = await supabase.rpc("create_empty_journal_draft", {
    p_title: parsed.data.title,
    p_mode: "traditional",
  });

  const journalId = z.string().uuid().safeParse(data);

  if (error || !journalId.success) {
    return {
      success: false,
      error: error?.message ?? "Unable to create journal draft.",
    };
  }

  return {
    success: true,
    journalId: journalId.data,
  };
}

export async function startAiAssistanceForExistingJournal(input: {
  journalId: string;
}): Promise<SaveJournalResult> {
  const { user } = await requireUser();

  const parsed = z
    .object({
      journalId: z.string().uuid(),
    })
    .safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: "Invalid journal ID.",
    };
  }

  const supabase = await createClient();

  const { data: canUseAi, error: accessError } = await supabase.rpc("can_use_ai");

  if (accessError || canUseAi !== true) {
    return {
      success: false,
      error: "AI assistance is currently unavailable.",
    };
  }

  const { data: journal, error } = await supabase
    .from("journal_entries")
    .select("id, title, mode, status")
    .eq("id", parsed.data.journalId)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .single();

  if (error || !journal || journal.status !== "draft" || journal.mode !== "traditional") {
    return {
      success: false,
      error: "An editable normal journal was not found.",
    };
  }

  return saveJournalDraftFragments({
    journalId: journal.id,
    title: journal.title ?? "",
    mode: "ai_assisted",
    fragments: [],
  });
}