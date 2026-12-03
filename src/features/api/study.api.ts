import { apiRequest } from "@/features/api/http-client";
import {
  enqueueCloudMutation,
  getCloudSnapshot,
  updateCloudSnapshot,
} from "@/features/api/sync.service";
import { getLocalDateKey } from "@/features/shared/date";
import {
  calculateFlashcardSessionXp,
  createEmptyLearningRecord,
  isLearningRecordDue,
  scheduleLearningReview,
  toWordProgress,
} from "@/features/shared/learning-rules";
import { mapLegacyWordId } from "@/features/shared/storage";
import type {
  ActivityLogEntry,
  FlashcardSourceType,
  LearningActivity,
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

function upsertActivity(
  activities: LearningActivity[],
  delta: { wordsCount: number; xpEarned: number; sessionsCount: number },
  todayKey: string,
): LearningActivity[] {
  const idx = activities.findIndex((a) => a.dateKey === todayKey);
  if (idx === -1) {
    return [
      {
        dateKey: todayKey,
        wordsCount: delta.wordsCount,
        xpEarned: delta.xpEarned,
        sessionsCount: delta.sessionsCount,
      },
      ...activities,
    ];
  }
  return activities.map((item, i) =>
    i === idx
      ? {
          ...item,
          wordsCount: item.wordsCount + delta.wordsCount,
          xpEarned: item.xpEarned + delta.xpEarned,
          sessionsCount: item.sessionsCount + delta.sessionsCount,
        }
      : item,
  );
}

function getSourceEntries(source: FlashcardSourceType, now: Date = new Date()): VocabularyEntry[] {
  const store = getVocabularyStoreSnapshot();
  if (store.status !== "ready") return [];
  const snap = getCloudSnapshot();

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
      return store.entries.filter((e) => Boolean(snap.notebookRecords[e.id]));
    case "unlearned":
      return store.entries.filter((e) => {
        const rec = snap.learningRecords[e.id];
        return !rec || (rec.reviewCount === 0 && rec.correctCount === 0);
      });
    case "due":
      return store.entries.filter((e) => {
        const rec = snap.learningRecords[e.id];
        return Boolean(rec && isLearningRecordDue(rec, now));
      });
    case "incorrect":
      return store.entries.filter((e) => {
        const rec = snap.learningRecords[e.id];
        return Boolean(rec && rec.incorrectCount > 0);
      });
    default:
      return [...store.entries];
  }
}

const DECK_SOURCE_MAP: Record<string, { source: FlashcardSourceType; title: string }> = {
  "deck-all": { source: "all", title: "Toàn bộ kho từ vựng" },
  "deck-a1": { source: "A1", title: "Nền tảng A1" },
  "deck-a2": { source: "A2", title: "Giao tiếp A2" },
  "deck-b1": { source: "B1", title: "Trung cấp B1" },
  "deck-toeic": { source: "TOEIC", title: "Bộ sưu tập TOEIC" },
  "deck-saved": { source: "saved", title: "Từ đã lưu trong sổ tay" },
  "deck-unlearned": { source: "unlearned", title: "Từ mới chưa học" },
  "deck-due": { source: "due", title: "Từ đến hạn ôn tập" },
  "deck-incorrect": { source: "incorrect", title: "Từ cần củng cố" },
};

export function createApiStudyRepository(): StudyRepository {
  function persistSessionCreate(session: StudySession) {
    void enqueueCloudMutation({
      id: `session-create-${session.id}`,
      kind: "upsert",
      description: `Khởi tạo phiên "${session.title}"`,
      run: async () => {
        await apiRequest("/api/study/sessions", {
          method: "POST",
          body: JSON.stringify({
            id: session.id,
            sessionType: session.kind,
            source: session.source,
            vocabularyIds: session.itemIds,
            currentPosition: session.currentIndex,
            status: "active",
            sessionState: {
              deckId: session.deckId,
              title: session.title,
              completedItemIds: session.completedItemIds,
              rememberedIds: session.rememberedIds,
              reviewAgainIds: session.reviewAgainIds,
              ratingsByWordId: session.ratingsByWordId,
              rewardClaimed: session.rewardClaimed,
            },
          }),
        });
      },
    });
  }

  return {
    getDecks(): FlashcardDeck[] {
      const store = getVocabularyStoreSnapshot();
      const snap = getCloudSnapshot();
      const now = new Date();
      const defaultSize = 10;

      const allEntries = store.entries;
      const a1Entries = store.indexes.byLevel.get("A1") ?? [];
      const a2Entries = store.indexes.byLevel.get("A2") ?? [];
      const b1Entries = store.indexes.byLevel.get("B1") ?? [];
      const toeicEntries = store.indexes.toeicCollection;
      const savedEntries = allEntries.filter((e) => Boolean(snap.notebookRecords[e.id]));
      const unlearnedEntries = allEntries.filter((e) => {
        const rec = snap.learningRecords[e.id];
        return !rec || (rec.reviewCount === 0 && rec.correctCount === 0);
      });
      const dueEntries = allEntries.filter((e) => {
        const rec = snap.learningRecords[e.id];
        return Boolean(rec && isLearningRecordDue(rec, now));
      });
      const incorrectEntries = allEntries.filter((e) => {
        const rec = snap.learningRecords[e.id];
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
    },

    getActiveSession(): StudySession | null {
      return getCloudSnapshot().activeFlashcardSession;
    },

    startFlashcardSession(deckId: string, options: StartFlashcardOptions = {}): StudySession {
      const mapped = DECK_SOURCE_MAP[deckId] ?? {
        source: "all" as FlashcardSourceType,
        title: "Bộ thẻ học từ",
      };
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
      const size = Math.max(1, Math.min(50, options.size ?? 10));
      const ordered = options.shuffle ? shuffleArray(entries) : entries;
      const itemIds = ordered.slice(0, size).map((e) => e.id);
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

      updateCloudSnapshot((prev) => ({ ...prev, activeFlashcardSession: session }));
      persistSessionCreate(session);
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

      updateCloudSnapshot((prev) => ({ ...prev, activeFlashcardSession: session }));
      persistSessionCreate(session);
      return session;
    },

    recordCardRating(sessionId: string, wordId: string, rating: ReviewRating): StudySession | null {
      const snap = getCloudSnapshot();
      const current = snap.activeFlashcardSession;
      if (!current || current.id !== sessionId || !current.itemIds.includes(wordId)) return null;

      const now = new Date();
      const nowIso = now.toISOString();
      const todayKey = getLocalDateKey(now);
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

      const pos = current.itemIds.indexOf(wordId);
      const nextSession: StudySession = {
        ...current,
        completedItemIds,
        rememberedIds,
        reviewAgainIds,
        ratingsByWordId: { ...current.ratingsByWordId, [wordId]: rating },
        currentIndex: Math.min(current.itemIds.length - 1, Math.max(0, pos + 1)),
      };

      const existingRecord =
        snap.learningRecords[wordId] ?? createEmptyLearningRecord(wordId, snap.userId);
      const isNewWord = existingRecord.reviewCount === 0 && existingRecord.correctCount === 0;
      const scheduled = scheduleLearningReview(existingRecord, rating, now);
      const eventId = createSessionId(`ev-fc-${wordId}`);

      const event: ReviewEvent = {
        id: eventId,
        wordId,
        rating,
        previousStatus: existingRecord.status,
        nextStatus: scheduled.record.status,
        reviewedAt: nowIso,
        nextReviewAt: scheduled.record.nextReviewAt ?? nowIso,
        intervalDays: scheduled.record.intervalDays,
      };

      updateCloudSnapshot((prev) => ({
        ...prev,
        activeFlashcardSession: nextSession,
        learningRecords: { ...prev.learningRecords, [wordId]: scheduled.record },
        reviewEvents: [event, ...prev.reviewEvents].slice(0, 100),
      }));

      void enqueueCloudMutation({
        id: `fc-rate-${eventId}`,
        kind: "rpc",
        description: `Lưu đánh giá flashcard "${wordId}"`,
        run: async () => {
          await apiRequest("/api/study/review", {
            method: "POST",
            body: JSON.stringify({
              eventId,
              vocabularyId: wordId,
              meaningId: null,
              eventType: "flashcard",
              rating,
              status: scheduled.record.status,
              firstStudiedAt: scheduled.record.firstStudiedAt ?? nowIso,
              lastReviewedAt: nowIso,
              nextReviewAt: scheduled.record.nextReviewAt ?? nowIso,
              reviewCount: scheduled.record.reviewCount,
              correctCount: scheduled.record.correctCount,
              incorrectCount: scheduled.record.incorrectCount,
              intervalDays: scheduled.record.intervalDays,
              consecutiveSuccesses: scheduled.record.consecutiveSuccesses,
              xpEarned: 0,
              activityDate: todayKey,
              isNewWord,
              metadata: { sessionId, logTitle: `Flashcard "${wordId}" (${rating})` },
            }),
          });

          await apiRequest("/api/study/sessions", {
            method: "POST",
            body: JSON.stringify({
              id: sessionId,
              sessionType: nextSession.kind,
              source: nextSession.source,
              vocabularyIds: nextSession.itemIds,
              currentPosition: nextSession.currentIndex,
              status: "active",
              sessionState: {
                deckId: nextSession.deckId,
                title: nextSession.title,
                completedItemIds: nextSession.completedItemIds,
                rememberedIds: nextSession.rememberedIds,
                reviewAgainIds: nextSession.reviewAgainIds,
                ratingsByWordId: nextSession.ratingsByWordId,
                rewardClaimed: nextSession.rewardClaimed,
              },
            }),
          });
        },
      });

      return nextSession;
    },

    recordCardResult(sessionId: string, wordId: string, outcome: "remembered" | "again"): StudySession | null {
      return this.recordCardRating(sessionId, wordId, outcome === "remembered" ? "good" : "again");
    },

    shuffleSessionCards(sessionId: string): StudySession | null {
      const current = getCloudSnapshot().activeFlashcardSession;
      if (!current || current.id !== sessionId || current.itemIds.length <= 1) return null;
      const updated: StudySession = {
        ...current,
        itemIds: shuffleArray(current.itemIds),
        currentIndex: 0,
      };
      updateCloudSnapshot((prev) => ({ ...prev, activeFlashcardSession: updated }));
      return updated;
    },

    moveSessionIndex(sessionId: string, nextIndex: number): StudySession | null {
      const current = getCloudSnapshot().activeFlashcardSession;
      if (!current || current.id !== sessionId || current.itemIds.length === 0) return null;
      const clamped = Math.min(current.itemIds.length - 1, Math.max(0, nextIndex));
      const updated: StudySession = { ...current, currentIndex: clamped };
      updateCloudSnapshot((prev) => ({ ...prev, activeFlashcardSession: updated }));
      return updated;
    },

    completeFlashcardSession(sessionId: string): FlashcardCompletionResult | null {
      const snap = getCloudSnapshot();
      const current = snap.activeFlashcardSession;
      if (!current || current.id !== sessionId) return null;

      const now = new Date();
      const nowIso = now.toISOString();
      const todayKey = getLocalDateKey(now);
      const alreadyClaimed = current.rewardClaimed || snap.completedSessionIds.includes(sessionId);
      const xpAwarded = calculateFlashcardSessionXp(current.rememberedIds.length, alreadyClaimed);

      const completedSession: StudySession = {
        ...current,
        completedAt: current.completedAt ?? nowIso,
        rewardClaimed: current.rewardClaimed || xpAwarded > 0,
      };

      if (!alreadyClaimed) {
        const logEntry: ActivityLogEntry = {
          id: createSessionId("log-fc"),
          kind: "flashcard",
          title: `Hoàn thành Flashcard "${current.title}" (${current.rememberedIds.length}/${current.itemIds.length})`,
          xpEarned: xpAwarded,
          wordsCount: current.rememberedIds.length,
          createdAt: nowIso,
        };

        updateCloudSnapshot((prev) => ({
          ...prev,
          activeFlashcardSession: completedSession,
          completedSessionIds: [...prev.completedSessionIds, sessionId],
          studySessionHistory: [completedSession, ...prev.studySessionHistory].slice(0, 30),
          activities:
            xpAwarded > 0
              ? upsertActivity(
                  prev.activities,
                  { wordsCount: current.rememberedIds.length, xpEarned: xpAwarded, sessionsCount: 1 },
                  todayKey,
                )
              : prev.activities,
          activityLogs: xpAwarded > 0 ? [logEntry, ...prev.activityLogs].slice(0, 50) : prev.activityLogs,
        }));

        const durationSeconds = Math.max(
          1,
          Math.round((now.getTime() - new Date(current.startedAt).getTime()) / 1000),
        );

        void enqueueCloudMutation({
          id: `fc-complete-${sessionId}`,
          kind: "rpc",
          description: `Hoàn thành phiên "${current.title}"`,
          run: async () => {
            await apiRequest(`/api/study/sessions/${encodeURIComponent(sessionId)}/complete`, {
              method: "POST",
              body: JSON.stringify({
                eventId: `ev-session-${sessionId}`,
                xpEarned: xpAwarded,
                wordsCount: current.rememberedIds.length,
                durationSeconds,
                activityDate: todayKey,
                sessionState: {
                  deckId: completedSession.deckId,
                  title: completedSession.title,
                  completedItemIds: completedSession.completedItemIds,
                  rememberedIds: completedSession.rememberedIds,
                  reviewAgainIds: completedSession.reviewAgainIds,
                  ratingsByWordId: completedSession.ratingsByWordId,
                  rewardClaimed: completedSession.rewardClaimed,
                  logTitle: logEntry.title,
                },
              }),
            });
          },
        });
      }

      return {
        session: completedSession,
        xpAwarded,
        alreadyClaimed,
      };
    },

    clearActiveSession(): void {
      updateCloudSnapshot((prev) => ({ ...prev, activeFlashcardSession: null }));
    },

    getStudySessionHistory(limit = 20): StudySession[] {
      return getCloudSnapshot().studySessionHistory.slice(0, limit);
    },

    getDueQueue(now: Date = new Date()): VocabularyWithProgress[] {
      const store = getVocabularyStoreSnapshot();
      if (store.status !== "ready") return [];
      const snap = getCloudSnapshot();
      const items: VocabularyWithProgress[] = [];

      for (const [vocabId, rec] of Object.entries(snap.learningRecords)) {
        if (!isLearningRecordDue(rec, now)) continue;
        const entry = store.indexes.byId.get(vocabId);
        if (!entry) continue;
        const nb = snap.notebookRecords[vocabId] ?? null;
        items.push({ entry, progress: toWordProgress(rec, Boolean(nb), now), notebook: nb });
      }

      return items.sort((a, b) => {
        const tA = a.progress.nextReviewAt ? new Date(a.progress.nextReviewAt).getTime() : 0;
        const tB = b.progress.nextReviewAt ? new Date(b.progress.nextReviewAt).getTime() : 0;
        return tA - tB;
      });
    },

    getUpcomingReviewWords(now: Date = new Date()): VocabularyWithProgress[] {
      const store = getVocabularyStoreSnapshot();
      if (store.status !== "ready") return [];
      const snap = getCloudSnapshot();
      const items: VocabularyWithProgress[] = [];

      for (const [vocabId, rec] of Object.entries(snap.learningRecords)) {
        if (rec.status === "new" || isLearningRecordDue(rec, now)) continue;
        const entry = store.indexes.byId.get(vocabId);
        if (!entry) continue;
        const nb = snap.notebookRecords[vocabId] ?? null;
        items.push({ entry, progress: toWordProgress(rec, Boolean(nb), now), notebook: nb });
      }
      return items;
    },

    submitReview(wordId: string, rating: ReviewRating, now: Date = new Date()): ReviewSubmissionResult | null {
      const store = getVocabularyStoreSnapshot();
      const resolvedId = store.indexes.byId.has(wordId) ? wordId : mapLegacyWordId(wordId);
      const entry = store.indexes.byId.get(resolvedId);
      if (!entry) return null;

      const snap = getCloudSnapshot();
      const existingRecord =
        snap.learningRecords[resolvedId] ?? createEmptyLearningRecord(resolvedId, snap.userId);
      const isNewWord = existingRecord.reviewCount === 0 && existingRecord.correctCount === 0;
      const scheduled = scheduleLearningReview(existingRecord, rating, now);
      const nowIso = now.toISOString();
      const todayKey = getLocalDateKey(now);
      const eventId = createSessionId(`ev-rev-${resolvedId}`);

      const event: ReviewEvent = {
        id: eventId,
        wordId: resolvedId,
        rating,
        previousStatus: existingRecord.status,
        nextStatus: scheduled.record.status,
        reviewedAt: nowIso,
        nextReviewAt: scheduled.record.nextReviewAt ?? nowIso,
        intervalDays: scheduled.record.intervalDays,
      };

      const logEntry: ActivityLogEntry = {
        id: eventId,
        kind: "review",
        title: `Ôn từ "${entry.word}" (${rating.toUpperCase()} · hẹn lại ${scheduled.intervalLabel})`,
        xpEarned: scheduled.xpEarned,
        wordsCount: 1,
        createdAt: nowIso,
      };

      updateCloudSnapshot((prev) => ({
        ...prev,
        learningRecords: { ...prev.learningRecords, [resolvedId]: scheduled.record },
        reviewEvents: [event, ...prev.reviewEvents].slice(0, 100),
        activities: upsertActivity(
          prev.activities,
          { wordsCount: 1, xpEarned: scheduled.xpEarned, sessionsCount: 0 },
          todayKey,
        ),
        activityLogs: [logEntry, ...prev.activityLogs].slice(0, 50),
      }));

      void enqueueCloudMutation({
        id: eventId,
        kind: "rpc",
        description: `Ôn tập từ "${entry.word}"`,
        run: async () => {
          await apiRequest("/api/study/review", {
            method: "POST",
            body: JSON.stringify({
              eventId,
              vocabularyId: resolvedId,
              meaningId: entry.meanings[0]?.id ?? null,
              eventType: "review",
              rating,
              status: scheduled.record.status,
              firstStudiedAt: scheduled.record.firstStudiedAt ?? nowIso,
              lastReviewedAt: nowIso,
              nextReviewAt: scheduled.record.nextReviewAt ?? nowIso,
              reviewCount: scheduled.record.reviewCount,
              correctCount: scheduled.record.correctCount,
              incorrectCount: scheduled.record.incorrectCount,
              intervalDays: scheduled.record.intervalDays,
              consecutiveSuccesses: scheduled.record.consecutiveSuccesses,
              xpEarned: scheduled.xpEarned,
              activityDate: todayKey,
              isNewWord,
              metadata: { logTitle: logEntry.title },
            }),
          });
        },
      });

      return {
        event,
        progress: toWordProgress(
          scheduled.record,
          Boolean(snap.notebookRecords[resolvedId]),
          now,
        ),
        xpEarned: scheduled.xpEarned,
        intervalLabel: scheduled.intervalLabel,
      };
    },

    getRecentReviewEvents(limit = 10): ReviewEvent[] {
      return getCloudSnapshot().reviewEvents.slice(0, limit);
    },

    async recordLessonWordRating(
      wordId: string,
      outcome: "remembered" | "again",
      lessonId = "daily-lesson",
      now: Date = new Date(),
    ): Promise<{ ok: boolean; result: ReviewSubmissionResult | null; error?: string }> {
      const store = getVocabularyStoreSnapshot();
      const resolvedId = store.indexes.byId.has(wordId) ? wordId : mapLegacyWordId(wordId);
      const entry = store.indexes.byId.get(resolvedId);
      if (!entry) {
        return { ok: false, result: null, error: "Không tìm thấy từ vựng." };
      }

      const snap = getCloudSnapshot();
      const existingRecord =
        snap.learningRecords[resolvedId] ?? createEmptyLearningRecord(resolvedId, snap.userId);
      const isNewWord = existingRecord.reviewCount === 0 && existingRecord.correctCount === 0;
      const rating: ReviewRating = outcome === "remembered" ? "good" : "again";
      const scheduled = scheduleLearningReview(existingRecord, rating, now);
      const nowIso = now.toISOString();
      const todayKey = getLocalDateKey(now);
      const eventId = createSessionId(`ev-lesson-${resolvedId}`);

      // When learner chooses "Ôn lại" in daily lesson, schedule as immediately due in /review
      const nextRecord: LearningRecord =
        outcome === "again"
          ? {
              ...scheduled.record,
              nextReviewAt: nowIso,
            }
          : scheduled.record;

      const event: ReviewEvent = {
        id: eventId,
        wordId: resolvedId,
        rating,
        previousStatus: existingRecord.status,
        nextStatus: nextRecord.status,
        reviewedAt: nowIso,
        nextReviewAt: nextRecord.nextReviewAt ?? nowIso,
        intervalDays: nextRecord.intervalDays,
      };

      const logEntry: ActivityLogEntry = {
        id: eventId,
        kind: "lesson",
        title: `Bài học ngày "${entry.word}" (${outcome === "again" ? "Ôn lại" : "Đã nhớ"})`,
        xpEarned: 0,
        wordsCount: 1,
        createdAt: nowIso,
      };

      try {
        await apiRequest("/api/study/review", {
          method: "POST",
          body: JSON.stringify({
            eventId,
            vocabularyId: resolvedId,
            meaningId: entry.meanings[0]?.id ?? null,
            eventType: "lesson",
            rating,
            status: nextRecord.status,
            firstStudiedAt: nextRecord.firstStudiedAt ?? nowIso,
            lastReviewedAt: nowIso,
            nextReviewAt: nextRecord.nextReviewAt ?? nowIso,
            reviewCount: nextRecord.reviewCount,
            correctCount: nextRecord.correctCount,
            incorrectCount: nextRecord.incorrectCount,
            intervalDays: nextRecord.intervalDays,
            consecutiveSuccesses: nextRecord.consecutiveSuccesses,
            xpEarned: 0,
            activityDate: todayKey,
            isNewWord,
            metadata: { lessonId, outcome, logTitle: logEntry.title },
          }),
        });

        updateCloudSnapshot((prev) => ({
          ...prev,
          syncStatus: "synced",
          lastSyncedAt: new Date().toISOString(),
          lastError: null,
          learningRecords: { ...prev.learningRecords, [resolvedId]: nextRecord },
          reviewEvents: [event, ...prev.reviewEvents].slice(0, 100),
          activities: upsertActivity(
            prev.activities,
            { wordsCount: 1, xpEarned: 0, sessionsCount: 0 },
            todayKey,
          ),
          activityLogs: [logEntry, ...prev.activityLogs].slice(0, 50),
        }));

        return {
          ok: true,
          result: {
            event,
            progress: toWordProgress(
              nextRecord,
              Boolean(snap.notebookRecords[resolvedId]),
              now,
            ),
            xpEarned: 0,
            intervalLabel: outcome === "again" ? "Cần ôn ngay" : scheduled.intervalLabel,
          },
        };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Không thể lưu trạng thái từ vựng.";
        console.error("[VocabUp][Lesson] Failed to save word status", {
          vocabularyId: resolvedId,
          outcome,
          message,
        });
        updateCloudSnapshot((prev) => ({
          ...prev,
          syncStatus: "error",
          lastError: `Lưu từ "${entry.word}" thất bại: ${message}`,
        }));
        return { ok: false, result: null, error: message };
      }
    },

    completeQuickDashboardLesson(
      lessonId: string,
      wordIds: string[],
      xpReward: number,
      options: { skipWordScheduling?: boolean } = {},
    ): { xpAwarded: number; alreadyCompleted: boolean } {
      const todayKey = getLocalDateKey();
      const sessionKey = `${lessonId}:${todayKey}`;
      const snap = getCloudSnapshot();
      if (snap.completedSessionIds.includes(sessionKey)) {
        return { xpAwarded: 0, alreadyCompleted: true };
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const nextRecords: Record<string, LearningRecord> = { ...snap.learningRecords };
      if (!options.skipWordScheduling) {
        for (const id of wordIds) {
          const existing = nextRecords[id] ?? createEmptyLearningRecord(id, snap.userId);
          const scheduled = scheduleLearningReview(existing, "good", now);
          nextRecords[id] = scheduled.record;
        }
      }

      const reportedWordsCount = options.skipWordScheduling ? 0 : wordIds.length;
      const logEntry: ActivityLogEntry = {
        id: `ev-${sessionKey}`,
        kind: "lesson",
        title: `Hoàn thành bài học nhanh (${wordIds.length} từ)`,
        xpEarned: xpReward,
        wordsCount: wordIds.length,
        createdAt: nowIso,
      };

      updateCloudSnapshot((prev) => ({
        ...prev,
        learningRecords: nextRecords,
        completedSessionIds: [...prev.completedSessionIds, sessionKey],
        activities: upsertActivity(
          prev.activities,
          { wordsCount: reportedWordsCount, xpEarned: xpReward, sessionsCount: 1 },
          todayKey,
        ),
        activityLogs: [logEntry, ...prev.activityLogs].slice(0, 50),
      }));

      void enqueueCloudMutation({
        id: `lesson-${sessionKey}`,
        kind: "rpc",
        description: "Hoàn thành bài học nhanh",
        run: async () => {
          await apiRequest("/api/study/sessions", {
            method: "POST",
            body: JSON.stringify({
              id: sessionKey,
              sessionType: "lesson",
              source: "daily-lesson",
              vocabularyIds: wordIds,
              currentPosition: wordIds.length,
              status: "active",
              sessionState: { logTitle: logEntry.title },
            }),
          });

          await apiRequest(`/api/study/sessions/${encodeURIComponent(sessionKey)}/complete`, {
            method: "POST",
            body: JSON.stringify({
              eventId: `ev-${sessionKey}`,
              xpEarned: xpReward,
              wordsCount: reportedWordsCount,
              durationSeconds: 60,
              activityDate: todayKey,
              sessionState: { logTitle: logEntry.title },
            }),
          });
        },
      });

      return { xpAwarded: xpReward, alreadyCompleted: false };
    },

    isSessionCompleted(sessionId: string): boolean {
      return getCloudSnapshot().completedSessionIds.includes(sessionId);
    },
  };
}
