"use client";

import { useState, useTransition } from "react";

import {
  updateDisplayName,
  updateReminderSettings,
} from "@/app/(app)/settings/actions";

type Props = {
  displayName: string;
  email: string;
  role: string;
  reminderEnabled: boolean;
  reminderTime: string;
  timezone: string;
};

export function SettingsForm({
  displayName,
  email,
  role,
  reminderEnabled,
  reminderTime,
  timezone,
}: Props) {
  const [name, setName] = useState(displayName);
  const [enabled, setEnabled] = useState(reminderEnabled);
  const [time, setTime] = useState(reminderTime);
  const [zone, setZone] = useState(timezone);

  const [profileMessage, setProfileMessage] = useState("");
  const [reminderMessage, setReminderMessage] = useState("");

  const [isProfilePending, startProfileTransition] = useTransition();
  const [isReminderPending, startReminderTransition] = useTransition();

  function saveProfile() {
    setProfileMessage("");

    startProfileTransition(async () => {
      try {
        const result = await updateDisplayName({
          displayName: name,
        });

        setProfileMessage(
          result.success ? result.message : result.error
        );
      } catch {
        setProfileMessage("Unable to update your profile.");
      }
    });
  }

  function saveReminders() {
    setReminderMessage("");

    startReminderTransition(async () => {
      try {
        const result = await updateReminderSettings({
          enabled,
          reminderTime: time,
          timezone: zone,
        });

        setReminderMessage(
          result.success ? result.message : result.error
        );
      } catch {
        setReminderMessage("Unable to save reminder settings.");
      }
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Profile */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <h2 className="font-serif text-2xl font-semibold">
          Your Profile
        </h2>

        <label
          htmlFor="display-name"
          className="mt-5 block text-sm font-medium"
        >
          Display Name
        </label>

        <input
          id="display-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          className="mt-2 w-full rounded-xl border border-input bg-background px-4 py-3"
        />

        <label
          htmlFor="account-email"
          className="mt-4 block text-sm font-medium"
        >
          Email
        </label>

        <input
          id="account-email"
          value={email}
          disabled
          className="mt-2 w-full rounded-xl border border-input bg-muted px-4 py-3"
        />

        <label
          htmlFor="account-role"
          className="mt-4 block text-sm font-medium"
        >
          Account Role
        </label>

        <input
          id="account-role"
          value={role}
          disabled
          className="mt-2 w-full rounded-xl border border-input bg-muted px-4 py-3 capitalize"
        />

        {profileMessage && (
          <p role="status" className="mt-4 text-sm">
            {profileMessage}
          </p>
        )}

        <button
          type="button"
          onClick={saveProfile}
          disabled={isProfilePending || !name.trim()}
          className="mt-5 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground disabled:opacity-50"
        >
          {isProfilePending ? "Saving..." : "Save Profile"}
        </button>
      </section>

      {/* Reminder preferences */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <h2 className="font-serif text-2xl font-semibold">
          Daily Journal Reminders
        </h2>

        <p className="mt-2 text-sm text-muted-foreground">
          Choose when you would like to receive an email
          reminding you to finish your journal.
        </p>

        <label className="mt-6 flex items-center justify-between gap-4">
          <span className="font-medium">
            Enable daily email reminders
          </span>

          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) =>
              setEnabled(event.target.checked)
            }
            className="size-5 accent--primary"
          />
        </label>

        <label
          htmlFor="reminder-time"
          className="mt-6 block text-sm font-medium"
        >
          Reminder Time
        </label>

        <input
          id="reminder-time"
          type="time"
          value={time}
          onChange={(event) => setTime(event.target.value)}
          disabled={!enabled}
          className="mt-2 w-full rounded-xl border border-input bg-background px-4 py-3 disabled:opacity-50"
        />

        <label
          htmlFor="reminder-timezone"
          className="mt-5 block text-sm font-medium"
        >
          Time Zone
        </label>

        <select
          id="reminder-timezone"
          value={zone}
          onChange={(event) => setZone(event.target.value)}
          disabled={!enabled}
          className="mt-2 w-full rounded-xl border border-input bg-background px-4 py-3 disabled:opacity-50"
        >
          <option value="Europe/Copenhagen">
            Denmark (Copenhagen)
          </option>

          <option value="Europe/London">
            United Kingdom (London)
          </option>

          <option value="Europe/Berlin">
            Germany (Berlin)
          </option>

          <option value="Asia/Kathmandu">
            Nepal (Kathmandu)
          </option>

          <option value="Asia/Kolkata">
            India (Kolkata)
          </option>

          <option value="America/New_York">
            USA (New York)
          </option>

          <option value="America/Los_Angeles">
            USA (Los Angeles)
          </option>
        </select>

        <p className="mt-3 text-xs text-muted-foreground">
          Default reminder: 7:00 PM in your selected time zone.
        </p>

        {reminderMessage && (
          <p role="status" className="mt-4 text-sm">
            {reminderMessage}
          </p>
        )}

        <button
          type="button"
          onClick={saveReminders}
          disabled={isReminderPending}
          className="mt-5 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground disabled:opacity-50"
        >
          {isReminderPending
            ? "Saving..."
            : "Save Reminder Preferences"}
        </button>
      </section>
    </div>
  );
}