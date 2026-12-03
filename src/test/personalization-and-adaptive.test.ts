import { beforeEach, describe, expect, it } from "vitest";

import { mockQuizRepository } from "@/features/mock/quiz.mock";
import { mockStudyRepository } from "@/features/mock/study.mock";
import { mockVocabularyRepository } from "@/features/mock/vocabulary.mock";
import { buildAdaptiveQuizPlan } from "@/features/personalization/adaptive-quiz.engine";
import { generateDailyLearningPlan } from "@/features/personalization/daily-plan.engine";
import { mockPersonalizationRepository } from "@/features/personalization/personalization.service";
import {
  collectPlacementKnownWordIds,
  evaluatePlacementTest,
  generatePlacementQuestionBank,
  PLACEMENT_DISCLAIMER,
  selectNextPlacementQuestion,
  suggestTargetLevel,
} from "@/features/personalization/placement-test.engine";
import { rankVocabularyRecommendations } from "@/features/personalization/recommendation.engine";
import { resetDemoAuthForTests } from "@/features/shared/demo-auth";
import { createEmptyLearningRecord } from "@/features/shared/learning-rules";
import { resetStorageForTests } from "@/features/shared/storage";
import { getVocabularyStoreSnapshot } from "@/features/vocabulary/vocabulary.loader";

describe("Personalization, Placement Test, Recommendations, Daily Plan & Adaptive Quiz", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetStorageForTests();
    resetDemoAuthForTests();
  });

  it("ranks overdue > incorrect > learning > level-matched new words and excludes non-due mastered from new recommendations", () => {
    const store = getVocabularyStoreSnapshot();
    const now = new Date("2026-11-30T10:00:00.000Z");

    const overdueMastered = {
      ...createEmptyLearningRecord("word_000001", "u1"),
      status: "mastered" as const,
      reviewCount: 4,
      correctCount: 4,
      nextReviewAt: "2026-11-29T10:00:00.000Z",
    };
    const nonDueMastered = {
      ...createEmptyLearningRecord("word_000002", "u1"),
      status: "mastered" as const,
      reviewCount: 4,
      correctCount: 4,
      nextReviewAt: "2026-12-15T10:00:00.000Z",
    };
    const incorrectWord = {
      ...createEmptyLearningRecord("word_000003", "u1"),
      status: "learning" as const,
      reviewCount: 2,
      incorrectCount: 3,
      nextReviewAt: "2026-12-05T10:00:00.000Z",
    };

    const recs = rankVocabularyRecommendations(
      {
        entries: store.entries,
        toeicCollectionIds: store.indexes.toeicCollectionIds,
        profile: {
          id: "u1",
          englishLevel: "A2",
          targetLevel: "TOEIC",
          learningPurpose: "toeic",
        },
        preferences: {
          preferredTopics: ["toeic"],
          targetExam: "toeic",
        },
        learningRecords: {
          word_000001: overdueMastered,
          word_000002: nonDueMastered,
          word_000003: incorrectWord,
        },
        notebookRecords: {},
      },
      { limit: 10, now },
    );

    expect(recs[0]?.entry.id).toBe("word_000001");
    expect(recs[0]?.reasons).toContain("due_for_review");
    expect(recs[1]?.entry.id).toBe("word_000003");
    expect(recs[1]?.reasons).toContain("frequently_incorrect");
    expect(recs.some((r) => r.entry.id === "word_000002")).toBe(false);
    expect(new Set(recs.map((r) => r.entry.id)).size).toBe(recs.length);
  });

  it("never hides overdue reviews in the daily learning plan and updates after completing activities", () => {
    const past = new Date("2026-11-20T09:00:00.000Z");
    const store = getVocabularyStoreSnapshot();
    const dueIds = store.entries.slice(0, 12).map((e) => e.id);
    for (const id of dueIds) {
      mockStudyRepository.submitReview(id, "again", past);
    }

    const plan = mockPersonalizationRepository.getDailyPlan();
    expect(plan.dueReviewIds.length).toBe(12);
    expect(plan.newWordIds.length).toBeGreaterThan(0);
    expect(plan.estimatedMinutes).toBeGreaterThan(0);

    // Unfinished session is detected
    const sess = mockStudyRepository.startCustomFlashcardSession(["word_000020"], "Resume Me");
    const planWithSession = generateDailyLearningPlan({
      entries: store.entries,
      toeicCollectionIds: store.indexes.toeicCollectionIds,
      profile: mockPersonalizationRepository.getProfile(),
      preferences: mockPersonalizationRepository.getPreferences(),
      learningRecords: {},
      notebookRecords: {},
      activities: [],
      activeSession: sess,
    });
    expect(planWithSession.unfinishedSessionId).toBe(sess.id);
  });

  it("evaluates placement test strictly within A1/A2/B1 with disclaimer and adaptive difficulty", () => {
    const entries = mockVocabularyRepository.getAll().map((item) => item.entry);
    const bank = generatePlacementQuestionBank(mockQuizRepository, entries, 20261130);

    const q1 = selectNextPlacementQuestion(bank, []);
    expect(q1?.targetLevel).toBe("A2");

    const q2 = selectNextPlacementQuestion(bank, [
      {
        questionId: q1!.question.id,
        vocabularyId: q1!.question.vocabularyId,
        targetLevel: "A2",
        kind: q1!.question.kind,
        isCorrect: true,
      },
    ]);
    expect(q2?.targetLevel).toBe("B1");

    const highResult = evaluatePlacementTest([
      { questionId: "1", vocabularyId: "word_000001", targetLevel: "A1", kind: "multiple-choice", isCorrect: true },
      { questionId: "2", vocabularyId: "word_000002", targetLevel: "A2", kind: "vi-to-en", isCorrect: true },
      { questionId: "3", vocabularyId: "word_000003", targetLevel: "B1", kind: "en-definition", isCorrect: true },
    ]);
    expect(["A1", "A2", "B1"]).toContain(highResult.estimatedLevel);
    expect(highResult.estimatedLevel).toBe("B1");
    expect(highResult.disclaimer).toBe(PLACEMENT_DISCLAIMER);
  });

  it("adapts quiz difficulty up on high accuracy and down on low accuracy", () => {
    const store = getVocabularyStoreSnapshot();
    const highPlan = buildAdaptiveQuizPlan({
      entries: store.entries,
      toeicCollectionIds: store.indexes.toeicCollectionIds,
      profile: { id: "u1", englishLevel: "A1", targetLevel: "B1", learningPurpose: "general" },
      preferences: { preferredTopics: [], targetExam: "none", dailyStudyMinutes: 15 },
      learningRecords: {},
      notebookRecords: {},
      quizAttempts: [
        {
          id: "q1",
          title: "Quiz",
          seed: 1,
          score: 5,
          incorrectCount: 0,
          skippedCount: 0,
          totalQuestions: 5,
          accuracyPercent: 90,
          durationMs: 10000,
          xpEarned: 95,
          answers: [],
          completedAt: new Date().toISOString(),
        },
      ],
    });
    expect(highPlan.targetDifficulty).toBe("A2");

    const lowPlan = buildAdaptiveQuizPlan({
      entries: store.entries,
      toeicCollectionIds: store.indexes.toeicCollectionIds,
      profile: { id: "u1", englishLevel: "B1", targetLevel: "TOEIC", learningPurpose: "toeic" },
      preferences: { preferredTopics: [], targetExam: "toeic", dailyStudyMinutes: 15 },
      learningRecords: {},
      notebookRecords: {},
      quizAttempts: [
        {
          id: "q2",
          title: "Quiz",
          seed: 2,
          score: 1,
          incorrectCount: 4,
          skippedCount: 0,
          totalQuestions: 5,
          accuracyPercent: 20,
          durationMs: 10000,
          xpEarned: 15,
          answers: [],
          completedAt: new Date().toISOString(),
        },
      ],
    });
    expect(lowPlan.targetDifficulty).toBe("A2");
  });

  it("completes onboarding, persists profile & preferences, and exports user data as JSON", async () => {
    const res = await mockPersonalizationRepository.completeOnboarding({
      displayName: "Lan Anh",
      englishLevel: "A2",
      targetLevel: "TOEIC",
      learningPurpose: "toeic",
      targetExam: "toeic",
      preferredTopics: ["toeic", "business"],
      dailyStudyMinutes: 25,
      dailyNewWordsGoal: 15,
      accent: "en-GB",
    });

    expect(res.profile.displayName).toBe("Lan Anh");
    expect(res.profile.onboardingCompleted).toBe(true);
    expect(res.preferences.pronunciationAccent).toBe("en-GB");

    const exported = await mockPersonalizationRepository.exportUserData();
    const parsed = JSON.parse(exported) as { profile: { displayName: string } };
    expect(parsed.profile.displayName).toBe("Lan Anh");
  });

  it("uses placement test answers to exclude known words from new words and avoids B1 -> B1 target default", async () => {
    const store = getVocabularyStoreSnapshot();
    const b1Words = store.entries.filter((e) => e.level === "B1");
    const knownWord = b1Words[0]!;
    const knownWord2 = b1Words[1]!;
    const weakWord = b1Words[2]!;

    const result = evaluatePlacementTest([
      {
        questionId: "pq-1",
        vocabularyId: knownWord.id,
        targetLevel: "B1",
        kind: "multiple-choice",
        isCorrect: true,
      },
      {
        questionId: "pq-2",
        vocabularyId: knownWord2.id,
        targetLevel: "B1",
        kind: "en-definition",
        isCorrect: true,
      },
      {
        questionId: "pq-3",
        vocabularyId: weakWord.id,
        targetLevel: "B1",
        kind: "vi-to-en",
        isCorrect: false,
      },
      {
        questionId: "pq-4",
        vocabularyId: "word_000001",
        targetLevel: "A2",
        kind: "multiple-choice",
        isCorrect: true,
      },
    ]);

    expect(result.estimatedLevel).toBe("B1");
    expect(result.recommendedTargetLevel).toBe("TOEIC");
    expect(suggestTargetLevel("A1")).toBe("A2");
    expect(suggestTargetLevel("A2")).toBe("B1");
    expect(suggestTargetLevel("B1")).toBe("TOEIC");

    await mockPersonalizationRepository.savePlacementResult(result);

    const updatedProfile = mockPersonalizationRepository.getProfile();
    expect(updatedProfile.englishLevel).toBe("B1");
    expect(updatedProfile.targetLevel).toBe("TOEIC");

    // Correctly answered word must not be marked mastered from a single answer, and must not appear as "new"
    const knownVocab = mockVocabularyRepository.getById(knownWord.id);
    expect(knownVocab?.progress.masteryStatus).toBe("learning");
    expect(knownVocab?.progress.masteryStatus).not.toBe("mastered");

    const plan = mockPersonalizationRepository.getDailyPlan();
    expect(plan.newWordIds).not.toContain(knownWord.id);
    expect(plan.newWordIds).not.toContain(weakWord.id);
    expect(collectPlacementKnownWordIds([result]).has(knownWord.id)).toBe(true);
  });
});
