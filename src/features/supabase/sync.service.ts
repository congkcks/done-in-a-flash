import type {
  PersonalizationPreferences,
  PlacementTestResult,
  UserProfile,
} from "@/features/personalization/personalization.types";
import { getLocalDateKey } from "@/features/shared/date";
import { deriveUserIdFromEmail } from "@/features/shared/demo-auth";
import { deriveMasteryStatus } from "@/features/shared/learning-rules";
import {
  createEmptyUserState,
  STORAGE_KEY,
  type VocabUpStorageEnvelope,
} from "@/features/shared/storage";
import type {
  ActivityLogEntry,
  LearningActivity,
  LearningRecord,
  NotebookCollection,
  NotebookRecord,
  QuizAttempt,
  ReviewEvent,
  StudySession,
} from "@/features/shared/types";
import type { TypedSupabaseClient } from "@/features/supabase/client";
import type { Json } from "@/features/supabase/database.types";
import { getVocabularyStoreSnapshot } from "@/features/vocabulary/vocabulary.loader";

export type CloudSyncStatus = "idle" | "syncing" | "synced" | "pending" | "error";

export interface PendingSyncOperation {
  id: string;
  kind: "rpc" | "upsert" | "delete";
  description: string;
  run: (client: TypedSupabaseClient, userId: string) => Promise<void>;
}

export interface CloudUserSnapshot {
  userId: string;
  email: string;
  hydrated: boolean;
  syncStatus: CloudSyncStatus;
  lastSyncedAt: string | null;
  lastError: string | null;
  pendingCount: number;
  profile: UserProfile;
  preferences: PersonalizationPreferences;
  learningRecords: Record<string, LearningRecord>;
  notebookRecords: Record<string, NotebookRecord>;
  notebookCollections: NotebookCollection[];
  activeFlashcardSession: StudySession | null;
  studySessionHistory: StudySession[];
  completedSessionIds: string[];
  reviewEvents: ReviewEvent[];
  quizAttempts: QuizAttempt[];
  activities: LearningActivity[];
  activityLogs: ActivityLogEntry[];
  unlockedAchievementCodes: string[];
  placementHistory: PlacementTestResult[];
}

export interface LocalMigrationSummary {
  sourceUserId: string;
  learningRecordsCount: number;
  notebookCount: number;
  quizAttemptsCount: number;
  activitiesCount: number;
  hasData: boolean;
}

const MIGRATION_DONE_PREFIX = "vocabup:supabase:migrated:v1:";

function createDefaultCloudProfile(userId: string, name = "Học viên VocabUp"): UserProfile {
  const nowIso = new Date().toISOString();
  return {
    id: userId,
    displayName: name,
    avatarUrl: null,
    englishLevel: "A1",
    targetLevel: "B1",
    learningPurpose: "general",
    timezone: "Asia/Ho_Chi_Minh",
    onboardingCompleted: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

function createDefaultCloudPreferences(): PersonalizationPreferences {
  return {
    dailyNewWordsGoal: 10,
    dailyReviewGoal: 20,
    dailyStudyMinutes: 15,
    preferredLearningModes: ["flashcard", "quiz", "review"],
    pronunciationAccent: "en-US",
    preferredTopics: [],
    targetExam: "none",
    notificationPreferences: { dailyReminder: true, reviewAlerts: true },
  };
}

function createEmptySnapshot(userId = "", email = ""): CloudUserSnapshot {
  return {
    userId,
    email,
    hydrated: false,
    syncStatus: "idle",
    lastSyncedAt: null,
    lastError: null,
    pendingCount: 0,
    profile: createDefaultCloudProfile(userId),
    preferences: createDefaultCloudPreferences(),
    learningRecords: {},
    notebookRecords: {},
    notebookCollections: [],
    activeFlashcardSession: null,
    studySessionHistory: [],
    completedSessionIds: [],
    reviewEvents: [],
    quizAttempts: [],
    activities: [],
    activityLogs: [],
    unlockedAchievementCodes: [],
    placementHistory: [],
  };
}

let snapshot: CloudUserSnapshot = createEmptySnapshot();
const pendingQueue: PendingSyncOperation[] = [];
const cloudListeners = new Set<() => void>();

export function subscribeCloudSnapshot(listener: () => void): () => void {
  cloudListeners.add(listener);
  return () => {
    cloudListeners.delete(listener);
  };
}

function notifyCloudListeners(): void {
  for (const listener of cloudListeners) {
    listener();
  }
}

export function getCloudSnapshot(): CloudUserSnapshot {
  return snapshot;
}

export function updateCloudSnapshot(
  updater: (prev: CloudUserSnapshot) => CloudUserSnapshot,
): CloudUserSnapshot {
  snapshot = updater(snapshot);
  notifyCloudListeners();
  return snapshot;
}

export function resetCloudSnapshot(): void {
  pendingQueue.length = 0;
  snapshot = createEmptySnapshot();
  notifyCloudListeners();
}

export async function enqueueCloudMutation(
  client: TypedSupabaseClient | null,
  op: PendingSyncOperation,
): Promise<boolean> {
  if (!client || !snapshot.userId) return false;

  updateCloudSnapshot((prev) => ({
    ...prev,
    syncStatus: "syncing",
    lastError: null,
  }));

  try {
    await op.run(client, snapshot.userId);
    updateCloudSnapshot((prev) => ({
      ...prev,
      syncStatus: pendingQueue.length > 0 ? "pending" : "synced",
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
      pendingCount: pendingQueue.length,
    }));
    return true;
  } catch (err) {
    pendingQueue.push(op);
    const msg = err instanceof Error ? err.message : "Lỗi đồng bộ dữ liệu lên Supabase.";
    updateCloudSnapshot((prev) => ({
      ...prev,
      syncStatus: "pending",
      lastError: `${op.description}: ${msg}`,
      pendingCount: pendingQueue.length,
    }));
    return false;
  }
}

export async function flushPendingCloudMutations(client: TypedSupabaseClient): Promise<number> {
  if (!snapshot.userId || pendingQueue.length === 0) return 0;

  let flushed = 0;
  updateCloudSnapshot((prev) => ({ ...prev, syncStatus: "syncing", lastError: null }));

  while (pendingQueue.length > 0) {
    const nextOp = pendingQueue[0];
    if (!nextOp) break;
    try {
      await nextOp.run(client, snapshot.userId);
      pendingQueue.shift();
      flushed += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể đồng bộ.";
      updateCloudSnapshot((prev) => ({
        ...prev,
        syncStatus: "error",
        lastError: msg,
        pendingCount: pendingQueue.length,
      }));
      return flushed;
    }
  }

  updateCloudSnapshot((prev) => ({
    ...prev,
    syncStatus: "synced",
    lastSyncedAt: new Date().toISOString(),
    lastError: null,
    pendingCount: 0,
  }));
  return flushed;
}

/**
 * Resolves conflict between a local and cloud LearningRecord using the newest `lastReviewedAt`
 * timestamp so stale local records never overwrite newer cloud progress.
 */
export function resolveLearningRecordConflict(
  cloudRecord: LearningRecord | undefined,
  localRecord: LearningRecord,
): LearningRecord {
  if (!cloudRecord) return localRecord;
  const cloudTime = cloudRecord.lastReviewedAt ? new Date(cloudRecord.lastReviewedAt).getTime() : 0;
  const localTime = localRecord.lastReviewedAt ? new Date(localRecord.lastReviewedAt).getTime() : 0;
  if (cloudTime >= localTime) {
    return {
      ...cloudRecord,
      reviewCount: Math.max(cloudRecord.reviewCount, localRecord.reviewCount),
      correctCount: Math.max(cloudRecord.correctCount, localRecord.correctCount),
      incorrectCount: Math.max(cloudRecord.incorrectCount, localRecord.incorrectCount),
    };
  }
  return {
    ...localRecord,
    reviewCount: Math.max(cloudRecord.reviewCount, localRecord.reviewCount),
    correctCount: Math.max(cloudRecord.correctCount, localRecord.correctCount),
    incorrectCount: Math.max(cloudRecord.incorrectCount, localRecord.incorrectCount),
  };
}

export interface CloudAuthProfileSeed {
  displayName?: string | undefined;
  avatarUrl?: string | null | undefined;
}

function isDefaultTriggerDisplayName(currentName: string, email: string): boolean {
  const trimmed = currentName.trim();
  const emailPrefix = email.split("@")[0]?.trim() ?? "";
  return !trimmed || trimmed === "Học viên VocabUp" || (Boolean(emailPrefix) && trimmed === emailPrefix);
}

/**
 * Ensures a newly authenticated user (e.g. first Google OAuth login) has an idempotent
 * `profiles` + `user_preferences` row enriched with OAuth display name / avatar without ever
 * overwriting fields the learner already customized on subsequent logins.
 */
async function ensureFirstTimeCloudProfile(
  client: TypedSupabaseClient,
  userId: string,
  email: string,
  existingRow: {
    id: string;
    display_name: string;
    avatar_url: string | null;
    english_level: UserProfile["englishLevel"];
    target_level: UserProfile["targetLevel"];
    learning_purpose: string | null;
    timezone: string;
    onboarding_completed: boolean;
    created_at: string;
    updated_at: string;
  } | null,
  authSeed?: CloudAuthProfileSeed,
): Promise<UserProfile> {
  const emailFallback = email.split("@")[0]?.trim() || "Học viên VocabUp";
  const seedName = authSeed?.displayName?.trim();
  const resolvedSeedName = seedName && seedName.length > 0 ? seedName : emailFallback;
  const resolvedSeedAvatar = authSeed?.avatarUrl ?? null;

  if (!existingRow) {
    const { data: upserted } = await client
      .from("profiles")
      .upsert(
        {
          id: userId,
          display_name: resolvedSeedName,
          avatar_url: resolvedSeedAvatar,
          english_level: "A1",
          target_level: "B1",
          learning_purpose: "general",
          onboarding_completed: false,
        },
        { onConflict: "id", ignoreDuplicates: true },
      )
      .select("*")
      .maybeSingle();

    await client
      .from("user_preferences")
      .upsert({ user_id: userId }, { onConflict: "user_id", ignoreDuplicates: true });

    if (upserted) {
      return {
        id: upserted.id,
        displayName: upserted.display_name,
        avatarUrl: upserted.avatar_url,
        englishLevel: upserted.english_level,
        targetLevel: upserted.target_level,
        learningPurpose: (upserted.learning_purpose as UserProfile["learningPurpose"]) ?? "general",
        timezone: upserted.timezone,
        onboardingCompleted: upserted.onboarding_completed,
        createdAt: upserted.created_at,
        updatedAt: upserted.updated_at,
      };
    }

    const fallback = createDefaultCloudProfile(userId, resolvedSeedName);
    fallback.avatarUrl = resolvedSeedAvatar;
    return fallback;
  }

  // Enrich only missing/default fields created by DB trigger before onboarding; never overwrite user edits.
  const shouldFillName =
    !existingRow.onboarding_completed &&
    Boolean(seedName) &&
    isDefaultTriggerDisplayName(existingRow.display_name, email) &&
    seedName !== existingRow.display_name;

  const shouldFillAvatar = existingRow.avatar_url === null && Boolean(resolvedSeedAvatar);

  if (shouldFillName || shouldFillAvatar) {
    const patch: { display_name?: string; avatar_url?: string | null } = {};
    if (shouldFillName && seedName) patch.display_name = seedName;
    if (shouldFillAvatar && resolvedSeedAvatar) patch.avatar_url = resolvedSeedAvatar;

    const { data: updatedRow } = await client
      .from("profiles")
      .update(patch)
      .eq("id", userId)
      .select("*")
      .maybeSingle();

    if (updatedRow) {
      return {
        id: updatedRow.id,
        displayName: updatedRow.display_name,
        avatarUrl: updatedRow.avatar_url,
        englishLevel: updatedRow.english_level,
        targetLevel: updatedRow.target_level,
        learningPurpose: (updatedRow.learning_purpose as UserProfile["learningPurpose"]) ?? "general",
        timezone: updatedRow.timezone,
        onboardingCompleted: updatedRow.onboarding_completed,
        createdAt: updatedRow.created_at,
        updatedAt: updatedRow.updated_at,
      };
    }
  }

  return {
    id: existingRow.id,
    displayName: existingRow.display_name,
    avatarUrl: existingRow.avatar_url,
    englishLevel: existingRow.english_level,
    targetLevel: existingRow.target_level,
    learningPurpose: (existingRow.learning_purpose as UserProfile["learningPurpose"]) ?? "general",
    timezone: existingRow.timezone,
    onboardingCompleted: existingRow.onboarding_completed,
    createdAt: existingRow.created_at,
    updatedAt: existingRow.updated_at,
  };
}

export async function hydrateCloudUser(
  client: TypedSupabaseClient,
  userId: string,
  email: string,
  authSeed?: CloudAuthProfileSeed,
): Promise<CloudUserSnapshot> {
  updateCloudSnapshot((prev) => ({
    ...prev,
    userId,
    email,
    syncStatus: "syncing",
    lastError: null,
  }));

  try {
    const [
      profileRes,
      prefsRes,
      recordsRes,
      notebookRes,
      collectionsRes,
      collectionItemsRes,
      sessionsRes,
      attemptsRes,
      answersRes,
      activityRes,
      eventsRes,
      userAchievementsRes,
      achievementsRes,
      placementRes,
    ] = await Promise.all([
      client.from("profiles").select("*").eq("id", userId).maybeSingle(),
      client.from("user_preferences").select("*").eq("user_id", userId).maybeSingle(),
      client.from("learning_records").select("*").eq("user_id", userId),
      client.from("notebook_entries").select("*").eq("user_id", userId),
      client.from("notebook_collections").select("*").eq("user_id", userId).order("created_at"),
      client.from("notebook_collection_items").select("*").eq("user_id", userId),
      client
        .from("study_sessions")
        .select("*")
        .eq("user_id", userId)
        .order("started_at", { ascending: false })
        .limit(30),
      client
        .from("quiz_attempts")
        .select("*")
        .eq("user_id", userId)
        .order("completed_at", { ascending: false })
        .limit(30),
      client
        .from("quiz_answers")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(300),
      client
        .from("daily_activity")
        .select("*")
        .eq("user_id", userId)
        .order("activity_date", { ascending: false })
        .limit(60),
      client
        .from("learning_events")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(100),
      client.from("user_achievements").select("*").eq("user_id", userId),
      client.from("achievements").select("id, code"),
      client
        .from("placement_test_attempts")
        .select("*")
        .eq("user_id", userId)
        .order("completed_at", { ascending: false })
        .limit(10),
    ]);

    const profile = await ensureFirstTimeCloudProfile(
      client,
      userId,
      email,
      profileRes.data,
      authSeed,
    );

    const prefRow = prefsRes.data;
    const notifRaw = (prefRow?.notification_preferences ?? {}) as Record<string, unknown>;
    const preferences: PersonalizationPreferences = prefRow
      ? {
          dailyNewWordsGoal: prefRow.daily_new_words_goal,
          dailyReviewGoal: prefRow.daily_review_goal,
          dailyStudyMinutes: prefRow.daily_study_minutes,
          preferredLearningModes:
            (prefRow.preferred_learning_modes as PersonalizationPreferences["preferredLearningModes"]) ??
            ["flashcard", "quiz", "review"],
          pronunciationAccent: prefRow.pronunciation_accent,
          preferredTopics: prefRow.preferred_topics ?? [],
          targetExam: (prefRow.target_exam as PersonalizationPreferences["targetExam"]) ?? "none",
          notificationPreferences: {
            dailyReminder: notifRaw["dailyReminder"] !== false,
            reviewAlerts: notifRaw["reviewAlerts"] !== false,
          },
        }
      : createDefaultCloudPreferences();

    const learningRecords: Record<string, LearningRecord> = {};
    for (const row of recordsRes.data ?? []) {
      learningRecords[row.vocabulary_id] = {
        vocabularyId: row.vocabulary_id,
        userId: row.user_id,
        status: row.status,
        firstStudiedAt: row.first_studied_at,
        lastReviewedAt: row.last_reviewed_at,
        nextReviewAt: row.next_review_at,
        reviewCount: row.review_count,
        correctCount: row.correct_count,
        incorrectCount: row.incorrect_count,
        intervalDays: row.interval_days,
        consecutiveSuccesses: row.consecutive_successes,
        lastRating: row.last_rating,
      };
    }

    const colItemsByVocab = new Map<string, string[]>();
    for (const item of collectionItemsRes.data ?? []) {
      const existing = colItemsByVocab.get(item.vocabulary_id) ?? [];
      existing.push(item.collection_id);
      colItemsByVocab.set(item.vocabulary_id, existing);
    }

    const notebookRecords: Record<string, NotebookRecord> = {};
    for (const row of notebookRes.data ?? []) {
      notebookRecords[row.vocabulary_id] = {
        userId: row.user_id,
        vocabularyId: row.vocabulary_id,
        savedAt: row.saved_at,
        note: row.note,
        collectionIds: colItemsByVocab.get(row.vocabulary_id) ?? [],
      };
    }

    const notebookCollections: NotebookCollection[] = (collectionsRes.data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      ...(row.description ? { description: row.description } : {}),
      createdAt: row.created_at,
    }));

    const studySessions: StudySession[] = (sessionsRes.data ?? []).map((row) => {
      const stateObj = (row.session_state ?? {}) as Record<string, unknown>;
      return {
        id: row.id,
        kind: row.session_type === "review" ? "review" : row.session_type === "quiz" ? "quiz" : "flashcard",
        deckId: typeof stateObj["deckId"] === "string" ? stateObj["deckId"] : `deck-${row.source}`,
        source: (row.source as StudySession["source"]) ?? "all",
        title: typeof stateObj["title"] === "string" ? stateObj["title"] : "Phiên học Flashcard",
        itemIds: row.vocabulary_ids ?? [],
        completedItemIds: Array.isArray(stateObj["completedItemIds"])
          ? (stateObj["completedItemIds"] as string[])
          : [],
        rememberedIds: Array.isArray(stateObj["rememberedIds"])
          ? (stateObj["rememberedIds"] as string[])
          : [],
        reviewAgainIds: Array.isArray(stateObj["reviewAgainIds"])
          ? (stateObj["reviewAgainIds"] as string[])
          : [],
        ratingsByWordId: (stateObj["ratingsByWordId"] as StudySession["ratingsByWordId"]) ?? {},
        currentIndex: row.current_position,
        rewardClaimed: Boolean(stateObj["rewardClaimed"]) || row.status === "completed",
        startedAt: row.started_at,
        completedAt: row.completed_at,
      };
    });

    const activeFlashcardSession =
      studySessions.find((s) => s.kind === "flashcard" && !s.completedAt) ?? null;
    const studySessionHistory = studySessions.filter((s) => Boolean(s.completedAt));

    const answersByAttempt = new Map<string, QuizAttempt["answers"]>();
    for (const ans of answersRes.data ?? []) {
      const list = answersByAttempt.get(ans.attempt_id) ?? [];
      list.push({
        questionId: ans.question_id,
        wordId: ans.vocabulary_id,
        vocabularyId: ans.vocabulary_id,
        ...(ans.meaning_id ? { meaningId: ans.meaning_id } : {}),
        kind: ans.question_type as QuizAttempt["answers"][number]["kind"],
        prompt: ans.prompt,
        userAnswer: ans.selected_answer,
        correctAnswer: ans.correct_answer,
        ...(ans.explanation ? { explanation: ans.explanation } : {}),
        isCorrect: ans.is_correct,
        skipped: ans.is_skipped,
      });
      answersByAttempt.set(ans.attempt_id, list);
    }

    const quizAttempts: QuizAttempt[] = (attemptsRes.data ?? []).map((row) => {
      const accuracyPercent =
        row.total_questions > 0
          ? Math.round((row.correct_answers / row.total_questions) * 100)
          : 0;
      return {
        id: row.id,
        title: row.title,
        seed: Number(row.seed ?? 0),
        score: row.correct_answers,
        incorrectCount: row.incorrect_answers,
        skippedCount: row.skipped_answers,
        totalQuestions: row.total_questions,
        accuracyPercent,
        durationMs: (row.duration_seconds ?? 0) * 1000,
        xpEarned: row.xp_earned ?? 0,
        answers: answersByAttempt.get(row.id) ?? [],
        completedAt: row.completed_at,
      };
    });

    const activities: LearningActivity[] = (activityRes.data ?? []).map((row) => ({
      dateKey: row.activity_date,
      wordsCount: row.new_words_studied + row.words_reviewed + row.quiz_questions_answered,
      xpEarned: row.xp_earned,
      sessionsCount: row.sessions_count,
    }));

    const reviewEvents: ReviewEvent[] = [];
    const activityLogs: ActivityLogEntry[] = [];
    for (const ev of eventsRes.data ?? []) {
      if (ev.rating) {
        reviewEvents.push({
          id: ev.id,
          wordId: ev.vocabulary_id,
          rating: ev.rating,
          previousStatus: "learning",
          nextStatus: "learning",
          reviewedAt: ev.created_at,
          nextReviewAt: ev.created_at,
          intervalDays: 1,
        });
      }
      const meta = (ev.metadata ?? {}) as Record<string, unknown>;
      activityLogs.push({
        id: ev.id,
        kind: ev.event_type,
        title:
          typeof meta["logTitle"] === "string"
            ? meta["logTitle"]
            : `Hoạt động ${ev.event_type} (${ev.vocabulary_id})`,
        xpEarned: ev.xp_earned,
        wordsCount: 1,
        createdAt: ev.created_at,
      });
    }

    const codeById = new Map((achievementsRes.data ?? []).map((a) => [a.id, a.code]));
    const unlockedAchievementCodes = (userAchievementsRes.data ?? [])
      .map((ua) => codeById.get(ua.achievement_id))
      .filter((code): code is string => Boolean(code));

    const placementHistory: PlacementTestResult[] = (placementRes.data ?? []).map((row) => {
      const details = (row.assessment_details ?? {}) as Record<string, unknown>;
      return {
        id: row.id,
        estimatedLevel: (row.estimated_level === "TOEIC" ? "B1" : row.estimated_level) as
          | "A1"
          | "A2"
          | "B1",
        score: row.score,
        totalQuestions: row.total_questions,
        accuracyPercent:
          row.total_questions > 0 ? Math.round((row.score / row.total_questions) * 100) : 0,
        breakdownByLevel: (details["breakdownByLevel"] as PlacementTestResult["breakdownByLevel"]) ?? {
          A1: { correct: 0, total: 0, accuracyPercent: 0 },
          A2: { correct: 0, total: 0, accuracyPercent: 0 },
          B1: { correct: 0, total: 0, accuracyPercent: 0 },
        },
        disclaimer:
          typeof details["disclaimer"] === "string"
            ? details["disclaimer"]
            : "Trình độ từ vựng ước lượng từ bộ VocabUp.",
        completedAt: row.completed_at,
      };
    });

    snapshot = {
      userId,
      email,
      hydrated: true,
      syncStatus: pendingQueue.length > 0 ? "pending" : "synced",
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
      pendingCount: pendingQueue.length,
      profile,
      preferences,
      learningRecords,
      notebookRecords,
      notebookCollections,
      activeFlashcardSession,
      studySessionHistory,
      completedSessionIds: studySessionHistory.map((s) => s.id),
      reviewEvents,
      quizAttempts,
      activities,
      activityLogs,
      unlockedAchievementCodes,
      placementHistory,
    };

    notifyCloudListeners();
    return snapshot;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Không thể tải dữ liệu từ Supabase.";
    updateCloudSnapshot((prev) => ({
      ...prev,
      hydrated: true,
      syncStatus: "error",
      lastError: msg,
    }));
    return snapshot;
  }
}

export function detectLocalMigrationCandidate(userEmail: string, cloudUserId: string): LocalMigrationSummary | null {
  if (typeof window === "undefined") return null;
  if (window.localStorage.getItem(`${MIGRATION_DONE_PREFIX}${cloudUserId}`) === "done") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const envelope = JSON.parse(raw) as Partial<VocabUpStorageEnvelope>;
    if (envelope.version !== 2 || !envelope.users) return null;

    // Only consider guest-local or same email's local namespace (never another user's local data)
    const emailNamespace = deriveUserIdFromEmail(userEmail);
    const candidateIds = [emailNamespace, "guest-local"];

    for (const sourceId of candidateIds) {
      const userState = envelope.users[sourceId];
      if (!userState) continue;
      const lrCount = Object.keys(userState.learningRecords ?? {}).length;
      const nbCount = Object.keys(userState.notebookRecords ?? {}).length;
      const qaCount = (userState.quizAttempts ?? []).length;
      const actCount = (userState.activities ?? []).length;
      if (lrCount > 0 || nbCount > 0 || qaCount > 0 || actCount > 0) {
        return {
          sourceUserId: sourceId,
          learningRecordsCount: lrCount,
          notebookCount: nbCount,
          quizAttemptsCount: qaCount,
          activitiesCount: actCount,
          hasData: true,
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function dismissLocalMigration(cloudUserId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${MIGRATION_DONE_PREFIX}${cloudUserId}`, "done");
  } catch {
    // Ignore storage errors
  }
}

export async function migrateLocalProgressToSupabase(
  client: TypedSupabaseClient,
  cloudUserId: string,
  sourceLocalUserId: string,
): Promise<{ ok: boolean; migratedWords: number; error: string | null }> {
  if (typeof window === "undefined") {
    return { ok: false, migratedWords: 0, error: "Chỉ hỗ trợ di chuyển trên trình duyệt." };
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ok: true, migratedWords: 0, error: null };
    const envelope = JSON.parse(raw) as VocabUpStorageEnvelope;
    const localUser = envelope.users[sourceLocalUserId];
    if (!localUser) return { ok: true, migratedWords: 0, error: null };

    const store = getVocabularyStoreSnapshot();
    const isValidVocab = (id: string) =>
      store.status !== "ready" || store.indexes.byId.has(id);

    const recordUpserts = Object.values(localUser.learningRecords ?? {})
      .filter((rec) => isValidVocab(rec.vocabularyId))
      .map((localRec) => {
        const merged = resolveLearningRecordConflict(snapshot.learningRecords[localRec.vocabularyId], {
          ...localRec,
          userId: cloudUserId,
          status: deriveMasteryStatus({
            reviewCount: localRec.reviewCount,
            correctCount: localRec.correctCount,
            consecutiveSuccesses: localRec.consecutiveSuccesses,
            intervalDays: localRec.intervalDays,
          }),
        });
        return {
          user_id: cloudUserId,
          vocabulary_id: merged.vocabularyId,
          status: merged.status,
          first_studied_at: merged.firstStudiedAt,
          last_reviewed_at: merged.lastReviewedAt,
          next_review_at: merged.nextReviewAt,
          review_count: merged.reviewCount,
          correct_count: merged.correctCount,
          incorrect_count: merged.incorrectCount,
          interval_days: merged.intervalDays,
          consecutive_successes: merged.consecutiveSuccesses,
          last_rating: merged.lastRating,
        };
      });

    if (recordUpserts.length > 0) {
      const { error: lrErr } = await client
        .from("learning_records")
        .upsert(recordUpserts, { onConflict: "user_id,vocabulary_id" });
      if (lrErr) throw lrErr;
    }

    const notebookUpserts = Object.values(localUser.notebookRecords ?? {})
      .filter((nb) => isValidVocab(nb.vocabularyId))
      .map((nb) => ({
        user_id: cloudUserId,
        vocabulary_id: nb.vocabularyId,
        note: nb.note,
        saved_at: nb.savedAt,
      }));

    if (notebookUpserts.length > 0) {
      const { error: nbErr } = await client
        .from("notebook_entries")
        .upsert(notebookUpserts, { onConflict: "user_id,vocabulary_id" });
      if (nbErr) throw nbErr;
    }

    for (const act of localUser.activities ?? []) {
      const { error: actErr } = await client.from("daily_activity").upsert(
        {
          user_id: cloudUserId,
          activity_date: act.dateKey,
          words_reviewed: act.wordsCount,
          xp_earned: act.xpEarned,
          sessions_count: act.sessionsCount,
        },
        { onConflict: "user_id,activity_date" },
      );
      if (actErr) throw actErr;
    }

    for (const attempt of localUser.quizAttempts ?? []) {
      const validAnswers = attempt.answers.filter((a) => isValidVocab(a.vocabularyId));
      await client.rpc("submit_quiz_attempt_tx", {
        p_attempt_id: `migrated-${cloudUserId.slice(0, 8)}-${attempt.id}`,
        p_quiz_type: "migrated",
        p_title: attempt.title,
        p_seed: attempt.seed,
        p_total_questions: attempt.totalQuestions,
        p_correct_answers: attempt.score,
        p_incorrect_answers: attempt.incorrectCount,
        p_skipped_answers: attempt.skippedCount,
        p_duration_seconds: Math.round(attempt.durationMs / 1000),
        p_xp_earned: attempt.xpEarned,
        p_activity_date: getLocalDateKey(new Date(attempt.completedAt)),
        p_answers: validAnswers as unknown as Json,
        p_record_updates: [] as unknown as Json,
      });
    }

    // Clear source local bucket ONLY after cloud migration succeeded completely
    const nextEnvelope: VocabUpStorageEnvelope = {
      version: 2,
      users: {
        ...envelope.users,
        [sourceLocalUserId]: createEmptyUserState(),
      },
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextEnvelope));
    window.localStorage.setItem(`${MIGRATION_DONE_PREFIX}${cloudUserId}`, "done");

    await hydrateCloudUser(client, cloudUserId, snapshot.email);

    return {
      ok: true,
      migratedWords: recordUpserts.length + notebookUpserts.length,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      migratedWords: 0,
      error: err instanceof Error ? err.message : "Không thể nhập dữ liệu cục bộ lên Supabase.",
    };
  }
}
