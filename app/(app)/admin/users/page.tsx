import { connection } from "next/server";

import { requireAdmin } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import {
  UsersTable,
  type AdminUser,
} from "@/components/admin/users-table";

export default async function AdminUsersPage() {
  await connection();

  // Only administrators can access this page
  await requireAdmin();

  const supabase = await createClient();

  // Retrieve registered users from Supabase
  const { data, error } = await supabase.rpc(
    "admin_get_user_profiles"
  );

  if (error) {
    console.error(
      "Unable to load registered users:",
      error.message
    );

    throw new Error(
      "Unable to load registered users."
    );
  }

  const users = (data ?? []) as AdminUser[];

  return (
    <main className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-widest text-primary">
          Administration
        </p>

        <h1 className="mt-2 font-serif text-4xl font-bold">
          Registered Users
        </h1>

        <p className="mt-3 text-muted-foreground">
          Search registered users, filter profiles,
          and access their completed journal history.
        </p>
      </header>

      <UsersTable users={users} />
    </main>
  );
}