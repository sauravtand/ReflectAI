"use client";

import { createClient } from "@/lib/supabase/client";

type MediaType = "image" | "audio";

type UploadResult =
  | {
      success: true;
      fragmentId: string;
    }
  | {
      success: false;
      error: string;
    };

const MAX_FILE_SIZE = 20 * 1024 * 1024;

const ALLOWED_MIME_TYPES: Record<MediaType, string[]> = {
  image: ["image/jpeg", "image/png", "image/webp"],
  audio: ["audio/webm", "audio/mp4", "audio/mpeg", "audio/wav", "audio/ogg"],
};

const FILE_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "audio/webm": "webm",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/ogg": "ogg",
};

export async function uploadJournalMediaFragment(input: {
  journalId: string;
  file: File;
  type: MediaType;
  sequenceNo: number;
  transcription?: string;
}): Promise<UploadResult> {
  const { journalId, file, type, sequenceNo, transcription } = input;

  if (!file || file.size === 0) {
    return {
      success: false,
      error: "Please select a valid file.",
    };
  }

  if (file.size > MAX_FILE_SIZE) {
    return {
      success: false,
      error: "File size cannot exceed 20 MB.",
    };
  }

  if (!ALLOWED_MIME_TYPES[type].includes(file.type)) {
    return {
      success: false,
      error: "Unsupported file format.",
    };
  }

  if (!Number.isInteger(sequenceNo) || sequenceNo < 1) {
    return {
      success: false,
      error: "Invalid fragment sequence number.",
    };
  }

  const supabase = createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      success: false,
      error: "Please log in before uploading media.",
    };
  }

  // Verify that the journal belongs to the user.
  const { data: journal, error: journalError } = await supabase
    .from("journal_entries")
    .select("id, status")
    .eq("id", journalId)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .single();

  if (journalError || !journal) {
    return {
      success: false,
      error: "Journal not found.",
    };
  }

  if (journal.status !== "draft") {
    return {
      success: false,
      error: "Media can only be added to draft journals.",
    };
  }

  // Prevent uploads after AI assistance has started.
  const { data: aiInteraction, error: aiError } = await supabase
    .from("ai_interactions")
    .select("id")
    .eq("journal_id", journalId)
    .limit(1)
    .maybeSingle();

  if (aiError) {
    return {
      success: false,
      error: "Unable to verify journal editing permissions.",
    };
  }

  if (aiInteraction) {
    return {
      success: false,
      error: "Fragments cannot be added after AI assistance has started.",
    };
  }

  const extension = FILE_EXTENSIONS[file.type];

  const fileName = `${crypto.randomUUID()}.${extension}`;

  const mediaPath = `${user.id}/${journalId}/${fileName}`;

  // Upload to private Supabase Storage.
  const { error: uploadError } = await supabase.storage
    .from("journal-media")
    .upload(mediaPath, file, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    console.error("Media upload failed:", uploadError.message);

    return {
      success: false,
      error: "Unable to upload your media. Please try again.",
    };
  }

  // Save the media fragment reference.
  const { data: fragmentId, error: fragmentError } = await supabase.rpc(
    "add_journal_media_fragment",
    {
      p_journal_id: journalId,
      p_kind: type,
      p_media_path: mediaPath,
      p_media_mime_type: file.type,
      p_sequence_no: sequenceNo,
      p_transcription: transcription ?? null,
    },
  );

  if (fragmentError || !fragmentId) {
    console.error(
      "Unable to save media fragment:",
      fragmentError?.message ?? "No fragment ID returned",
    );

    // Clean up the uploaded file if fragment saving failed.
    const { error: cleanupError } = await supabase.storage
      .from("journal-media")
      .remove([mediaPath]);

    if (cleanupError) {
      console.error("Unable to clean up uploaded media:", cleanupError.message);
    }

    return {
      success: false,
      error: "The media fragment could not be saved. Please try again.",
    };
  }

  return {
    success: true,
    fragmentId,
  };
}
