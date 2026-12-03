import { apiRequest } from "@/features/api/http-client";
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
import { getVocabularyStoreSnapshot } from "@/features/vocabulary/vocabulary.loader";

export type CloudSyncStatus = "idle" | "syncing" | "synced" | "pending" | "error";

export interface PendingSyncOperation {
  id: string;
  kind: "rpc" | "upsert" | "delete";
  description: string;
  run: () => Promise<void>;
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

const MIGRATION_DONE_PREFIX = "vocabup:api:migrated:v1:";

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
let hydrateInFlight: { userId: string; promise: Promise<CloudUserSnapshot> } | null = null;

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
  hydrateInFlight = null;
  snapshot = createEmptySnapshot();
  notifyCloudListeners();
}

export async function enqueueCloudMutation(op: PendingSyncOperation): Promise<boolean> {
  if (!snapshot.userId) return false;

  updateCloudSnapshot((prev) => ({
    ...prev,
    syncStatus: "syncing",
    lastError: null,
  }));

  try {
    await op.run();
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
    const msg = err instanceof Error ? err.message : "Lỗi đồng bộ dữ liệu lên máy chủ.";
    updateCloudSnapshot((prev) => ({
      ...prev,
      syncStatus: "pending",
      lastError: `${op.description}: ${msg}`,
      pendingCount: pendingQueue.length,
    }));
    return false;
  }
}

export async function flushPendingCloudMutations(): Promise<number> {
  if (!snapshot.userId || pendingQueue.length === 0) return 0;

  let flushed = 0;
  updateCloudSnapshot((prev) => ({ ...prev, syncStatus: "syncing", lastError: null }));

  while (pendingQueue.length > 0) {
    const nextOp = pendingQueue[0];
    if (!nextOp) break;
    try {
      await nextOp.run();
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

interface HydrateApiResponse {
  userId: string;
  email: string;
  profile: {
    id: string;
    displayName: string;
    avatarUrl: string | null;
    englishLevel: UserProfile["englishLevel"];
    targetLevel: UserProfile["targetLevel"];
    learningPurpose: string | null;
    timezone: string;
    onboardingCompleted: boolean;
    createdAt: string;
    updatedAt: string;
  } | null;
  preferences: {
    dailyNewWordsGoal: number;
    dailyReviewGoal: number;
    dailyStudyMinutes: number;
    preferredLearningModes: string[];
    pronunciationAccent: PersonalizationPreferences["pronunciationAccent"];
    preferredTopics: string[];
    targetExam: string | null;
    notificationPreferences: Record<string, unknown>;
  } | null;
  learningRecords: Array<{
    vocabularyId: string;
    userId: string;
    status: LearningRecord["status"];
    firstStudiedAt: string | null;
    lastReviewedAt: string | null;
    nextReviewAt: string | null;
    reviewCount: number;
    correctCount: number;
    incorrectCount: number;
    intervalDays: number;
    consecutiveSuccesses: number;
    lastRating: LearningRecord["lastRating"];
  }>;
  notebookEntries: Array<{
    userId: string;
    vocabularyId: string;
    savedAt: string;
    note: string;
  }>;
  notebookCollections: Array<{
    id: string;
    name: string;
    description: string | null;
    createdAt: string;
  }>;
  collectionItems: Array<{
    collectionId: string;
    vocabularyId: string;
  }>;
  studySessions: Array<{
    id: string;
    sessionType: string;
    source: string;
    vocabularyIds: string[];
    currentPosition: number;
    status: string;
    startedAt: string;
    completedAt: string | null;
    sessionState: Record<string, unknown>;
  }>;
  quizAttempts: Array<{
    id: string;
    title: string;
    seed: number;
    totalQuestions: number;
    correctAnswers: number;
    incorrectAnswers: number;
    skippedAnswers: number;
    durationSeconds: number;
    xpEarned: number;
    completedAt: string;
  }>;
  quizAnswers: Array<{
    attemptId: string;
    questionId: string;
    vocabularyId: string;
    meaningId: string | null;
    questionType: string;
    prompt: string;
    selectedAnswer: string;
    correctAnswer: string;
    explanation: string | null;
    isCorrect: boolean;
    isSkipped: boolean;
  }>;
  dailyActivities: Array<{
    activityDate: string;
    newWordsStudied: number;
    wordsReviewed: number;
    quizQuestionsAnswered: number;
    xpEarned: number;
    sessionsCount: number;
  }>;
  learningEvents: Array<{
    id: string;
    vocabularyId: string;
    eventType: ActivityLogEntry["kind"];
    rating: ReviewEvent["rating"] | null;
    xpEarned: number;
    metadata: Record<string, unknown>;
    createdAt: string;
  }>;
  userAchievements: Array<{ achievementId: string }>;
  achievements: Array<{ id: string; code: string }>;
  placementAttempts: Array<{
    id: string;
    estimatedLevel: string;
    score: number;
    totalQuestions: number;
    assessmentDetails: Record<string, unknown>;
    completedAt: string;
  }>;
}

export async function hydrateCloudUser(
  userId: string,
  email: string,
  options: { force?: boolean } = {},
): Promise<CloudUserSnapshot> {
  if (
    !options.force &&
    snapshot.userId === userId &&
    snapshot.hydrated &&
    snapshot.syncStatus === "synced"
  ) {
    return snapshot;
  }

  if (hydrateInFlight && hydrateInFlight.userId === userId) {
    return hydrateInFlight.promise;
  }

  updateCloudSnapshot((prev) => ({
    ...prev,
    userId,
    email,
    syncStatus: "syncing",
    lastError: null,
  }));

  const promise = (async () => {
    try {
      const res = await apiRequest<HydrateApiResponse>("/api/workspace/hydrate");

    const profileRow = res.profile;
    const profile: UserProfile = profileRow
      ? {
          id: profileRow.id,
          displayName: profileRow.displayName,
          avatarUrl: profileRow.avatarUrl,
          englishLevel: profileRow.englishLevel,
          targetLevel: profileRow.targetLevel,
          learningPurpose: (profileRow.learningPurpose as UserProfile["learningPurpose"]) ?? "general",
          timezone: profileRow.timezone,
          onboardingCompleted: profileRow.onboardingCompleted,
          createdAt: profileRow.createdAt,
          updatedAt: profileRow.updatedAt,
        }
      : createDefaultCloudProfile(userId, email.split("@")[0] || "Học viên VocabUp");

    const prefRow = res.preferences;
    const notifRaw = (prefRow?.notificationPreferences ?? {}) as Record<string, unknown>;
    const preferences: PersonalizationPreferences = prefRow
      ? {
          dailyNewWordsGoal: prefRow.dailyNewWordsGoal,
          dailyReviewGoal: prefRow.dailyReviewGoal,
          dailyStudyMinutes: prefRow.dailyStudyMinutes,
          preferredLearningModes:
            (prefRow.preferredLearningModes as PersonalizationPreferences["preferredLearningModes"]) ??
            ["flashcard", "quiz", "review"],
          pronunciationAccent: prefRow.pronunciationAccent,
          preferredTopics: prefRow.preferredTopics ?? [],
          targetExam: (prefRow.targetExam as PersonalizationPreferences["targetExam"]) ?? "none",
          notificationPreferences: {
            dailyReminder: notifRaw["dailyReminder"] !== false,
            reviewAlerts: notifRaw["reviewAlerts"] !== false,
          },
        }
      : createDefaultCloudPreferences();

    const learningRecords: Record<string, LearningRecord> = {};
    for (const row of res.learningRecords ?? []) {
      learningRecords[row.vocabularyId] = {
        vocabularyId: row.vocabularyId,
        userId: row.userId,
        status: row.status,
        firstStudiedAt: row.firstStudiedAt,
        lastReviewedAt: row.lastReviewedAt,
        nextReviewAt: row.nextReviewAt,
        reviewCount: row.reviewCount,
        correctCount: row.correctCount,
        incorrectCount: row.incorrectCount,
        intervalDays: row.intervalDays,
        consecutiveSuccesses: row.consecutiveSuccesses,
        lastRating: row.lastRating,
      };
    }

    const colItemsByVocab = new Map<string, string[]>();
    for (const item of res.collectionItems ?? []) {
      const existing = colItemsByVocab.get(item.vocabularyId) ?? [];
      existing.push(item.collectionId);
      colItemsByVocab.set(item.vocabularyId, existing);
    }

    const notebookRecords: Record<string, NotebookRecord> = {};
    for (const row of res.notebookEntries ?? []) {
      notebookRecords[row.vocabularyId] = {
        userId: row.userId,
        vocabularyId: row.vocabularyId,
        savedAt: row.savedAt,
        note: row.note,
        collectionIds: colItemsByVocab.get(row.vocabularyId) ?? [],
      };
    }

    const notebookCollections: NotebookCollection[] = (res.notebookCollections ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      ...(row.description ? { description: row.description } : {}),
      createdAt: row.createdAt,
    }));

    const studySessions: StudySession[] = (res.studySessions ?? []).map((row) => {
      const stateObj = (row.sessionState ?? {}) as Record<string, unknown>;
      return {
        id: row.id,
        kind:
          row.sessionType === "review"
            ? "review"
            : row.sessionType === "quiz"
              ? "quiz"
              : "flashcard",
        deckId: typeof stateObj["deckId"] === "string" ? stateObj["deckId"] : `deck-${row.source}`,
        source: (row.source as StudySession["source"]) ?? "all",
        title: typeof stateObj["title"] === "string" ? stateObj["title"] : "Phiên học Flashcard",
        itemIds: row.vocabularyIds ?? [],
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
        currentIndex: row.currentPosition,
        rewardClaimed: Boolean(stateObj["rewardClaimed"]) || row.status === "completed",
        startedAt: row.startedAt,
        completedAt: row.completedAt,
      };
    });

    const activeFlashcardSession =
      studySessions.find((s) => s.kind === "flashcard" && !s.completedAt) ?? null;
    const studySessionHistory = studySessions.filter((s) => Boolean(s.completedAt));

    const answersByAttempt = new Map<string, QuizAttempt["answers"]>();
    for (const ans of res.quizAnswers ?? []) {
      const list = answersByAttempt.get(ans.attemptId) ?? [];
      list.push({
        questionId: ans.questionId,
        wordId: ans.vocabularyId,
        vocabularyId: ans.vocabularyId,
        ...(ans.meaningId ? { meaningId: ans.meaningId } : {}),
        kind: ans.questionType as QuizAttempt["answers"][number]["kind"],
        prompt: ans.prompt,
        userAnswer: ans.selectedAnswer,
        correctAnswer: ans.correctAnswer,
        ...(ans.explanation ? { explanation: ans.explanation } : {}),
        isCorrect: ans.isCorrect,
        skipped: ans.isSkipped,
      });
      answersByAttempt.set(ans.attemptId, list);
    }

    const quizAttempts: QuizAttempt[] = (res.quizAttempts ?? []).map((row) => {
      const accuracyPercent =
        row.totalQuestions > 0
          ? Math.round((row.correctAnswers / row.totalQuestions) * 100)
          : 0;
      return {
        id: row.id,
        title: row.title,
        seed: Number(row.seed ?? 0),
        score: row.correctAnswers,
        incorrectCount: row.incorrectAnswers,
        skippedCount: row.skippedAnswers,
        totalQuestions: row.totalQuestions,
        accuracyPercent,
        durationMs: (row.durationSeconds ?? 0) * 1000,
        xpEarned: row.xpEarned ?? 0,
        answers: answersByAttempt.get(row.id) ?? [],
        completedAt: row.completedAt,
      };
    });

    const activities: LearningActivity[] = (res.dailyActivities ?? []).map((row) => ({
      dateKey: row.activityDate,
      wordsCount: row.newWordsStudied + row.wordsReviewed + row.quizQuestionsAnswered,
      xpEarned: row.xpEarned,
      sessionsCount: row.sessionsCount,
    }));

    const reviewEvents: ReviewEvent[] = [];
    const activityLogs: ActivityLogEntry[] = [];
    for (const ev of res.learningEvents ?? []) {
      if (ev.rating) {
        reviewEvents.push({
          id: ev.id,
          wordId: ev.vocabularyId,
          rating: ev.rating,
          previousStatus: "learning",
          nextStatus: "learning",
          reviewedAt: ev.createdAt,
          nextReviewAt: ev.createdAt,
          intervalDays: 1,
        });
      }
      const meta = (ev.metadata ?? {}) as Record<string, unknown>;
      activityLogs.push({
        id: ev.id,
        kind: ev.eventType,
        title:
          typeof meta["logTitle"] === "string"
            ? meta["logTitle"]
            : `Hoạt động ${ev.eventType} (${ev.vocabularyId})`,
        xpEarned: ev.xpEarned,
        wordsCount: 1,
        createdAt: ev.createdAt,
      });
    }

    const codeById = new Map((res.achievements ?? []).map((a) => [a.id, a.code]));
    const unlockedAchievementCodes = (res.userAchievements ?? [])
      .map((ua) => codeById.get(ua.achievementId))
      .filter((code): code is string => Boolean(code));

    const placementHistory: PlacementTestResult[] = (res.placementAttempts ?? []).map((row) => {
      const details = (row.assessmentDetails ?? {}) as Record<string, unknown>;
      const estimatedLevel = (row.estimatedLevel === "TOEIC" ? "B1" : row.estimatedLevel) as
        | "A1"
        | "A2"
        | "B1";
      const rawItems = details["answeredItems"];
      const answeredItems = Array.isArray(rawItems)
        ? (rawItems as PlacementTestResult["answeredItems"])
        : undefined;
      const recTarget = details["recommendedTargetLevel"];
      return {
        id: row.id,
        estimatedLevel,
        ...(typeof recTarget === "string"
          ? { recommendedTargetLevel: recTarget as UserProfile["targetLevel"] }
          : {}),
        score: row.score,
        totalQuestions: row.totalQuestions,
        accuracyPercent:
          row.totalQuestions > 0 ? Math.round((row.score / row.totalQuestions) * 100) : 0,
        breakdownByLevel: (details["breakdownByLevel"] as PlacementTestResult["breakdownByLevel"]) ?? {
          A1: { correct: 0, total: 0, accuracyPercent: 0 },
          A2: { correct: 0, total: 0, accuracyPercent: 0 },
          B1: { correct: 0, total: 0, accuracyPercent: 0 },
        },
        ...(answeredItems ? { answeredItems } : {}),
        disclaimer:
          typeof details["disclaimer"] === "string"
            ? details["disclaimer"]
            : "Trình độ từ vựng ước lượng từ bộ VocabUp.",
        completedAt: row.completedAt,
      };
    });

    snapshot = {
      userId: res.userId || userId,
      email: res.email || email,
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
    const msg = err instanceof Error ? err.message : "Không thể tải dữ liệu từ máy chủ.";
    updateCloudSnapshot((prev) => ({
      ...prev,
      hydrated: true,
      syncStatus: "error",
      lastError: msg,
    }));
    return snapshot;
  } finally {
    if (hydrateInFlight?.userId === userId) {
      hydrateInFlight = null;
    }
  }
  })();

  hydrateInFlight = { userId, promise };
  return promise;
}

export function detectLocalMigrationCandidate(
  userEmail: string,
  cloudUserId: string,
): LocalMigrationSummary | null {
  if (typeof window === "undefined") return null;
  if (window.localStorage.getItem(`${MIGRATION_DONE_PREFIX}${cloudUserId}`) === "done") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const envelope = JSON.parse(raw) as Partial<VocabUpStorageEnvelope>;
    if (envelope.version !== 2 || !envelope.users) return null;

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

export async function migrateLocalProgressToApi(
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

    const learningRecords = Object.values(localUser.learningRecords ?? {})
      .filter((rec) => isValidVocab(rec.vocabularyId))
      .map((localRec) => {
        const merged = resolveLearningRecordConflict(
          snapshot.learningRecords[localRec.vocabularyId],
          {
            ...localRec,
            userId: cloudUserId,
            status: deriveMasteryStatus({
              reviewCount: localRec.reviewCount,
              correctCount: localRec.correctCount,
              consecutiveSuccesses: localRec.consecutiveSuccesses,
              intervalDays: localRec.intervalDays,
            }),
          },
        );
        return {
          vocabularyId: merged.vocabularyId,
          status: merged.status,
          firstStudiedAt: merged.firstStudiedAt,
          lastReviewedAt: merged.lastReviewedAt,
          nextReviewAt: merged.nextReviewAt,
          reviewCount: merged.reviewCount,
          correctCount: merged.correctCount,
          incorrectCount: merged.incorrectCount,
          intervalDays: merged.intervalDays,
          consecutiveSuccesses: merged.consecutiveSuccesses,
          lastRating: merged.lastRating,
        };
      });

    const notebookEntries = Object.values(localUser.notebookRecords ?? {})
      .filter((nb) => isValidVocab(nb.vocabularyId))
      .map((nb) => ({
        vocabularyId: nb.vocabularyId,
        note: nb.note,
        savedAt: nb.savedAt,
      }));

    const quizAttempts = (localUser.quizAttempts ?? []).map((attempt) => ({
      attemptId: `migrated-${cloudUserId.slice(0, 8)}-${attempt.id}`,
      quizType: "migrated",
      title: attempt.title,
      seed: attempt.seed,
      totalQuestions: attempt.totalQuestions,
      correctAnswers: attempt.score,
      incorrectAnswers: attempt.incorrectCount,
      skippedAnswers: attempt.skippedCount,
      durationSeconds: Math.round(attempt.durationMs / 1000),
      xpEarned: attempt.xpEarned,
      activityDate: getLocalDateKey(new Date(attempt.completedAt)),
      answers: attempt.answers.filter((a) => isValidVocab(a.vocabularyId)),
      recordUpdates: [],
    }));

    const result = await apiRequest<{ ok: boolean; migratedWords: number }>(
      "/api/workspace/migrate-local",
      {
        method: "POST",
        body: JSON.stringify({
          learningRecords,
          notebookEntries,
          activities: localUser.activities ?? [],
          quizAttempts,
        }),
      },
    );

    const nextEnvelope: VocabUpStorageEnvelope = {
      version: 2,
      users: {
        ...envelope.users,
        [sourceLocalUserId]: createEmptyUserState(),
      },
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextEnvelope));
    window.localStorage.setItem(`${MIGRATION_DONE_PREFIX}${cloudUserId}`, "done");

    await hydrateCloudUser(cloudUserId, snapshot.email);

    return {
      ok: true,
      migratedWords: result.migratedWords,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      migratedWords: 0,
      error: err instanceof Error ? err.message : "Không thể nhập dữ liệu cục bộ lên máy chủ.",
    };
  }
}
