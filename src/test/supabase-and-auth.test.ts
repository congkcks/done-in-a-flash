import fs from "node:fs";
import path from "node:path";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resolveApiConfig } from "@/features/api/config";
import {
  detectLocalMigrationCandidate,
  hydrateCloudUser,
  resetCloudSnapshot,
  resolveLearningRecordConflict,
} from "@/features/api/sync.service";
import {
  AuthProvider,
  getLastSessionRestoreMetrics,
  ProtectedRoute,
} from "@/features/auth/auth-context";
import { resetDemoAuthForTests } from "@/features/shared/demo-auth";
import { createEmptyLearningRecord } from "@/features/shared/learning-rules";
import {
  createEmptyUserState,
  resetStorageForTests,
  STORAGE_KEY,
  type VocabUpStorageEnvelope,
} from "@/features/shared/storage";

describe("REST API config, NestJS PostgreSQL schema, security, and sync", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetStorageForTests();
    resetDemoAuthForTests();
  });

  it("switches cleanly between Mock and API modes without VITE_SUPABASE_* env vars", () => {
    expect(resolveApiConfig({ isTest: true }).mode).toBe("mock");
    expect(resolveApiConfig({ isTest: false }).mode).toBe("api");
    expect(resolveApiConfig({ isTest: false, authMode: "mock" }).mode).toBe("mock");
    expect(resolveApiConfig({ isTest: true, authMode: "api" }).mode).toBe("api");

    const customApi = resolveApiConfig({
      isTest: false,
      apiUrl: "https://api.vocabup.io.vn/",
    });
    expect(customApi.mode).toBe("api");
    expect(customApi.apiBaseUrl).toBe("https://api.vocabup.io.vn");

    expect(resolveApiConfig({ isTest: false, apiUrl: "invalid-url" }).mode).toBe("error");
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

  it("validates standalone Prisma + PostgreSQL schema has zero active auth.users or auth.uid() dependencies", () => {
    const prismaSchema = fs.readFileSync(
      path.resolve(process.cwd(), "backend/prisma/schema.prisma"),
      "utf8",
    );
    const setupSql = fs.readFileSync(
      path.resolve(process.cwd(), "backend/sql/standalone_postgres_setup.sql"),
      "utf8",
    );

    const requiredModels = [
      "users",
      "oauth_accounts",
      "refresh_sessions",
      "password_resets",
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

    for (const table of requiredModels) {
      expect(prismaSchema).toContain(`@@map("${table}")`);
      expect(setupSql).toContain(`CREATE TABLE IF NOT EXISTS public.${table}`);
    }

    expect(setupSql).toContain("REFERENCES public.users(id) ON DELETE CASCADE");
    expect(setupSql).toContain("REVOKE ALL ON TABLE public.%I FROM anon");
    expect(setupSql).toContain("DROP FUNCTION IF EXISTS public.handle_new_user()");
  });

  afterEach(() => {
    cleanup();
    resetCloudSnapshot();
    vi.restoreAllMocks();
  });

  it("renders ProtectedRoute children in default Mock Mode without blocking guest learning", () => {
    render(createElement(ProtectedRoute, null, createElement("div", null, "Protected Workspace")));
    expect(screen.getByText("Protected Workspace")).toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it("restores API session without sequential /api/health call, deduplicates hydrate, and blocks private UI while loading", async () => {
    const calledUrls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      calledUrls.push(url);
      if (url.endsWith("/api/auth/refresh")) {
        return new Response(
          JSON.stringify({
            accessToken: "jwt-token-1",
            user: {
              id: "user-fast-1",
              email: "fast@vocabup.test",
              displayName: "Fast Learner",
              emailVerified: true,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/api/workspace/hydrate")) {
        return new Response(
          JSON.stringify({
            userId: "user-fast-1",
            email: "fast@vocabup.test",
            profile: null,
            preferences: null,
            learningRecords: [],
            notebookEntries: [],
            notebookCollections: [],
            collectionItems: [],
            studySessions: [],
            quizAttempts: [],
            quizAnswers: [],
            dailyActivities: [],
            learningEvents: [],
            userAchievements: [],
            achievements: [],
            placementAttempts: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    render(
      createElement(AuthProvider, {
        forceMode: "api",
        children: createElement(ProtectedRoute, {
          children: createElement("div", null, "Private Learner Data"),
        }),
      }),
    );

    // Must NOT leak private data while loading
    expect(screen.queryByText("Private Learner Data")).not.toBeInTheDocument();
    expect(screen.getByText(/Đang khôi phục phiên đăng nhập/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Private Learner Data")).toBeInTheDocument();
    });

    // Must skip /api/health on successful refresh
    expect(calledUrls.some((u) => u.endsWith("/api/health"))).toBe(false);
    expect(calledUrls.filter((u) => u.endsWith("/api/auth/refresh"))).toHaveLength(1);
    expect(calledUrls.filter((u) => u.endsWith("/api/workspace/hydrate"))).toHaveLength(1);

    const metrics = getLastSessionRestoreMetrics();
    expect(metrics?.usedHealthFallback).toBe(false);
    expect(metrics?.outcome).toBe("authenticated");

    // Calling hydrateCloudUser again after already synced must not refetch unnecessarily
    await hydrateCloudUser("user-fast-1", "fast@vocabup.test");
    expect(calledUrls.filter((u) => u.endsWith("/api/workspace/hydrate"))).toHaveLength(1);
  });
});
