import "server-only";

import { createClient } from "@/lib/supabase/server";

type DownloadJournalMediaInput = {
  userId: string;
  journalId: string;
  mediaPath: string;
};

const MAX_MEDIA_BYTES = 14 * 1024 * 1024;

export async function downloadJournalMedia({
  userId,
  journalId,
  mediaPath,
}: DownloadJournalMediaInput): Promise<Buffer> {
  const expectedPrefix = `${userId}/${journalId}/`;

  if (
    !mediaPath.startsWith(expectedPrefix) ||
    mediaPath.includes("..") ||
    mediaPath.includes("\\")
  ) {
    throw new Error("Invalid journal media path.");
  }

  const supabase = await createClient();

  const { data, error } = await supabase.storage.from("journal-media").download(mediaPath);

  if (error || !data) {
    throw new Error("Unable to retrieve journal media.");
  }

  if (data.size === 0) {
    throw new Error("The media file is empty.");
  }

  if (data.size > MAX_MEDIA_BYTES) {
    throw new Error("The media file exceeds the AI processing size limit.");
  }

  return Buffer.from(await data.arrayBuffer());
}
