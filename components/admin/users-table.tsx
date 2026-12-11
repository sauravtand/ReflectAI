"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export type AdminUser = {
  id: string;
  email: string;
  display_name: string | null;
  role: string;
  is_active: boolean;
  created_at: string;
};

type Props = {
  users: AdminUser[];
};

export function UsersTable({ users }: Props) {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return users.filter((user) => {
      const name = (user.display_name ?? "").toLowerCase();
      const email = (user.email ?? "").toLowerCase();

      const matchesSearch =
        !query ||
        name.includes(query) ||
        email.includes(query);

      const matchesRole =
        role === "all" || user.role === role;

      const matchesStatus =
        status === "all" ||
        (status === "active" && user.is_active) ||
        (status === "inactive" && !user.is_active);

      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, search, role, status]);

  function clearFilters() {
    setSearch("");
    setRole("all");
    setStatus("all");
  }

  return (
    <div className="space-y-6">
      {/* Live filters */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="grid gap-4 md:grid-cols-4">
          <div className="md:col-span-2">
            <label
              htmlFor="user-search"
              className="mb-2 block text-sm font-medium"
            >
              Search by name or email
            </label>

            <input
              id="user-search"
              type="search"
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              placeholder="Start typing a name or email..."
              className="w-full rounded-xl border border-input bg-background px-4 py-3"
            />
          </div>

          <div>
            <label
              htmlFor="user-role"
              className="mb-2 block text-sm font-medium"
            >
              Role
            </label>

            <select
              id="user-role"
              value={role}
              onChange={(event) =>
                setRole(event.target.value)
              }
              className="w-full rounded-xl border border-input bg-background px-4 py-3"
            >
              <option value="all">All roles</option>
              <option value="admin">Admin</option>
              <option value="participant">Participant</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="user-status"
              className="mb-2 block text-sm font-medium"
            >
              Status
            </label>

            <select
              id="user-status"
              value={status}
              onChange={(event) =>
                setStatus(event.target.value)
              }
              className="w-full rounded-xl border border-input bg-background px-4 py-3"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={clearFilters}
          className="mt-4 rounded-full border border-border px-5 py-2 text-sm font-semibold hover:bg-muted"
        >
          Clear Filters
        </button>
      </section>

      {/* Result count */}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">
          User Profiles
        </h2>

        <span
          aria-live="polite"
          className="text-sm text-muted-foreground"
        >
          {filteredUsers.length} of {users.length} users
        </span>
      </div>

      {/* Users table */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card">
        {filteredUsers.length === 0 ? (
          <p className="p-6 text-muted-foreground">
            No users match your search or filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="px-5 py-4 font-semibold">
                    Name
                  </th>
                  <th className="px-5 py-4 font-semibold">
                    Email
                  </th>
                  <th className="px-5 py-4 font-semibold">
                    Role
                  </th>
                  <th className="px-5 py-4 font-semibold">
                    Status
                  </th>
                  <th className="px-5 py-4 font-semibold">
                    Registered
                  </th>
                </tr>
              </thead>

              <tbody>
                {filteredUsers.map((user) => (
                  <tr
                    key={user.id}
                    className="border-t border-border hover:bg-muted/30"
                  >
                    <td className="px-5 py-4">
                      <Link
                        href={`/admin/users/${user.id}`}
                        className="font-semibold text-primary hover:underline"
                      >
                        {user.display_name || "Unnamed User"}
                      </Link>
                    </td>

                    <td className="px-5 py-4 text-muted-foreground">
                      {user.email}
                    </td>

                    <td className="px-5 py-4 capitalize">
                      {user.role}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={
                          user.is_active
                            ? "rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800"
                            : "rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800"
                        }
                      >
                        {user.is_active
                          ? "Active"
                          : "Inactive"}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-muted-foreground">
                      {new Date(
                        user.created_at
                      ).toLocaleDateString("en-GB")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}