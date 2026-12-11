"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";

export type SettingsResult =
  | {
      success: true;
      message: string;
    }
  | {
      success: false;
      error: string;
    };

// Validate profile information
const profileSchema = z.object({
  displayName: z.string().trim().min(1).max(100),
});

// Validate reminder preferences
const reminderSchema = z.object({
  enabled: z.boolean(),

  reminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),

  timezone: z.string().trim().min(1).max(100),
});

// Update display name
export async function updateDisplayName(input: { displayName: string }): Promise<SettingsResult> {
  const { user } = await requireUser();

  const parsed = profileSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: "Display name must contain 1 to 100 characters.",
    };
  }

  const supabase = await createClient();

  // const { error } = await supabase
  //   .from("profiles")
  //   .update({
  //     display_name: parsed.data.displayName,
  //     updated_at: new Date().toISOString(),
  //   })
  //   .eq("id", user.id);

  const { data, error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.displayName,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id)
    .select("id, display_name")
    .single();

  if (error || !data) {
    console.error("Profile update failed:", error?.message ?? "No updated profile returned");

    return {
      success: false,
      error: "Your display name could not be saved.",
    };
  }

  revalidatePath("/settings");
  revalidatePath("/dashboard");

  return {
    success: true,
    message: "Display name updated successfully.",
  };
}

// Update daily reminder preferences
export async function updateReminderSettings(input: {
  enabled: boolean;
  reminderTime: string;
  timezone: string;
}): Promise<SettingsResult> {
  const { user } = await requireUser();

  const parsed = reminderSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: "Invalid reminder settings.",
    };
  }

  // Verify that the time zone is supported.
  try {
    new Intl.DateTimeFormat("en-US", {
      timeZone: parsed.data.timezone,
    });
  } catch {
    return {
      success: false,
      error: "Please select a valid time zone.",
    };
  }

  const supabase = await createClient();

  const { error } = await supabase.from("user_settings").upsert(
    {
      user_id: user.id,
      daily_reminder_enabled: parsed.data.enabled,
      reminder_time: parsed.data.reminderTime,
      timezone: parsed.data.timezone,
      updated_at: new Date().toISOString(),
    },
    {
      onConflict: "user_id",
    },
  );

  if (error) {
    console.error("Unable to update reminder settings:", error.message);

    return {
      success: false,
      error: "Unable to save reminder preferences.",
    };
  }

  revalidatePath("/settings");

  return {
    success: true,
    message: "Reminder preferences saved successfully.",
  };
}
