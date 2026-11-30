import fs from "node:fs";
import path from "node:path";
import { render, screen } from "@testing-library/react";
import { createElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ProtectedRoute } from "@/features/auth/auth-context";
import { createEmptyLearningRecord } from "@/features/shared/learning-rules";
import { resetDemoAuthForTests } from "@/features/shared/demo-auth";
import {
  createEmptyUserState,
  resetStorageForTests,
  STORAGE_KEY,
  type VocabUpStorageEnvelope,
} from "@/features/shared/storage";
import { resolveSupabaseConfig } from "@/features/supabase/config";
import {
  detectLocalMigrationCandidate,
  resolveLearningRecordConflict,
} from "@/features/supabase/sync.service";

describe("Supabase configuration, SQL migrations, security, and sync", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetStorageForTests();
    resetDemoAuthForTests();
  });

  it("switches automatically between Mock, Supabase, and Error modes from env vars", () => {
    expect(resolveSupabaseConfig({}).mode).toBe("mock");

    const supa = resolveSupabaseConfig({
      url: "https://myproj.supabase.co",
      publishableKey: "sb_publishable_valid_key_123",
    });
    expect(supa.mode).toBe("supabase");
    expect(supa.keySource).toBe("publishable");

    const legacyAnon = resolveSupabaseConfig({
      url: "https://myproj.supabase.co",
      anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid",
    });
    expect(legacyAnon.mode).toBe("supabase");
    expect(legacyAnon.keySource).toBe("anon");

    expect(resolveSupabaseConfig({ url: "https://myproj.supabase.co" }).mode).toBe("error");
    expect(
      resolveSupabaseConfig({
        url: "https://YOUR_PROJECT.supabase.co",
        publishableKey: "YOUR_PUBLISHABLE_KEY",
      }).mode,
    ).toBe("error");
    expect(
      resolveSupabaseConfig({
        url: "https://myproj.supabase.co",
        publishableKey: "service_role_secret_leak",
      }).mode,
    ).toBe("error");
  });

  it("never overwrites newer cloud learning records with stale local records during conflict resolution", () => {
    const base = createEmptyLearningRecord("word_000001", "user-1");
    const cloud = {
      ...base,
      status: "mastered" as const,
      lastReviewedAt: "2026-11-30T10:00:00.000Z",
      intervalDays: 14,
      consecutiveSuccesses: 3,
      reviewCount: 4,
      correctCount: 4,
    };
    const staleLocal = {
      ...base,
      status: "learning" as const,
      lastReviewedAt: "2026-11-28T10:00:00.000Z",
      intervalDays: 1,
      consecutiveSuccesses: 1,
      reviewCount: 1,
      correctCount: 1,
    };

    const resolved = resolveLearningRecordConflict(cloud, staleLocal);
    expect(resolved.status).toBe("mastered");
    expect(resolved.intervalDays).toBe(14);
    expect(resolved.reviewCount).toBe(4);
  });

  it("isolates local migration detection so another local user's data is never imported", () => {
    const envelope: VocabUpStorageEnvelope = {
      version: 2,
      users: {
        "user:other@example.com": {
          ...createEmptyUserState(),
          notebookRecords: {
            word_000001: {
              userId: "user:other@example.com",
              vocabularyId: "word_000001",
              savedAt: "2026-11-29T00:00:00.000Z",
              note: "Private note",
              collectionIds: [],
            },
          },
        },
      },
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope));

    expect(detectLocalMigrationCandidate("alice@example.com", "cloud-uuid-alice")).toBeNull();
    expect(detectLocalMigrationCandidate("other@example.com", "cloud-uuid-other")?.notebookCount).toBe(1);
  });

  it("validates Supabase SQL migrations, RLS coverage, transactional RPCs, and setup.sql sync", () => {
    const migrationsDir = path.resolve(process.cwd(), "supabase/migrations");
    const m1 = fs.readFileSync(path.join(migrationsDir, "0001_initial_schema.sql"), "utf8");
    const m2 = fs.readFileSync(path.join(migrationsDir, "0002_security_policies.sql"), "utf8");
    const m3 = fs.readFileSync(path.join(migrationsDir, "0003_database_functions.sql"), "utf8");
    const m4 = fs.readFileSync(path.join(migrationsDir, "0004_achievements.sql"), "utf8");
    const setupSql = fs.readFileSync(path.resolve(process.cwd(), "supabase/setup.sql"), "utf8");

    const requiredTables = [
      "profiles",
      "user_preferences",
      "learning_records",
      "learning_events",
      "notebook_entries",
      "notebook_collections",
      "notebook_collection_items",
      "study_sessions",
      "quiz_attempts",
      "quiz_answers",
      "daily_activity",
      "achievements",
      "user_achievements",
      "placement_test_attempts",
    ];

    for (const table of requiredTables) {
      expect(m1).toContain(`CREATE TABLE IF NOT EXISTS public.${table}`);
      expect(m2).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`);
      expect(setupSql).toContain(`CREATE TABLE IF NOT EXISTS public.${table}`);
    }

    expect(m2).toContain("auth.uid()");
    expect(m3).toContain("on_auth_user_created");
    expect(m3).toContain("record_learning_review_tx");
    expect(m3).toContain("submit_quiz_attempt_tx");
    expect(m3).toContain("complete_study_session_tx");
    expect(m3).toContain("get_user_dashboard_summary");
    expect(m4).toContain("first_word");
    expect(setupSql).toContain(m1.trim());
    expect(setupSql).toContain(m2.trim());
    expect(setupSql).toContain(m3.trim());
    expect(setupSql).toContain(m4.trim());
  });

  it("renders ProtectedRoute children in default Mock Mode without blocking guest learning", () => {
    render(createElement(ProtectedRoute, null, createElement("div", null, "Protected Workspace")));
    expect(screen.getByText("Protected Workspace")).toBeInTheDocument();
  });

  it("exposes Edge Function for authenticated account deletion without leaking service_role to browser", () => {
    const fnCode = fs.readFileSync(
      path.resolve(process.cwd(), "supabase/functions/delete-account/index.ts"),
      "utf8",
    );
    expect(fnCode).toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(fnCode).toContain("admin.deleteUser");
    vi.restoreAllMocks();
  });
});
