import { beforeEach, describe, expect, it } from "vitest";

import { mockNotebookRepository } from "@/features/mock/notebook.mock";
import { mockProgressRepository } from "@/features/mock/progress.mock";
import { mockQuizRepository } from "@/features/mock/quiz.mock";
import { mockStudyRepository } from "@/features/mock/study.mock";
import { mockVocabularyRepository } from "@/features/mock/vocabulary.mock";
import { resetDemoAuthForTests, signInDemo } from "@/features/shared/demo-auth";
import {
  getLastStorageError,
  hydrateStorageIfNeeded,
  resetStorageForTests,
  STORAGE_KEY,
  updatePersistedState,
} from "@/features/shared/storage";

describe("storage and mock repositories", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetStorageForTests();
    resetDemoAuthForTests();
  });

  it("falls back safely when localStorage contains corrupted JSON", () => {
    window.localStorage.setItem(STORAGE_KEY, "{broken-json");
    const state = hydrateStorageIfNeeded();

    expect(state.version).toBe(2);
    expect(state.learningRecords).toEqual({});
    expect(getLastStorageError()).toContain("JSON lỗi");
  });

  it("starts with zeroed statistics for new users and ignores missing vocabulary references", () => {
    updatePersistedState((prev) => ({
      ...prev,
      notebookRecords: {
        word_missing_999999: {
          userId: prev.userId,
          vocabularyId: "word_missing_999999",
          savedAt: new Date().toISOString(),
          note: "orphaned",
          collectionIds: [],
        },
      },
    }));

    const overview = mockProgressRepository.getOverview();
    expect(overview.wordCounts.total).toBe(3522);
    expect(overview.wordCounts.learned).toBe(0);
    expect(overview.wordCounts.saved).toBe(0);
    expect(mockNotebookRepository.getSavedCount()).toBe(0);
  });

  it("migrates legacy favorites and XP keys without losing local progress", () => {
    window.localStorage.setItem("vocabup:favorites:v1", JSON.stringify(["boil"]));
    window.localStorage.setItem("vocabup:bonus-xp:v1", "40");

    hydrateStorageIfNeeded();
    const boil = mockVocabularyRepository.getById("word_000361");
    const overview = mockProgressRepository.getOverview();

    expect(boil?.progress.saved).toBe(true);
    expect(overview.levelInfo.totalXp).toBe(40);
  });

  it("filters vocabulary and persists saved notebook status across reloads without deleting learning history", () => {
    const a1Items = mockVocabularyRepository.list({ level: "A1" });
    expect(a1Items.length).toBe(824);

    // Study word_000361 (boil) first
    mockStudyRepository.submitReview("word_000361", "good");
    const toggled = mockNotebookRepository.toggleSaved("word_000361");
    expect(toggled?.saved).toBe(true);
    mockNotebookRepository.updateNote("word_000361", "Cần nhớ nghĩa luộc");

    resetStorageForTests();
    hydrateStorageIfNeeded();

    const savedList = mockNotebookRepository.listSaved({ search: "boil" });
    expect(savedList.some((item) => item.entry.id === "word_000361")).toBe(true);
    expect(savedList[0]?.notebook?.note).toBe("Cần nhớ nghĩa luộc");

    // Removing bookmark keeps learning record intact
    mockNotebookRepository.removeWord("word_000361");
    const afterRemove = mockVocabularyRepository.getById("word_000361");
    expect(afterRemove?.progress.saved).toBe(false);
    expect(afterRemove?.progress.reviewCount).toBe(1);
  });

  it("isolates persisted data between different local user accounts", () => {
    signInDemo("alice@vocabup.demo", "Alice");
    mockNotebookRepository.saveWord("word_000001", { note: "Alice note" });
    expect(mockNotebookRepository.getSavedCount()).toBe(1);

    signInDemo("bob@vocabup.demo", "Bob");
    expect(mockNotebookRepository.getSavedCount()).toBe(0);

    signInDemo("alice@vocabup.demo", "Alice");
    expect(mockNotebookRepository.getSavedCount()).toBe(1);
    expect(mockNotebookRepository.getRecord("word_000001")?.note).toBe("Alice note");
  });

  it("enforces flashcard reward rules and prevents duplicate XP for the same session", () => {
    const session = mockStudyRepository.startFlashcardSession("deck-a1", { size: 5 });
    const firstWordId = session.itemIds[0]!;
    const secondWordId = session.itemIds[1]!;

    mockStudyRepository.recordCardRating(session.id, firstWordId, "again");
    const afterSecond = mockStudyRepository.recordCardRating(session.id, secondWordId, "good");
    expect(afterSecond?.reviewAgainIds).toContain(firstWordId);
    expect(afterSecond?.rememberedIds).toContain(secondWordId);

    const firstComplete = mockStudyRepository.completeFlashcardSession(session.id);
    expect(firstComplete?.xpAwarded).toBeGreaterThan(0);
    expect(firstComplete?.alreadyClaimed).toBe(false);

    const secondComplete = mockStudyRepository.completeFlashcardSession(session.id);
    expect(secondComplete?.xpAwarded).toBe(0);
    expect(secondComplete?.alreadyClaimed).toBe(true);
  });

  it("does not award XP for a flashcard session with zero remembered cards", () => {
    const session = mockStudyRepository.startCustomFlashcardSession(
      ["word_001299", "word_000361"],
      "Test",
    );
    mockStudyRepository.recordCardResult(session.id, "word_001299", "again");
    mockStudyRepository.recordCardResult(session.id, "word_000361", "again");

    const completion = mockStudyRepository.completeFlashcardSession(session.id);
    expect(completion?.xpAwarded).toBe(0);
  });

  it("prevents duplicate XP for completing the dashboard quick lesson twice on the same day", () => {
    const first = mockStudyRepository.completeQuickDashboardLesson(
      "lesson-a1-daily",
      ["word_001299"],
      40,
    );
    expect(first).toEqual({ xpAwarded: 40, alreadyCompleted: false });

    const second = mockStudyRepository.completeQuickDashboardLesson(
      "lesson-a1-daily",
      ["word_001299"],
      40,
    );
    expect(second).toEqual({ xpAwarded: 0, alreadyCompleted: true });
  });

  it("updates due review queue when submitting ratings", () => {
    const pastNow = new Date("2026-11-20T09:00:00.000Z");
    mockStudyRepository.submitReview("word_000001", "again", pastNow);

    const beforeDue = mockStudyRepository.getDueQueue();
    const firstDue = beforeDue[0];
    expect(firstDue?.entry.id).toBe("word_000001");

    const result = mockStudyRepository.submitReview("word_000001", "easy");
    expect(result?.progress.masteryStatus).toBe("learning");
    expect(result?.progress.isDue).toBe(false);

    const afterDue = mockStudyRepository.getDueQueue();
    expect(afterDue.some((item) => item.entry.id === "word_000001")).toBe(false);
  });

  it("generates quiz questions deterministically, prevents duplicate scoring, and records attempts", () => {
    const generated = mockQuizRepository.generateQuiz({
      seed: 20261127,
      count: 5,
      kinds: ["multiple-choice", "fill-blank", "matching", "context-choice"],
    });
    const kinds = new Set(generated.questions.map((q) => q.kind));

    expect(kinds.has("multiple-choice")).toBe(true);
    expect(kinds.has("fill-blank")).toBe(true);
    expect(kinds.has("matching")).toBe(true);
    expect(kinds.has("context-choice")).toBe(true);

    const payload = {
      submissionId: "quiz-fixed-id-1",
      title: generated.title,
      seed: generated.seed,
      durationMs: 12000,
      answers: generated.questions.map((q) => ({
        questionId: q.id,
        wordId: q.wordId,
        vocabularyId: q.vocabularyId,
        kind: q.kind,
        prompt: q.prompt,
        userAnswer: q.correctAnswer,
        correctAnswer: q.correctAnswer,
        isCorrect: true,
      })),
    };

    const attempt1 = mockQuizRepository.submitQuizAttempt(payload);
    const attempt2 = mockQuizRepository.submitQuizAttempt(payload);
    expect(attempt1.id).toBe(attempt2.id);
    expect(attempt1.score).toBe(5);
    expect(mockQuizRepository.getAttempts().length).toBe(1);
  });
});
