import { mockVocabularyRepository } from "@/features/mock/vocabulary.mock";
import { getLocalDateKey } from "@/features/shared/date";
import {
  calculateFlashcardSessionXp,
  createEmptyLearningRecord,
  isLearningRecordDue,
  scheduleLearningReview,
  toWordProgress,
} from "@/features/shared/learning-rules";
import {
  getPersistedState,
  mapLegacyWordId,
  updatePersistedState,
  upsertTodayActivity,
} from "@/features/shared/storage";
import type {
  ActivityLogEntry,
  FlashcardSourceType,
  LearningRecord,
  ReviewEvent,
  ReviewRating,
  StudySession,
  VocabularyEntry,
  VocabularyWithProgress,
} from "@/features/shared/types";
import type {
  FlashcardCompletionResult,
  FlashcardDeck,
  ReviewSubmissionResult,
  StartFlashcardOptions,
  StudyRepository,
} from "@/features/study/study.repository";
import { getVocabularyStoreSnapshot } from "@/features/vocabulary/vocabulary.loader";

function createSessionId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = copy[i];
    const b = copy[j];
    if (a !== undefined && b !== undefined) {
      copy[i] = b;
      copy[j] = a;
    }
  }
  return copy;
}

function getSourceEntries(source: FlashcardSourceType, now: Date = new Date()): VocabularyEntry[] {
  const store = getVocabularyStoreSnapshot();
  if (store.status !== "ready") return [];
  const state = getPersistedState();

  switch (source) {
    case "all":
      return [...store.entries];
    case "A1":
      return [...(store.indexes.byLevel.get("A1") ?? [])];
    case "A2":
      return [...(store.indexes.byLevel.get("A2") ?? [])];
    case "B1":
      return [...(store.indexes.byLevel.get("B1") ?? [])];
    case "TOEIC":
      return [...store.indexes.toeicCollection];
    case "saved":
      return store.entries.filter((entry) => Boolean(state.notebookRecords[entry.id]));
    case "unlearned":
      return store.entries.filter((entry) => {
        const rec = state.learningRecords[entry.id];
        return !rec || (rec.reviewCount === 0 && rec.correctCount === 0);
      });
    case "due":
      return store.entries.filter((entry) => {
        const rec = state.learningRecords[entry.id];
        return Boolean(rec && isLearningRecordDue(rec, now));
      });
    case "incorrect":
      return store.entries.filter((entry) => {
        const rec = state.learningRecords[entry.id];
        return Boolean(rec && rec.incorrectCount > 0);
      });
    default:
      return [...store.entries];
  }
}

function selectSessionIds(
  entries: VocabularyEntry[],
  options: StartFlashcardOptions = {},
): string[] {
  const state = getPersistedState();
  const size = Math.max(1, Math.min(50, options.size ?? state.preferences.defaultSessionSize ?? 10));
  const ordered = options.shuffle ? shuffleArray(entries) : entries;
  return ordered.slice(0, size).map((e) => e.id);
}

const DECK_SOURCE_MAP: Record<string, { source: FlashcardSourceType; title: string }> = {
  "deck-all": { source: "all", title: "Toàn bộ kho từ vựng" },
  "deck-a1": { source: "A1", title: "Nền tảng A1" },
  "deck-a2": { source: "A2", title: "Giao tiếp A2" },
  "deck-b1": { source: "B1", title: "Trung cấp B1" },
  "deck-toeic": { source: "TOEIC", title: "Bộ sưu tập TOEIC" },
  "deck-saved": { source: "saved", title: "Từ vựng đã lưu" },
  "deck-unlearned": { source: "unlearned", title: "Từ mới chưa học" },
  "deck-due": { source: "due", title: "Từ đến hạn ôn tập" },
  "deck-incorrect": { source: "incorrect", title: "Từ thường trả lời sai" },
};

function buildDecks(): FlashcardDeck[] {
  const store = getVocabularyStoreSnapshot();
  const state = getPersistedState();
  const now = new Date();
  const defaultSize = state.preferences.defaultSessionSize ?? 10;

  const allEntries = store.entries;
  const a1Entries = store.indexes.byLevel.get("A1") ?? [];
  const a2Entries = store.indexes.byLevel.get("A2") ?? [];
  const b1Entries = store.indexes.byLevel.get("B1") ?? [];
  const toeicEntries = store.indexes.toeicCollection;

  const savedEntries = allEntries.filter((e) => Boolean(state.notebookRecords[e.id]));
  const unlearnedEntries = allEntries.filter((e) => {
    const rec = state.learningRecords[e.id];
    return !rec || (rec.reviewCount === 0 && rec.correctCount === 0);
  });
  const dueEntries = allEntries.filter((e) => {
    const rec = state.learningRecords[e.id];
    return Boolean(rec && isLearningRecordDue(rec, now));
  });
  const incorrectEntries = allEntries.filter((e) => {
    const rec = state.learningRecords[e.id];
    return Boolean(rec && rec.incorrectCount > 0);
  });

  const makeDeck = (
    id: string,
    source: FlashcardSourceType,
    title: string,
    subtitle: string,
    level: FlashcardDeck["level"],
    pool: readonly VocabularyEntry[],
  ): FlashcardDeck => ({
    id,
    source,
    title,
    subtitle,
    level,
    totalAvailable: pool.length,
    wordIds: pool.slice(0, defaultSize).map((e) => e.id),
  });

  return [
    makeDeck(
      "deck-a1",
      "A1",
      "Nền tảng A1",
      `Cấp độ A1 · ${a1Entries.length.toLocaleString("vi-VN")} từ vựng cơ bản`,
      "A1",
      a1Entries,
    ),
    makeDeck(
      "deck-a2",
      "A2",
      "Giao tiếp A2",
      `Cấp độ A2 · ${a2Entries.length.toLocaleString("vi-VN")} từ vựng sơ cấp`,
      "A2",
      a2Entries,
    ),
    makeDeck(
      "deck-b1",
      "B1",
      "Trung cấp B1",
      `Cấp độ B1 · ${b1Entries.length.toLocaleString("vi-VN")} từ vựng trung cấp`,
      "B1",
      b1Entries,
    ),
    makeDeck(
      "deck-toeic",
      "TOEIC",
      "Bộ sưu tập TOEIC",
      `TOEIC công sở · ${toeicEntries.length.toLocaleString("vi-VN")} từ chọn lọc`,
      "TOEIC",
      toeicEntries,
    ),
    makeDeck(
      "deck-unlearned",
      "unlearned",
      "Từ mới chưa học",
      `${unlearnedEntries.length.toLocaleString("vi-VN")} từ chưa từng luyện tập`,
      "all",
      unlearnedEntries,
    ),
    makeDeck(
      "deck-due",
      "due",
      "Từ đến hạn ôn tập",
      `${dueEntries.length.toLocaleString("vi-VN")} từ cần ôn ngay theo lịch SRS`,
      "all",
      dueEntries,
    ),
    makeDeck(
      "deck-saved",
      "saved",
      "Từ đã lưu trong sổ tay",
      `${savedEntries.length.toLocaleString("vi-VN")} từ vựng cá nhân đã đánh dấu`,
      "all",
      savedEntries,
    ),
    makeDeck(
      "deck-incorrect",
      "incorrect",
      "Từ cần củng cố",
      `${incorrectEntries.length.toLocaleString("vi-VN")} từ từng trả lời sai`,
      "all",
      incorrectEntries,
    ),
    makeDeck(
      "deck-all",
      "all",
      "Toàn bộ kho từ vựng",
      `Tổng hợp ${allEntries.length.toLocaleString("vi-VN")} từ vựng VocabUp`,
      "all",
      allEntries,
    ),
  ];
}

export const mockStudyRepository: StudyRepository = {
  getDecks(): FlashcardDeck[] {
    return buildDecks();
  },

  getActiveSession(): StudySession | null {
    return getPersistedState().activeFlashcardSession;
  },

  startFlashcardSession(deckId: string, options: StartFlashcardOptions = {}): StudySession {
    const mapped = DECK_SOURCE_MAP[deckId] ?? { source: "all" as FlashcardSourceType, title: "Bộ thẻ học từ" };
    return this.startSourceSession(mapped.source, {
      ...options,
      title: mapped.title,
    });
  },

  startSourceSession(
    source: FlashcardSourceType,
    options: StartFlashcardOptions & { title?: string } = {},
  ): StudySession {
    const now = new Date();
    const entries = getSourceEntries(source, now);
    const itemIds = selectSessionIds(entries, options);
    const meta = Object.values(DECK_SOURCE_MAP).find((d) => d.source === source);

    const session: StudySession = {
      id: createSessionId(`fc-${source}`),
      kind: "flashcard",
      deckId: `deck-${source}`,
      source,
      title: options.title ?? meta?.title ?? "Phiên học Flashcard",
      itemIds,
      completedItemIds: [],
      rememberedIds: [],
      reviewAgainIds: [],
      ratingsByWordId: {},
      currentIndex: 0,
      rewardClaimed: false,
      startedAt: now.toISOString(),
      completedAt: null,
    };

    updatePersistedState((prev) => ({
      ...prev,
      activeFlashcardSession: session,
    }));

    return session;
  },

  startCustomFlashcardSession(
    wordIds: string[],
    title = "Phiên học tùy chọn",
    options: StartFlashcardOptions = {},
  ): StudySession {
    const store = getVocabularyStoreSnapshot();
    const resolvedIds: string[] = [];
    const seen = new Set<string>();

    for (const rawId of wordIds) {
      const mapped = store.indexes.byId.has(rawId) ? rawId : mapLegacyWordId(rawId);
      if (store.indexes.byId.has(mapped) && !seen.has(mapped)) {
        seen.add(mapped);
        resolvedIds.push(mapped);
      }
    }

    const ordered = options.shuffle ? shuffleArray(resolvedIds) : resolvedIds;
    const itemIds = options.size ? ordered.slice(0, options.size) : ordered;

    const session: StudySession = {
      id: createSessionId("fc-custom"),
      kind: "flashcard",
      deckId: "custom",
      source: "custom",
      title,
      itemIds,
      completedItemIds: [],
      rememberedIds: [],
      reviewAgainIds: [],
      ratingsByWordId: {},
      currentIndex: 0,
      rewardClaimed: false,
      startedAt: new Date().toISOString(),
      completedAt: null,
    };

    updatePersistedState((prev) => ({
      ...prev,
      activeFlashcardSession: session,
    }));

    return session;
  },

  recordCardRating(
    sessionId: string,
    wordId: string,
    rating: ReviewRating,
  ): StudySession | null {
    let nextSession: StudySession | null = null;
    const now = new Date();
    const nowIso = now.toISOString();

    updatePersistedState((prev) => {
      const current = prev.activeFlashcardSession;
      if (!current || current.id !== sessionId) return prev;
      if (!current.itemIds.includes(wordId)) return prev;

      const isRemembered = rating !== "again";
      const completedItemIds = current.completedItemIds.includes(wordId)
        ? current.completedItemIds
        : [...current.completedItemIds, wordId];

      const rememberedIds = isRemembered
        ? current.rememberedIds.includes(wordId)
          ? current.rememberedIds
          : [...current.rememberedIds, wordId]
        : current.rememberedIds.filter((id) => id !== wordId);

      const reviewAgainIds = !isRemembered
        ? current.reviewAgainIds.includes(wordId)
          ? current.reviewAgainIds
          : [...current.reviewAgainIds, wordId]
        : current.reviewAgainIds.filter((id) => id !== wordId);

      const currentPos = current.itemIds.indexOf(wordId);
      const nextIndex = Math.min(current.itemIds.length - 1, Math.max(0, currentPos + 1));

      nextSession = {
        ...current,
        completedItemIds,
        rememberedIds,
        reviewAgainIds,
        ratingsByWordId: {
          ...current.ratingsByWordId,
          [wordId]: rating,
        },
        currentIndex: nextIndex,
      };

      const existingRecord =
        prev.learningRecords[wordId] ?? createEmptyLearningRecord(wordId, prev.userId);
      const scheduled = scheduleLearningReview(existingRecord, rating, now);

      const event: ReviewEvent = {
        id: createSessionId("rev-fc"),
        wordId,
        rating,
        previousStatus: existingRecord.status,
        nextStatus: scheduled.record.status,
        reviewedAt: nowIso,
        nextReviewAt: scheduled.record.nextReviewAt ?? nowIso,
        intervalDays: scheduled.record.intervalDays,
      };

      return {
        ...prev,
        activeFlashcardSession: nextSession,
        learningRecords: {
          ...prev.learningRecords,
          [wordId]: scheduled.record,
        },
        reviewEvents: [event, ...prev.reviewEvents].slice(0, 200),
      };
    });

    return nextSession;
  },

  recordCardResult(
    sessionId: string,
    wordId: string,
    outcome: "remembered" | "again",
  ): StudySession | null {
    return this.recordCardRating(sessionId, wordId, outcome === "remembered" ? "good" : "again");
  },

  shuffleSessionCards(sessionId: string): StudySession | null {
    let updated: StudySession | null = null;
    updatePersistedState((prev) => {
      const current = prev.activeFlashcardSession;
      if (!current || current.id !== sessionId || current.itemIds.length <= 1) return prev;
      updated = {
        ...current,
        itemIds: shuffleArray(current.itemIds),
        currentIndex: 0,
      };
      return {
        ...prev,
        activeFlashcardSession: updated,
      };
    });
    return updated;
  },

  moveSessionIndex(sessionId: string, nextIndex: number): StudySession | null {
    let updated: StudySession | null = null;
    updatePersistedState((prev) => {
      const current = prev.activeFlashcardSession;
      if (!current || current.id !== sessionId || current.itemIds.length === 0) return prev;
      const clamped = Math.min(current.itemIds.length - 1, Math.max(0, nextIndex));
      updated = { ...current, currentIndex: clamped };
      return {
        ...prev,
        activeFlashcardSession: updated,
      };
    });
    return updated;
  },

  completeFlashcardSession(sessionId: string): FlashcardCompletionResult | null {
    let result: FlashcardCompletionResult | null = null;
    const nowIso = new Date().toISOString();
    const todayKey = getLocalDateKey();

    updatePersistedState((prev) => {
      const current = prev.activeFlashcardSession;
      if (!current || current.id !== sessionId) return prev;

      const alreadyClaimed = current.rewardClaimed || prev.completedSessionIds.includes(sessionId);
      const xpAwarded = calculateFlashcardSessionXp(current.rememberedIds.length, alreadyClaimed);

      const completedSession: StudySession = {
        ...current,
        completedAt: current.completedAt ?? nowIso,
        rewardClaimed: current.rewardClaimed || xpAwarded > 0,
      };

      result = {
        session: completedSession,
        xpAwarded,
        alreadyClaimed,
      };

      if (alreadyClaimed) {
        return {
          ...prev,
          activeFlashcardSession: completedSession,
        };
      }

      const nextCompletedIds = prev.completedSessionIds.includes(sessionId)
        ? prev.completedSessionIds
        : [...prev.completedSessionIds, sessionId];

      const nextHistory = [completedSession, ...prev.studySessionHistory].slice(0, 50);

      if (xpAwarded === 0) {
        return {
          ...prev,
          activeFlashcardSession: completedSession,
          completedSessionIds: nextCompletedIds,
          studySessionHistory: nextHistory,
        };
      }

      const logEntry: ActivityLogEntry = {
        id: createSessionId("log-fc"),
        kind: "flashcard",
        title: `Hoàn thành Flashcard "${current.title}" (${current.rememberedIds.length}/${current.itemIds.length} từ đã nhớ)`,
        xpEarned: xpAwarded,
        wordsCount: current.rememberedIds.length,
        createdAt: nowIso,
      };

      return {
        ...prev,
        activeFlashcardSession: completedSession,
        completedSessionIds: nextCompletedIds,
        studySessionHistory: nextHistory,
        activities: upsertTodayActivity(
          prev.activities,
          {
            wordsCount: current.rememberedIds.length,
            xpEarned: xpAwarded,
            sessionsCount: 1,
          },
          todayKey,
        ),
        activityLogs: [logEntry, ...prev.activityLogs].slice(0, 50),
      };
    });

    return result;
  },

  clearActiveSession(): void {
    updatePersistedState((prev) => ({
      ...prev,
      activeFlashcardSession: null,
    }));
  },

  getStudySessionHistory(limit = 20): StudySession[] {
    return getPersistedState().studySessionHistory.slice(0, limit);
  },

  getDueQueue(now: Date = new Date()): VocabularyWithProgress[] {
    const store = getVocabularyStoreSnapshot();
    if (store.status !== "ready") return [];
    const state = getPersistedState();

    const dueItems: VocabularyWithProgress[] = [];
    for (const [vocabId, record] of Object.entries(state.learningRecords)) {
      if (!isLearningRecordDue(record, now)) continue;
      const entry = store.indexes.byId.get(vocabId);
      if (!entry) continue;
      const notebook = state.notebookRecords[vocabId] ?? null;
      dueItems.push({
        entry,
        progress: toWordProgress(record, Boolean(notebook), now),
        notebook,
      });
    }

    return dueItems.sort((a, b) => {
      const tA = a.progress.nextReviewAt ? new Date(a.progress.nextReviewAt).getTime() : 0;
      const tB = b.progress.nextReviewAt ? new Date(b.progress.nextReviewAt).getTime() : 0;
      return tA - tB;
    });
  },

  getUpcomingReviewWords(now: Date = new Date()): VocabularyWithProgress[] {
    const store = getVocabularyStoreSnapshot();
    if (store.status !== "ready") return [];
    const state = getPersistedState();

    const upcoming: VocabularyWithProgress[] = [];
    for (const [vocabId, record] of Object.entries(state.learningRecords)) {
      if (record.status === "new" || isLearningRecordDue(record, now)) continue;
      const entry = store.indexes.byId.get(vocabId);
      if (!entry) continue;
      const notebook = state.notebookRecords[vocabId] ?? null;
      upcoming.push({
        entry,
        progress: toWordProgress(record, Boolean(notebook), now),
        notebook,
      });
    }

    return upcoming.sort((a, b) => {
      const tA = a.progress.nextReviewAt ? new Date(a.progress.nextReviewAt).getTime() : Infinity;
      const tB = b.progress.nextReviewAt ? new Date(b.progress.nextReviewAt).getTime() : Infinity;
      return tA - tB;
    });
  },

  submitReview(
    wordId: string,
    rating: ReviewRating,
    now: Date = new Date(),
  ): ReviewSubmissionResult | null {
    const found = mockVocabularyRepository.getById(wordId);
    if (!found) return null;

    const resolvedId = found.entry.id;
    const nowIso = now.toISOString();
    const todayKey = getLocalDateKey(now);
    let submissionResult: ReviewSubmissionResult | null = null;

    updatePersistedState((prev) => {
      const existingRecord =
        prev.learningRecords[resolvedId] ?? createEmptyLearningRecord(resolvedId, prev.userId);
      const scheduled = scheduleLearningReview(existingRecord, rating, now);

      const event: ReviewEvent = {
        id: createSessionId("rev"),
        wordId: resolvedId,
        rating,
        previousStatus: existingRecord.status,
        nextStatus: scheduled.record.status,
        reviewedAt: nowIso,
        nextReviewAt: scheduled.record.nextReviewAt ?? nowIso,
        intervalDays: scheduled.record.intervalDays,
      };

      const isSaved = Boolean(prev.notebookRecords[resolvedId]);
      const progress = toWordProgress(scheduled.record, isSaved, now);

      submissionResult = {
        event,
        progress,
        xpEarned: scheduled.xpEarned,
        intervalLabel: scheduled.intervalLabel,
      };

      const logEntry: ActivityLogEntry = {
        id: createSessionId("log-rev"),
        kind: "review",
        title: `Ôn từ "${found.entry.word}" (${rating.toUpperCase()} · hẹn lại ${scheduled.intervalLabel})`,
        xpEarned: scheduled.xpEarned,
        wordsCount: 1,
        createdAt: nowIso,
      };

      return {
        ...prev,
        learningRecords: {
          ...prev.learningRecords,
          [resolvedId]: scheduled.record,
        },
        reviewEvents: [event, ...prev.reviewEvents].slice(0, 200),
        activities: upsertTodayActivity(
          prev.activities,
          {
            wordsCount: 1,
            xpEarned: scheduled.xpEarned,
            sessionsCount: 0,
          },
          todayKey,
        ),
        activityLogs: [logEntry, ...prev.activityLogs].slice(0, 50),
      };
    });

    return submissionResult;
  },

  getRecentReviewEvents(limit = 10): ReviewEvent[] {
    return getPersistedState().reviewEvents.slice(0, limit);
  },

  async recordLessonWordRating(
    wordId: string,
    outcome: "remembered" | "again",
    _lessonId?: string,
    now: Date = new Date(),
  ): Promise<{ ok: boolean; result: ReviewSubmissionResult | null; error?: string }> {
    const found = mockVocabularyRepository.getById(wordId);
    if (!found) {
      return { ok: false, result: null, error: "Không tìm thấy từ vựng." };
    }

    const resolvedId = found.entry.id;
    const rating: ReviewRating = outcome === "remembered" ? "good" : "again";
    const nowIso = now.toISOString();
    let submissionResult: ReviewSubmissionResult | null = null;

    updatePersistedState((prev) => {
      const existingRecord =
        prev.learningRecords[resolvedId] ?? createEmptyLearningRecord(resolvedId, prev.userId);
      const scheduled = scheduleLearningReview(existingRecord, rating, now);
      // When learner marks "Ôn lại" in daily lesson, make it immediately due in /review
      const nextRecord: LearningRecord =
        outcome === "again"
          ? {
              ...scheduled.record,
              nextReviewAt: nowIso,
            }
          : scheduled.record;

      const event: ReviewEvent = {
        id: createSessionId("rev-lesson"),
        wordId: resolvedId,
        rating,
        previousStatus: existingRecord.status,
        nextStatus: nextRecord.status,
        reviewedAt: nowIso,
        nextReviewAt: nextRecord.nextReviewAt ?? nowIso,
        intervalDays: nextRecord.intervalDays,
      };

      const isSaved = Boolean(prev.notebookRecords[resolvedId]);
      const progress = toWordProgress(nextRecord, isSaved, now);

      submissionResult = {
        event,
        progress,
        xpEarned: 0,
        intervalLabel: outcome === "again" ? "Cần ôn ngay" : scheduled.intervalLabel,
      };

      return {
        ...prev,
        learningRecords: {
          ...prev.learningRecords,
          [resolvedId]: nextRecord,
        },
        reviewEvents: [event, ...prev.reviewEvents].slice(0, 200),
      };
    });

    return { ok: true, result: submissionResult };
  },

  completeQuickDashboardLesson(
    lessonId: string,
    wordIds: string[],
    xpReward: number,
    options: { skipWordScheduling?: boolean } = {},
  ): { xpAwarded: number; alreadyCompleted: boolean } {
    const store = getVocabularyStoreSnapshot();
    const todayKey = getLocalDateKey();
    const sessionKey = `${lessonId}:${todayKey}`;
    const now = new Date();
    const nowIso = now.toISOString();
    let outcome = { xpAwarded: 0, alreadyCompleted: false };

    updatePersistedState((prev) => {
      if (prev.completedSessionIds.includes(sessionKey)) {
        outcome = { xpAwarded: 0, alreadyCompleted: true };
        return prev;
      }

      const nextRecords: Record<string, LearningRecord> = { ...prev.learningRecords };
      let studiedCount = 0;

      for (const rawId of wordIds) {
        const resolvedId = store.indexes.byId.has(rawId) ? rawId : mapLegacyWordId(rawId);
        if (store.status === "ready" && !store.indexes.byId.has(resolvedId)) continue;
        studiedCount += 1;
        if (options.skipWordScheduling) continue;

        const existing =
          nextRecords[resolvedId] ?? createEmptyLearningRecord(resolvedId, prev.userId);
        const scheduled = scheduleLearningReview(existing, "good", now);
        nextRecords[resolvedId] = scheduled.record;
      }

      outcome = { xpAwarded: xpReward, alreadyCompleted: false };

      const logEntry: ActivityLogEntry = {
        id: createSessionId("log-lesson"),
        kind: "lesson",
        title: `Hoàn thành bài học nhanh (${studiedCount} từ)`,
        xpEarned: xpReward,
        wordsCount: studiedCount,
        createdAt: nowIso,
      };

      return {
        ...prev,
        learningRecords: nextRecords,
        completedSessionIds: [...prev.completedSessionIds, sessionKey],
        activities: upsertTodayActivity(
          prev.activities,
          {
            wordsCount: studiedCount,
            xpEarned: xpReward,
            sessionsCount: 1,
          },
          todayKey,
        ),
        activityLogs: [logEntry, ...prev.activityLogs].slice(0, 50),
      };
    });

    return outcome;
  },

  isSessionCompleted(sessionId: string): boolean {
    return getPersistedState().completedSessionIds.includes(sessionId);
  },
};
