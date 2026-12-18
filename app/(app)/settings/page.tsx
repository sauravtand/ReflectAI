import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { SettingsForm } from "@/components/settings/settings-form";
import { PageHeader } from "@/components/ui/stage2";

async function SettingsContent() {
  await connection();

  const supabase = await createClient();

  // Get the authenticated user
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  // Load the user's profile
  const { data: profile, error: profileError } =
    await supabase
      .from("profiles")
      .select("display_name, role")
      .eq("id", user.id)
      .single();

  if (profileError || !profile) {
    throw new Error("Unable to load your profile.");
  }

  // Load saved reminder preferences
  const { data: settings, error: settingsError } =
    await supabase
      .from("user_settings")
      .select(
        "daily_reminder_enabled, reminder_time, timezone"
      )
      .eq("user_id", user.id)
      .maybeSingle();

  if (settingsError) {
    throw new Error("Unable to load reminder settings.");
  }

  // Default values if settings have not been created
  const reminderEnabled =
    settings?.daily_reminder_enabled ?? true;

  const reminderTime =
    settings?.reminder_time?.slice(0, 5) ?? "19:00";

  const timezone =
    settings?.timezone ?? "Europe/Copenhagen";

  return (
    <>
      <PageHeader
        eyebrow="Your account"
        title="Settings"
        description="Manage your profile and daily journal reminder preferences."
      />

      <SettingsForm
        displayName={profile.display_name ?? ""}
        email={user.email ?? ""}
        role={profile.role}
        reminderEnabled={reminderEnabled}
        reminderTime={reminderTime}
        timezone={timezone}
      />
    </>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          className="animate-pulse rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground"
        >
          Loading settings...
        </div>
      }
    >
      <SettingsContent  />
    </Suspense>
  );
}
