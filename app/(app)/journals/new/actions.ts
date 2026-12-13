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
