import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { NextResponse } from "next/server";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { processJournalMedia } from "@/lib/ai/media-processing";
import { downloadJournalMedia } from "@/lib/storage/journal-media";

const requestSchema = z.object({
  journalId: z.string().uuid(),
  regenerationOf: z.string().uuid().nullable().optional().default(null),
});

const MAX_ATTEMPTS_PER_MODEL = 1;
const REFLECTION_TIMEOUT_MS = 30_000;

const FRAGMENT_COLUMNS = `
  id,
  sequence_no,
  kind,
  original_text,
  media_path,
  media_mime_type,
  transcription,
  ai_original_transcription,
  ai_image_description,
  ai_media_processed_at,
  ai_media_model
`;

function wait(milliseconds: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function getErrorText(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  try {
    return JSON.stringify(error);
  } catch {
    return "Unknown Gemini error";
  }
}

function isRetryableGeminiError(error: unknown) {
  const status = (error as { status?: number } | null)?.status;
  const errorText = getErrorText(error).toUpperCase();

  return (
    status === 429 ||
    status === 503 ||
    status === 504 ||
    (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) ||
    errorText.includes('"CODE":429') ||
    errorText.includes('"CODE":503') ||
    errorText.includes("RESOURCE_EXHAUSTED") ||
    errorText.includes("UNAVAILABLE") ||
    errorText.includes("HIGH DEMAND") ||
    errorText.includes("TIMED OUT") ||
    errorText.includes("TIMEOUT")
  );
}

async function generateWithRetry({
  ai,
  model,
  prompt,
  sourceContent,
}: {
  ai: GoogleGenAI;
  model: string;
  prompt: string;
  sourceContent: string;
}) {
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_MODEL; attempt += 1) {
    const started = Date.now();
    try {
      const result = await ai.models.generateContent({
        model,
        contents: sourceContent,
        config: {
          httpOptions: { timeout: REFLECTION_TIMEOUT_MS },
          abortSignal: AbortSignal.timeout(REFLECTION_TIMEOUT_MS),
          systemInstruction: prompt,
          maxOutputTokens: 1600,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      const assistance = result.text?.trim();

      if (!assistance) {
        throw new Error("Gemini returned an empty response.");
      }

      if (result.candidates?.[0]?.finishReason === "MAX_TOKENS") {
        throw new Error("Gemini returned an incomplete reflection.");
      }

      return assistance;
    } catch (error) {
      lastError = error;

      if (!isRetryableGeminiError(error)) {
        throw error;
      }

      if (attempt < MAX_ATTEMPTS_PER_MODEL) {
        const exponentialDelay = 1000 * 2 ** (attempt - 1);
        const jitter = Math.floor(Math.random() * 500);

        await wait(exponentialDelay + jitter);
      }
    } finally {
      console.info("Journal reflection attempt elapsed", {
        model,
        attempt,
        ms: Date.now() - started,
      });
    }
  }

  throw lastError;
}

// Match PostgreSQL btrim behaviour for snapshot validation.
function trimDatabaseText(value: string | null) {
  return (value ?? "").replace(/^ +| +$/g, "");
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    // Authenticate participant
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json(
        { error: "You must be logged in to use AI assistance." },
        { status: 401 },
      );
    }

    // Check administrator-controlled AI availability
    const { data: canUseAi, error: accessError } = await supabase.rpc("can_use_ai");

    if (accessError) {
      console.error("AI access check failed.");

      return NextResponse.json({ error: "Unable to verify AI availability." }, { status: 500 });
    }

    if (canUseAi !== true) {
      return NextResponse.json(
        {
          error: "AI assistance is currently disabled by the administrator.",
        },
        { status: 403 },
      );
    }

    // Validate request
    const requestBody: unknown = await request.json().catch(() => null);

    const parsedRequest = requestSchema.safeParse(requestBody);

    if (!parsedRequest.success) {
      return NextResponse.json({ error: "Invalid journal request." }, { status: 400 });
    }

    const { journalId, regenerationOf } = parsedRequest.data;

    // Verify ownership and journal status
    const { data: journal, error: journalError } = await supabase
      .from("journal_entries")
      .select("id, title, mode, status")
      .eq("id", journalId)
      .eq("user_id", user.id)
      .eq("mode", "ai_assisted")
      .eq("status", "draft")
      .is("deleted_at", null)
      .single();

    if (journalError || !journal) {
      return NextResponse.json(
        { error: "An AI-assisted journal draft was not found." },
        { status: 404 },
      );
    }

    // Verify regeneration before processing media
    const { data: latestInteraction, error: latestError } = await supabase
      .from("ai_interactions")
      .select("id, decision, invalidated_at")
      .eq("journal_id", journalId)
      .eq("user_id", user.id)
      .order("suggestion_position", {
        ascending: false,
        nullsFirst: false,
      })
      .order("requested_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestError) {
      return NextResponse.json(
        { error: "Unable to verify AI suggestion history." },
        { status: 500 },
      );
    }

    if (!latestInteraction && regenerationOf !== null) {
      return NextResponse.json(
        { error: "Invalid initial AI suggestion request." },
        { status: 409 },
      );
    }

    if (
      latestInteraction &&
      (regenerationOf !== latestInteraction.id ||
        (latestInteraction.decision !== "rejected" && !latestInteraction.invalidated_at))
    ) {
      return NextResponse.json(
        {
          error: "Please review the latest AI suggestion before generating another.",
        },
        { status: 409 },
      );
    }

    // Verify Gemini configuration
    const apiKey = process.env.GEMINI_API_KEY;
    const primaryModel = process.env.GEMINI_MODEL;
    const fallbackModel = process.env.GEMINI_FALLBACK_MODEL;

    if (!apiKey || !primaryModel || !fallbackModel) {
      console.error("Gemini server configuration is missing.");

      return NextResponse.json(
        { error: "AI assistance is not configured on the server." },
        { status: 503 },
      );
    }

    const admin = createAdminClient();

    // Load the exact multimedia prompt version
    const { data: promptVersion, error: promptError } = await admin
      .from("ai_prompt_versions")
      .select("id, name, version, template")
      .eq("name", "journal_first_person_reflection")
      .eq("version", 2)
      .single();

    if (promptError || !promptVersion?.template) {
      console.error("Multimedia prompt version is unavailable.");

      return NextResponse.json({ error: "AI journal prompt is unavailable." }, { status: 500 });
    }

    // Retrieve active saved fragments
    const loadFragments = async () => {
      return supabase
        .from("journal_fragments")
        .select(FRAGMENT_COLUMNS)
        .eq("journal_id", journalId)
        .eq("user_id", user.id)
        .is("deleted_at", null)
        .order("sequence_no", { ascending: true });
    };

    const { data: initialFragments, error: fragmentsError } = await loadFragments();

    if (fragmentsError) {
      console.error("Unable to load journal fragments.");

      return NextResponse.json({ error: "Unable to load journal fragments." }, { status: 500 });
    }

    if (!initialFragments?.length) {
      return NextResponse.json(
        {
          error: "Please save at least one journal fragment before using AI.",
        },
        { status: 400 },
      );
    }

    // Process at most two uncached media fragments concurrently.
    const mediaStarted = Date.now();
    const pendingMedia = initialFragments.filter(
      (fragment) =>
        (fragment.kind === "image" || fragment.kind === "audio") && !fragment.ai_media_processed_at,
    );
    console.info("Journal media queue", { pending: pendingMedia.length });

    for (let offset = 0; offset < pendingMedia.length; offset += 2) {
      const batch = pendingMedia.slice(offset, offset + 2);
      const results = await Promise.allSettled(
        batch.map(async (fragment) => {
          const started = Date.now();
          try {
            if (!fragment.media_path || !fragment.media_mime_type) {
              throw new Error("Missing media information.");
            }
            if (fragment.kind !== "image" && fragment.kind !== "audio") {
              throw new Error("Unsupported media kind.");
            }
            const mediaData = await downloadJournalMedia({
              userId: user.id,
              journalId,
              mediaPath: fragment.media_path,
            });
            const processedMedia = await processJournalMedia({
              kind: fragment.kind,
              mimeType: fragment.media_mime_type,
              data: mediaData,
            });
            const { data: savedFragmentId, error: saveError } = await admin.rpc(
              "save_ai_media_analysis",
              {
                p_user_id: user.id,
                p_journal_id: journalId,
                p_fragment_id: fragment.id,
                p_media_path: fragment.media_path,
                p_analysis: processedMedia.analysis,
                p_model: processedMedia.model,
              },
            );
            if (saveError || !savedFragmentId) {
              throw new Error("Unable to save media analysis.");
            }
          } finally {
            console.info("Journal media elapsed", {
              kind: fragment.kind,
              sequence: fragment.sequence_no,
              ms: Date.now() - started,
            });
          }
        }),
      );
      const failedIndex = results.findIndex((result) => result.status === "rejected");
      const failed = batch[failedIndex];
      if (failed) {
        return NextResponse.json(
          {
            error: `Unable to process ${failed.kind} fragment ${failed.sequence_no}. Your original media is still saved. Please try again.`,
          },
          { status: 422 },
        );
      }
    }
    console.info("Journal media stage elapsed", { ms: Date.now() - mediaStarted });

    // Reload authoritative fragments after media processing
    const { data: fragments, error: reloadError } = await loadFragments();

    if (reloadError || !fragments?.length) {
      return NextResponse.json(
        { error: "Unable to reload processed journal fragments." },
        { status: 500 },
      );
    }

    // Keep participant-written content separate from AI analysis
    const originalContent =
      fragments
        .map((fragment) => trimDatabaseText(fragment.original_text))
        .filter(Boolean)
        .join("\n\n") || null;

    if (originalContent && originalContent.length > 12000) {
      return NextResponse.json(
        {
          error: "Original journal writing cannot exceed 12,000 characters.",
        },
        { status: 400 },
      );
    }

    // Build the exact research snapshot
    const snapshotFragments = fragments.map((fragment) => ({
      fragment_id: fragment.id,
      sequence_no: fragment.sequence_no,
      kind: fragment.kind,
      original_text: fragment.original_text,
      media_path: fragment.media_path,
      media_mime_type: fragment.media_mime_type,
      transcription: fragment.transcription,
      ai_original_transcription: fragment.ai_original_transcription,
      ai_image_description: fragment.ai_image_description,
      ai_media_processed_at: fragment.ai_media_processed_at,
      ai_media_model: fragment.ai_media_model,
    }));

    // Combine all fragment types in chronological order
    const reflectionFragments: {
      sequence_no: number;
      kind: string;
      content: string;
    }[] = [];

    for (const fragment of fragments) {
      let content = "";

      if (fragment.kind === "text") {
        content = fragment.original_text?.trim() ?? "";
      } else if (fragment.kind === "image") {
        content = fragment.ai_image_description?.trim() ?? "";
      } else if (fragment.kind === "audio") {
        content = fragment.transcription?.trim() ?? "";
      } else {
        return NextResponse.json({ error: "Unsupported journal fragment type." }, { status: 422 });
      }

      if (fragment.kind !== "text" && (!fragment.ai_media_processed_at || !content)) {
        return NextResponse.json(
          {
            error: "A media fragment has not been processed successfully. Please try again.",
          },
          { status: 409 },
        );
      }

      if (content) {
        reflectionFragments.push({
          sequence_no: fragment.sequence_no,
          kind: fragment.kind,
          content,
        });
      }
    }

    if (reflectionFragments.length === 0) {
      return NextResponse.json({ error: "No usable journal content was found." }, { status: 400 });
    }

    const sourceContent = JSON.stringify(
      {
        title: journal.title || "Untitled",
        fragments: reflectionFragments,
      },
      null,
      2,
    );

    const ai = new GoogleGenAI({ apiKey });

    const models = [...new Set([primaryModel, fallbackModel])];

    let assistance = "";
    let usedModel = "";

    // Generate the final first-person reflection
    for (const model of models) {
      try {
        assistance = await generateWithRetry({
          ai,
          model,
          prompt: promptVersion.template,
          sourceContent,
        });

        usedModel = model;
        break;
      } catch (error) {
        console.warn("Journal reflection generation failed:", model);

        if (!isRetryableGeminiError(error)) {
          throw error;
        }
      }
    }

    if (!assistance || !usedModel) {
      return NextResponse.json(
        {
          error:
            "AI assistance is temporarily busy. Your journal is still here. Please try again in a few minutes.",
        },
        {
          status: 503,
          headers: {
            "Retry-After": "60",
          },
        },
      );
    }

    // Preserve the complete generation context for research
    const inputSnapshot = {
      journal_id: journalId,
      title: journal.title || "Untitled",
      user_original_content: originalContent,
      fragments: snapshotFragments,
      reflection_input: reflectionFragments,
      generation_input: sourceContent,
      prompt_name: promptVersion.name,
      prompt_version: promptVersion.version,
      prompt_version_id: promptVersion.id,
      prompt_template: promptVersion.template,
      regeneration_of: regenerationOf,
      requested_model: primaryModel,
      used_model: usedModel,
    };

    // Record suggestion through the secure server-only function
    const recordStarted = Date.now();
    const { data: interactionId, error: recordError } = await admin.rpc(
      "record_ai_multimodal_suggestion",
      {
        p_user_id: user.id,
        p_journal_id: journalId,
        p_generated_content: assistance,
        p_model_provider: "google",
        p_model_name: usedModel,
        p_input_snapshot: inputSnapshot,
        p_regeneration_of: regenerationOf,
      },
    );

    console.info("Journal recording elapsed", { ms: Date.now() - recordStarted });
    if (recordError || !interactionId) {
      console.error("Unable to record multimedia AI suggestion:", {
        code: recordError?.code ?? null,
        message: recordError?.code === "P0001" ? recordError.message : "Database recording failed.",
      });
      return NextResponse.json(
        {
          error:
            "The AI reflection was generated but could not be recorded securely. Please try again.",
        },
        { status: 500 },
      );
    }

    return NextResponse.json({
      assistance,
      interactionId,
      model: usedModel,
    });
  } catch {
    console.error("Journal AI request failed.");

    return NextResponse.json(
      {
        error:
          "AI assistance could not be generated. Your original journal fragments are still saved.",
      },
      { status: 500 },
    );
  }
}
