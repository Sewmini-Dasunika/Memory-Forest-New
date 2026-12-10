import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import fs from "node:fs";
import path from "node:path";

const mockRpc = vi.fn();
const mockFrom = vi.fn();
const mockUpdateEq2 = vi.fn();
const mockUpdateEq1 = vi.fn(() => ({ eq: mockUpdateEq2 }));
const mockUpdate = vi.fn(() => ({ eq: mockUpdateEq1 }));
const mockPreferenceIn = vi.fn();
const mockPreferenceEq = vi.fn(() => ({ in: mockPreferenceIn }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

import { TagNotifications } from "@/components/TagNotifications";
import { FriendsPanel } from "@/components/FriendsPanel";
import { FriendTagPicker } from "@/components/FriendTagPicker";

const ROOT = path.resolve(__dirname, "../..");

describe("Phase 2A.1 — Environment & Repository Security Hygiene", () => {
  it("ignores .env files in .gitignore while keeping .env.example", () => {
    const gitignore = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8");
    expect(gitignore).toMatch(/^\.env$/m);
    expect(gitignore).toMatch(/^\.env\.\*$/m);
    expect(gitignore).toMatch(/^!\.env\.example$/m);
  });

  it("provides .env.example with placeholder values and no real JWTs", () => {
    const envExample = fs.readFileSync(path.join(ROOT, ".env.example"), "utf8");
    expect(envExample).toContain("VITE_SUPABASE_PROJECT_ID=");
    expect(envExample).toContain("VITE_SUPABASE_URL=");
    expect(envExample).toContain("VITE_SUPABASE_PUBLISHABLE_KEY=");
    expect(envExample).not.toMatch(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/);
    expect(envExample).not.toContain("service_role");
  });

  it("does not reference service_role keys anywhere in src/", () => {
    const srcDir = path.join(ROOT, "src");
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? walk(full) : [full];
      });

    const files = walk(srcDir).filter(
      (f) => /\.(ts|tsx)$/.test(f) && !/\.test\.(ts|tsx)$/.test(f)
    );
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      expect(content).not.toMatch(/service_role/i);
    }
  });
});

describe("Phase 2A.2 — Database Schema Reconciliation & Security", () => {
  it("keeps Supabase project configuration pointed at the specified project", () => {
    const config = fs.readFileSync(path.join(ROOT, "supabase/config.toml"), "utf8");
    expect(config).toContain('project_id = "mgjobzbslvpqzclyfumu"');
  });

  const migrationPath = path.join(
    ROOT,
    "supabase/migrations/20261201000001_phase2a_rls_security_hardening.sql"
  );
  const migrationSql = fs.readFileSync(migrationPath, "utf8");

  it("enforces memory ownership, accepted friendship, and pending status on memory_tags INSERT", () => {
    expect(migrationSql).toContain("private.is_memory_owner(memory_id, auth.uid())");
    expect(migrationSql).toContain("private.are_accepted_friends(auth.uid(), user_id)");
    expect(migrationSql).toContain("user_id <> auth.uid()");
    expect(migrationSql).toContain("status = 'pending'");
  });

  it("uses the exported live columns and friendship/tag status values", () => {
    const schemaTypes = fs.readFileSync(
      path.join(ROOT, "src/integrations/supabase/types.ts"),
      "utf8"
    );
    expect(schemaTypes).toContain("friend_id: string");
    expect(schemaTypes).toContain("user_id: string");
    expect(schemaTypes).toContain("event_name: string | null");
    expect(schemaTypes).toContain("updated_at: string");
    const tableTypes = schemaTypes.slice(0, schemaTypes.indexOf("Functions:"));
    expect(tableTypes).not.toMatch(/requester_id|addressee_id|tagged_user_id|tagged_by_user_id/);
    expect(migrationSql).toContain("status IN ('accepted', 'declined')");
    expect(migrationSql).not.toMatch(/f\.(requester_id|addressee_id)|mt\.(tagged_user_id|tagged_by_user_id)/);
    expect(migrationSql).not.toContain("status IN ('accepted', 'rejected')");
  });

  it("sets empty search_path and revokes PUBLIC/anon execution on all functions", () => {
    expect(migrationSql).toContain("CREATE SCHEMA IF NOT EXISTS private;");
    expect(migrationSql).toContain("REVOKE ALL ON SCHEMA private FROM anon;");
    expect(migrationSql).toContain("SET search_path = ''");
    expect(migrationSql).not.toMatch(/SET search_path = public\b/);
    expect(migrationSql).toContain("REVOKE ALL ON FUNCTION public.get_pending_tag_notifications() FROM PUBLIC, anon;");
    expect(migrationSql).toContain("REVOKE ALL ON FUNCTION public.search_profiles(text) FROM PUBLIC, anon;");
    expect(migrationSql).toContain("REVOKE ALL ON FUNCTION public.get_profile_names(uuid[]) FROM PUBLIC, anon;");
    expect(migrationSql).toContain("REVOKE ALL ON FUNCTION private.guard_memory_tags_update() FROM PUBLIC, anon;");
  });

  it("does not expose private memory image, description, or emotion in pending notifications RPC", () => {
    const rpcSection = migrationSql.slice(
      migrationSql.indexOf("CREATE OR REPLACE FUNCTION public.get_pending_tag_notifications()")
    );
    expect(rpcSection).toContain("invitation_message text");
    expect(rpcSection).not.toContain("memory_image");
    expect(rpcSection).not.toContain("memory_description");
    expect(rpcSection).not.toContain("memory_emotion");
    expect(rpcSection).not.toContain("m.image_url");
  });

  it("enforces unordered friendship uniqueness and self-request check with valid PostgreSQL syntax", () => {
    expect(migrationSql).toContain("friendships_no_self_request CHECK (user_id <> friend_id)");
    expect(migrationSql).toContain("idx_friendships_unique_unordered_pair");
    expect(migrationSql).toContain("LEAST(user_id, friend_id)");
    expect(migrationSql).toContain("GREATEST(user_id, friend_id)");
    expect(migrationSql).not.toMatch(/pg_catalog\.(least|greatest|coalesce|nullif)/i);
    expect(migrationSql).toContain("Migration halted:");
  });

  it("protects immutable tag identity fields via BEFORE UPDATE trigger", () => {
    expect(migrationSql).toContain("guard_memory_tags_update");
    expect(migrationSql).toContain("NEW.memory_id IS DISTINCT FROM OLD.memory_id");
    expect(migrationSql).toContain("NEW.user_id IS DISTINCT FROM OLD.user_id");
  });

  it("requires a distinct recipient and approval before shared memory access", () => {
    expect(migrationSql).toContain("mt.user_id <> memories.user_id");
    expect(migrationSql).toContain("mt.status = 'approved'");
    expect(migrationSql).not.toMatch(/DELETE\s+FROM\s+public\.memory_tags/i);
  });

  it("derives notification sender identity from the memory owner", () => {
    const rpcStart = migrationSql.indexOf(
      "CREATE OR REPLACE FUNCTION public.get_pending_tag_notifications()"
    );
    const rpcSql = migrationSql.slice(rpcStart);
    expect(rpcSql).toContain("m.user_id,");
    expect(rpcSql).toContain("LEFT JOIN public.profiles p ON p.user_id = m.user_id");
    expect(rpcSql).toContain("mt.user_id = auth.uid()");
  });

  it("uses the audited friendship and tag columns in all frontend query paths", () => {
    const friendshipPanel = fs.readFileSync(
      path.join(ROOT, "src/components/FriendsPanel.tsx"),
      "utf8"
    );
    const tagPicker = fs.readFileSync(
      path.join(ROOT, "src/components/FriendTagPicker.tsx"),
      "utf8"
    );
    const indexPage = fs.readFileSync(path.join(ROOT, "src/pages/Index.tsx"), "utf8");
    const notifications = fs.readFileSync(
      path.join(ROOT, "src/components/TagNotifications.tsx"),
      "utf8"
    );
    expect(friendshipPanel + tagPicker).toContain("user_id.eq.${userId},friend_id.eq.${userId}");
    expect(friendshipPanel).toContain("user_id: userId");
    expect(friendshipPanel).toContain("friend_id: targetUserId");
    expect(indexPage).toContain(".eq('user_id', session.user.id)");
    expect(indexPage).not.toContain("tagged_by_user_id");
    expect(notifications).toContain(".eq('user_id', userId)");
  });

  it("includes SQL regression verification covering all 24 checks and read-only preflight script", () => {
    const sqlTest = fs.readFileSync(
      path.join(ROOT, "supabase/tests/rls_security_verification.sql"),
      "utf8"
    );
    expect(sqlTest).toContain("BEGIN;");
    expect(sqlTest).toContain("ROLLBACK;");
    for (let i = 1; i <= 24; i++) {
      expect(sqlTest).toContain(`[Test ${i}`);
    }

    const preflightSql = fs.readFileSync(
      path.join(ROOT, "supabase/tests/preflight_check.sql"),
      "utf8"
    );
    expect(preflightSql).toContain("pg_policies");
    expect(preflightSql).toContain("HAVING COUNT(*) > 1");
    expect(preflightSql).toContain("FROM storage.buckets");
    expect(preflightSql).toContain("WHERE schemaname = 'storage'");
    expect(preflightSql).not.toMatch(/\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE)\b/i);
  });

  it("defines private bucket policies that restrict shared reads and writes", () => {
    const storageMigration = fs.readFileSync(
      path.join(ROOT, "supabase/migrations/20261201000002_private_memory_media_storage.sql"),
      "utf8"
    );
    expect(storageMigration).toContain("'memory-media'");
    expect(storageMigration).toContain("52428800");
    expect(storageMigration).toContain("AS RESTRICTIVE FOR SELECT TO public");
    expect(storageMigration).toContain("mt.status = 'approved'");
    expect(storageMigration).toContain("AS RESTRICTIVE FOR INSERT TO public");
    expect(storageMigration).toContain("AS RESTRICTIVE FOR UPDATE TO public");
    expect(storageMigration).toContain("AS RESTRICTIVE FOR DELETE TO public");
    expect(storageMigration).not.toMatch(/mt\.status\s*=\s*'(pending|rejected)'/);
  });

  it("requires an active accepted friendship for every shared-memory authorization path", () => {
    const phaseOneMigration = fs.readFileSync(
      path.join(ROOT, "supabase/migrations/20261210000001_friendship_share_authorization.sql"),
      "utf8"
    );
    expect(phaseOneMigration).toContain("private.are_accepted_friends(memory.user_id, p_tagged_user_id)");
    expect(phaseOneMigration).toContain("private.is_valid_memory_tag(memories.id, auth.uid())");
    expect(phaseOneMigration).toContain("private.is_valid_memory_tag(memory.id, tag.user_id)");
    expect(phaseOneMigration).toContain("private.is_valid_memory_tag(memory.id, auth.uid())");
    expect(phaseOneMigration).toContain("tag.status = 'approved'");
    expect(phaseOneMigration).toContain("tag.status = 'pending'");
    expect(phaseOneMigration).toContain("tag.created_at > friendship.created_at");
    expect(phaseOneMigration).toContain("placement.created_at > friendship.created_at");
  });

  it("invalidates both directions on friendship removal without deleting memory or media", () => {
    const phaseOneMigration = fs.readFileSync(
      path.join(ROOT, "supabase/migrations/20261210000001_friendship_share_authorization.sql"),
      "utf8"
    );
    const cleanup = phaseOneMigration.slice(
      phaseOneMigration.indexOf("CREATE OR REPLACE FUNCTION private.cleanup_memory_shares_on_friendship_delete()")
    );
    expect(cleanup).toContain("memory.user_id = OLD.user_id AND placement.user_id = OLD.friend_id");
    expect(cleanup).toContain("memory.user_id = OLD.friend_id AND placement.user_id = OLD.user_id");
    expect(cleanup).toContain("memory.user_id = OLD.user_id AND tag.user_id = OLD.friend_id");
    expect(cleanup).toContain("memory.user_id = OLD.friend_id AND tag.user_id = OLD.user_id");
    expect(cleanup).toContain("AFTER DELETE ON public.friendships");
    expect(cleanup).not.toMatch(/DELETE\s+FROM\s+(public\.)?memories/i);
    expect(cleanup).not.toMatch(/DELETE\s+FROM\s+storage\.objects/i);
  });

  it("provides transactional SQL verification for revocation, fresh consent, and unrelated shares", () => {
    const sqlTest = fs.readFileSync(
      path.join(ROOT, "supabase/tests/friendship_share_authorization_verification.sql"),
      "utf8"
    );
    expect(sqlTest).toContain("BEGIN;");
    expect(sqlTest).toContain("ROLLBACK;");
    expect(sqlTest).toContain("Pending or rejected invitation exposed a memory");
    expect(sqlTest).toContain("Former friend still reads previously tagged memories after removal");
    expect(sqlTest).toContain("Re-established friendship or pending invitation restored old memory access");
    expect(sqlTest).toContain("Recipient-initiated removal did not revoke shared access");
    expect(sqlTest).toContain("Reverse-direction former friend still reads the shared memory");
    expect(sqlTest).toContain("Unrelated approved memory share was changed");
  });
});

describe("Phase 2A.2 — Privacy-Preserving TagNotifications & Profile RPCs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateEq2.mockResolvedValue({ error: null });
    mockPreferenceIn.mockResolvedValue({ data: [], error: null });
    mockFrom.mockImplementation((table: string) => {
      if (table === "memory_tags") {
        return { update: mockUpdate };
      }
      if (table === "friendships") {
        return {
          select: () => ({
            or: vi.fn().mockResolvedValue({ data: [{ user_id: "u1", friend_id: "u2", status: "accepted" }] }),
            eq: () => ({
              or: vi.fn().mockResolvedValue({ data: [{ user_id: "u1", friend_id: "u2", status: "accepted" }] }),
            }),
          }),
        };
      }
      if (table === "friend_relationship_preferences") {
        return {
          select: () => ({ eq: mockPreferenceEq }),
        };
      }
      throw new Error(`Unexpected direct table access: ${table}`);
    });
  });

  it("renders only sender name and generic invitation message without exposing private image or description", async () => {
    mockRpc.mockResolvedValue({
      data: [
        {
          id: "tag-1",
          memory_id: "mem-1",
          tagged_by_name: "Alice",
          invitation_message: "Invited you to a shared memory",
          created_at: "2026-12-01T00:00:00Z",
        },
      ],
      error: null,
    });

    const onTagChanged = vi.fn();
    render(<TagNotifications userId="u1" onTagChanged={onTagChanged} />);

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith("get_pending_tag_notifications");
    });
    expect(mockFrom).not.toHaveBeenCalledWith("memories");
    expect(mockFrom).not.toHaveBeenCalledWith("profiles");

    fireEvent.click(screen.getByTitle("Tag notifications"));
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Invited you to a shared memory")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Approve"));
    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalledWith({ status: "approved" });
      expect(mockUpdateEq1).toHaveBeenCalledWith("id", "tag-1");
      expect(mockUpdateEq2).toHaveBeenCalledWith("user_id", "u1");
      expect(onTagChanged).toHaveBeenCalledTimes(1);
    });
  });

  it("retains notification item if approval fails due to RLS or network error", async () => {
    mockRpc.mockResolvedValue({
      data: [
        {
          id: "tag-err",
          memory_id: "mem-1",
          tagged_by_name: "Alice",
          invitation_message: "Invited you to a shared memory",
          created_at: "2026-12-01T00:00:00Z",
        },
      ],
      error: null,
    });
    mockUpdateEq2.mockResolvedValue({ error: { message: "RLS denied" } });

    const onTagChanged = vi.fn();
    render(<TagNotifications userId="u1" onTagChanged={onTagChanged} />);
    await waitFor(() => expect(mockRpc).toHaveBeenCalled());

    fireEvent.click(screen.getByTitle("Tag notifications"));
    fireEvent.click(screen.getByText("Approve"));

    await waitFor(() => expect(mockUpdateEq2).toHaveBeenCalled());
    expect(onTagChanged).not.toHaveBeenCalled();
    expect(screen.getByText("Invited you to a shared memory")).toBeInTheDocument();
  });

  it("queries friend names and search via restricted RPCs instead of public.profiles", async () => {
    mockRpc.mockResolvedValue({ data: [{ user_id: "u2", name: "Bob" }], error: null });

    render(<FriendsPanel userId="u1" onClose={vi.fn()} />);
    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith("get_profile_names", { user_ids: ["u2"] });
    });
    expect(mockFrom).toHaveBeenCalledWith("friend_relationship_preferences");
    expect(mockPreferenceEq).toHaveBeenCalledWith("user_id", "u1");
    expect(mockPreferenceIn).toHaveBeenCalledWith("friend_id", ["u2"]);

    const input = screen.getByPlaceholderText("Search by name...");
    fireEvent.change(input, { target: { value: "Bo" } });

    await waitFor(
      () => {
        expect(mockRpc).toHaveBeenCalledWith("search_profiles", { search_term: "Bo" });
      },
      { timeout: 1000 }
    );
    expect(mockFrom).not.toHaveBeenCalledWith("profiles");
  });

  it("loads FriendTagPicker options via get_profile_names RPC", async () => {
    mockRpc.mockResolvedValue({ data: [{ user_id: "u2", name: "Bob" }], error: null });

    render(<FriendTagPicker userId="u1" selectedIds={[]} onToggle={vi.fn()} />);
    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith("get_profile_names", { user_ids: ["u2"] });
    });
    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(mockFrom).not.toHaveBeenCalledWith("profiles");
  });
});
