import { getLocalDateKey } from "@/features/shared/date";
import { getCurrentAuthSession } from "@/features/shared/demo-auth";
import { deriveMasteryStatus } from "@/features/shared/learning-rules";
import type {
  ActivityLogEntry,
  LearningActivity,
  LearningRecord,
  NotebookCollection,
  NotebookRecord,
  QuizAttempt,
  ReviewEvent,
  StudySession,
  UserPreferences,
} from "@/features/shared/types";

export const STORAGE_KEY = "vocabup:phase2:state:v2";
const LEGACY_V1_KEY = "vocabup:phase2:state:v1";
const LEGACY_FAVORITES_KEY = "vocabup:favorites:v1";
const LEGACY_XP_KEY = "vocabup:bonus-xp:v1";

/**
 * Legacy fixture word-ID to official VocabUp dataset ID mapping for seamless v1 -> v2 migration.
 */
const LEGACY_WORD_ID_ALIASES: Record<string, string> = {
  abandon: "word_000001",
  boil: "word_000361",
  fresh: "word_001299",
  ingredient: "word_001609",
  spicy: "word_002917",
  greet: "word_001407",
  polite: "word_002309",
  habit: "word_001441",
  schedule: "word_002694",
  luggage: "word_001850",
  departure: "word_000837",
  reserve: "word_002546",
  discount: "word_000903",
  receipt: "word_002500",
  affordable: "word_000060",
  deadline: "word_000798",
  efficient: "word_000999",
  reliable: "word_002527",
  agenda: "word_000072",
  negotiate: "word_002037",
  confirm: "word_000637",
  attachment: "word_000222",
};

export interface UserPersistedState {
  preferences: UserPreferences;
  learningRecords: Record<string, LearningRecord>;
  notebookRecords: Record<string, NotebookRecord>;
  notebookCollections: NotebookCollection[];
  activeFlashcardSession: StudySession | null;
  completedSessionIds: string[];
  studySessionHistory: StudySession[];
  reviewEvents: ReviewEvent[];
  quizAttempts: QuizAttempt[];
  activities: LearningActivity[];
  activityLogs: ActivityLogEntry[];
}

export interface VocabUpStorageEnvelope {
  version: 2;
  users: Record<string, UserPersistedState>;
}

export interface VocabUpPersistedState extends UserPersistedState {
  version: 2;
  userId: string;
}

type StateListener = () => void;

const listeners = new Set<StateListener>();
let memoryEnvelope: VocabUpStorageEnvelope | null = null;
let lastStorageError: string | null = null;
let hydratedFromBrowser = false;

export function createDefaultPreferences(preferredLevel: UserPreferences["preferredLevel"] = "A1"): UserPreferences {
  return {
    dailyGoalWords: 10,
    preferredLevel,
    accent: "en-US",
    defaultSessionSize: 10,
  };
}

export function createEmptyUserState(
  preferredLevel: UserPreferences["preferredLevel"] = "A1",
): UserPersistedState {
  return {
    preferences: createDefaultPreferences(preferredLevel),
    learningRecords: {},
    notebookRecords: {},
    notebookCollections: [
      {
        id: "col-important",
        name: "Từ vựng trọng tâm",
        description: "Các từ cần ghi nhớ ưu tiên",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "col-toeic",
        name: "Ôn thi TOEIC",
        description: "Từ vựng công sở & thương mại",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ],
    activeFlashcardSession: null,
    completedSessionIds: [],
    studySessionHistory: [],
    reviewEvents: [],
    quizAttempts: [],
    activities: [],
    activityLogs: [],
  };
}

export function createSeedEnvelope(): VocabUpStorageEnvelope {
  return {
    version: 2,
    users: {},
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidUserState(value: unknown): value is UserPersistedState {
  if (!isRecord(value)) return false;
  return (
    isRecord(value["learningRecords"]) &&
    isRecord(value["notebookRecords"]) &&
    Array.isArray(value["notebookCollections"]) &&
    Array.isArray(value["completedSessionIds"]) &&
    Array.isArray(value["reviewEvents"]) &&
    Array.isArray(value["quizAttempts"]) &&
    Array.isArray(value["activities"]) &&
    Array.isArray(value["activityLogs"])
  );
}

function isValidEnvelope(value: unknown): value is VocabUpStorageEnvelope {
  if (!isRecord(value)) return false;
  if (value["version"] !== 2 || !isRecord(value["users"])) return false;
  return Object.values(value["users"]).every(isValidUserState);
}

export function mapLegacyWordId(rawId: string): string {
  return LEGACY_WORD_ID_ALIASES[rawId] ?? rawId;
}

function migrateLegacyV1State(rawV1: unknown, userId: string): UserPersistedState | null {
  if (!isRecord(rawV1) || rawV1["version"] !== 1) return null;
  const userState = createEmptyUserState();

  const legacyProgress = isRecord(rawV1["wordProgress"]) ? rawV1["wordProgress"] : {};
  for (const [rawId, val] of Object.entries(legacyProgress)) {
    if (!isRecord(val)) continue;
    const vocabularyId = mapLegacyWordId(rawId);
    const correctCount = typeof val["correctCount"] === "number" ? val["correctCount"] : 0;
    const lastReviewedAt =
      typeof val["lastReviewedAt"] === "string" ? val["lastReviewedAt"] : null;
    const nextReviewAt = typeof val["nextReviewAt"] === "string" ? val["nextReviewAt"] : null;
    const reviewCount = correctCount > 0 || lastReviewedAt ? Math.max(1, correctCount) : 0;
    const intervalDays = correctCount >= 2 ? 3 : correctCount === 1 ? 1 : 0;

    if (reviewCount > 0 || lastReviewedAt) {
      userState.learningRecords[vocabularyId] = {
        vocabularyId,
        userId,
        status: deriveMasteryStatus({
          reviewCount,
          correctCount,
          consecutiveSuccesses: correctCount,
          intervalDays,
        }),
        firstStudiedAt: lastReviewedAt,
        lastReviewedAt,
        nextReviewAt,
        reviewCount,
        correctCount,
        incorrectCount: 0,
        intervalDays,
        consecutiveSuccesses: correctCount,
        lastRating: null,
      };
    }

    if (val["saved"] === true) {
      userState.notebookRecords[vocabularyId] = {
        userId,
        vocabularyId,
        savedAt: lastReviewedAt ?? new Date().toISOString(),
        note: "",
        collectionIds: [],
      };
    }
  }

  if (Array.isArray(rawV1["activities"])) {
    userState.activities = rawV1["activities"] as LearningActivity[];
  }
  if (Array.isArray(rawV1["activityLogs"])) {
    userState.activityLogs = rawV1["activityLogs"] as ActivityLogEntry[];
  }
  if (Array.isArray(rawV1["quizAttempts"])) {
    userState.quizAttempts = rawV1["quizAttempts"] as QuizAttempt[];
  }
  if (Array.isArray(rawV1["reviewEvents"])) {
    userState.reviewEvents = rawV1["reviewEvents"] as ReviewEvent[];
  }
  if (Array.isArray(rawV1["completedSessionIds"])) {
    userState.completedSessionIds = rawV1["completedSessionIds"] as string[];
  }

  return userState;
}

function migrateLegacyKeysIntoUser(
  userState: UserPersistedState,
  userId: string,
  todayKey: string,
): { state: UserPersistedState; migrated: boolean } {
  if (typeof window === "undefined") return { state: userState, migrated: false };

  let migrated = false;
  const nextNotebook = { ...userState.notebookRecords };
  const nextActivities = [...userState.activities];

  try {
    const rawFavorites = window.localStorage.getItem(LEGACY_FAVORITES_KEY);
    if (rawFavorites) {
      const parsed: unknown = JSON.parse(rawFavorites);
      if (Array.isArray(parsed)) {
        for (const rawId of parsed) {
          if (typeof rawId === "string" && rawId.trim().length > 0) {
            const vocabularyId = mapLegacyWordId(rawId);
            if (!nextNotebook[vocabularyId]) {
              nextNotebook[vocabularyId] = {
                userId,
                vocabularyId,
                savedAt: new Date().toISOString(),
                note: "",
                collectionIds: [],
              };
            }
            migrated = true;
          }
        }
      }
    }
  } catch {
    // Ignore malformed legacy favorites
  }

  try {
    const legacyGoalKey = `vocabup:daily-progress:${todayKey}`;
    const rawDaily = window.localStorage.getItem(legacyGoalKey);
    const parsedDaily = Number(rawDaily);
    if (Number.isFinite(parsedDaily) && parsedDaily > 0) {
      const idx = nextActivities.findIndex((item) => item.dateKey === todayKey);
      if (idx >= 0 && nextActivities[idx]) {
        nextActivities[idx] = {
          ...nextActivities[idx],
          wordsCount: Math.max(nextActivities[idx].wordsCount, parsedDaily),
        };
      } else {
        nextActivities.push({
          dateKey: todayKey,
          wordsCount: parsedDaily,
          xpEarned: 0,
          sessionsCount: 1,
        });
      }
      migrated = true;
    }
  } catch {
    // Ignore malformed legacy daily progress
  }

  try {
    const rawXp = window.localStorage.getItem(LEGACY_XP_KEY);
    const parsedXp = Number(rawXp);
    if (Number.isFinite(parsedXp) && parsedXp > 0) {
      const idx = nextActivities.findIndex((item) => item.dateKey === todayKey);
      if (idx >= 0 && nextActivities[idx]) {
        nextActivities[idx] = {
          ...nextActivities[idx],
          xpEarned: nextActivities[idx].xpEarned + parsedXp,
        };
      } else {
        nextActivities.push({
          dateKey: todayKey,
          wordsCount: 0,
          xpEarned: parsedXp,
          sessionsCount: 0,
        });
      }
      migrated = true;
    }
  } catch {
    // Ignore malformed legacy XP
  }

  if (!migrated) return { state: userState, migrated: false };

  return {
    migrated: true,
    state: {
      ...userState,
      notebookRecords: nextNotebook,
      activities: nextActivities,
    },
  };
}

function readEnvelopeFromLocalStorage(): VocabUpStorageEnvelope {
  const todayKey = getLocalDateKey();
  const auth = getCurrentAuthSession();
  const envelope = createSeedEnvelope();

  if (typeof window === "undefined") {
    return envelope;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // Check legacy v1 key or legacy favorites/xp keys
      const rawV1 = window.localStorage.getItem(LEGACY_V1_KEY);
      let baseUser = createEmptyUserState(auth.preferredLevel);
      let migrated = false;

      if (rawV1) {
        try {
          const parsedV1: unknown = JSON.parse(rawV1);
          const v1User = migrateLegacyV1State(parsedV1, auth.userId);
          if (v1User) {
            baseUser = v1User;
            migrated = true;
          }
        } catch {
          // Ignore malformed v1 data
        }
      }

      const legacyResult = migrateLegacyKeysIntoUser(baseUser, auth.userId, todayKey);
      if (legacyResult.migrated || migrated) {
        envelope.users[auth.userId] = legacyResult.state;
      }
      lastStorageError = null;
      return envelope;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!isValidEnvelope(parsed)) {
      lastStorageError = "Dữ liệu lưu cục bộ không hợp lệ, đã khôi phục dữ liệu mặc định.";
      return envelope;
    }

    lastStorageError = null;
    return parsed;
  } catch {
    lastStorageError = "Không thể đọc dữ liệu đã lưu (JSON lỗi), đã khôi phục mặc định.";
    return envelope;
  }
}

function writeEnvelopeToLocalStorage(envelope: VocabUpStorageEnvelope): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope));
  } catch {
    lastStorageError = "Không thể ghi dữ liệu vào bộ nhớ trình duyệt (có thể đã đầy dung lượng).";
  }
}

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

function getEnvelope(): VocabUpStorageEnvelope {
  if (typeof window === "undefined") {
    if (!memoryEnvelope) {
      memoryEnvelope = createSeedEnvelope();
    }
    return memoryEnvelope;
  }
  if (!hydratedFromBrowser || !memoryEnvelope) {
    return hydrateEnvelopeIfNeeded();
  }
  return memoryEnvelope;
}

export function hydrateEnvelopeIfNeeded(): VocabUpStorageEnvelope {
  if (typeof window === "undefined") {
    if (!memoryEnvelope) {
      memoryEnvelope = createSeedEnvelope();
    }
    return memoryEnvelope;
  }

  if (!hydratedFromBrowser) {
    hydratedFromBrowser = true;
    memoryEnvelope = readEnvelopeFromLocalStorage();
    notifyListeners();
  }

  return memoryEnvelope ?? createSeedEnvelope();
}

export function hydrateStorageIfNeeded(): VocabUpPersistedState {
  hydrateEnvelopeIfNeeded();
  return getPersistedState();
}

export function getPersistedState(): VocabUpPersistedState {
  const envelope = getEnvelope();
  const auth = getCurrentAuthSession();
  const userState = envelope.users[auth.userId] ?? createEmptyUserState(auth.preferredLevel);

  return {
    version: 2,
    userId: auth.userId,
    ...userState,
    preferences: {
      ...createDefaultPreferences(auth.preferredLevel),
      ...userState.preferences,
    },
    studySessionHistory: userState.studySessionHistory ?? [],
  };
}

export function updatePersistedState(
  updater: (prev: VocabUpPersistedState) => VocabUpPersistedState,
): VocabUpPersistedState {
  const current = getPersistedState();
  const next = updater(current);
  const envelope = getEnvelope();

  const { version: _v, userId: _uid, ...userFields } = next;
  const nextEnvelope: VocabUpStorageEnvelope = {
    version: 2,
    users: {
      ...envelope.users,
      [current.userId]: userFields,
    },
  };

  memoryEnvelope = nextEnvelope;
  hydratedFromBrowser = typeof window !== "undefined";
  writeEnvelopeToLocalStorage(nextEnvelope);
  notifyListeners();
  return next;
}

export function resetDemoState(): VocabUpPersistedState {
  const auth = getCurrentAuthSession();
  const envelope = getEnvelope();
  const emptyUser = createEmptyUserState(auth.preferredLevel);
  const nextEnvelope: VocabUpStorageEnvelope = {
    version: 2,
    users: {
      ...envelope.users,
      [auth.userId]: emptyUser,
    },
  };

  memoryEnvelope = nextEnvelope;
  lastStorageError = null;
  if (typeof window !== "undefined") {
    hydratedFromBrowser = true;
    try {
      window.localStorage.removeItem(LEGACY_FAVORITES_KEY);
      window.localStorage.removeItem(LEGACY_XP_KEY);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextEnvelope));
    } catch {
      lastStorageError = "Không thể đặt lại bộ nhớ trình duyệt.";
    }
  }
  notifyListeners();
  return {
    version: 2,
    userId: auth.userId,
    ...emptyUser,
  };
}

export function resetStorageForTests(): void {
  memoryEnvelope = null;
  hydratedFromBrowser = false;
  lastStorageError = null;
}

export function getLastStorageError(): string | null {
  return lastStorageError;
}

export function subscribePersistedState(listener: StateListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function upsertTodayActivity(
  activities: LearningActivity[],
  delta: { wordsCount: number; xpEarned: number; sessionsCount: number },
  todayKey: string = getLocalDateKey(),
): LearningActivity[] {
  const existingIndex = activities.findIndex((item) => item.dateKey === todayKey);
  if (existingIndex === -1) {
    return [
      ...activities,
      {
        dateKey: todayKey,
        wordsCount: Math.max(0, delta.wordsCount),
        xpEarned: Math.max(0, delta.xpEarned),
        sessionsCount: Math.max(0, delta.sessionsCount),
      },
    ];
  }

  return activities.map((item, idx) =>
    idx === existingIndex
      ? {
          ...item,
          wordsCount: item.wordsCount + Math.max(0, delta.wordsCount),
          xpEarned: item.xpEarned + Math.max(0, delta.xpEarned),
          sessionsCount: item.sessionsCount + Math.max(0, delta.sessionsCount),
        }
      : item,
  );
}
