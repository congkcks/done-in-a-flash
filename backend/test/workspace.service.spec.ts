import { InternalServerErrorException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../src/prisma/prisma.service";
import { WorkspaceService } from "../src/workspace/workspace.service";

describe("WorkspaceService Quiz & Persistence", () => {
  it("handles float seed, deduplicates recordUpdates, and batches learning record persistence", async () => {
    const createAttempt = vi.fn().mockResolvedValue({ id: "quiz-b1-1" });
    const createManyAnswers = vi.fn().mockResolvedValue({ count: 2 });
    const createManyRecords = vi.fn().mockResolvedValue({ count: 1 });
    const updateRecord = vi.fn().mockResolvedValue({ id: "rec-1" });
    const upsertDaily = vi.fn().mockResolvedValue({});

    const tx = {
      quizAttempt: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: createAttempt,
      },
      quizAnswer: {
        createMany: createManyAnswers,
      },
      learningRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "rec-1",
            vocabularyId: "word_000001",
            status: "learning",
            firstStudiedAt: new Date("2026-12-01T00:00:00.000Z"),
            lastReviewedAt: new Date("2026-12-01T00:00:00.000Z"),
            nextReviewAt: new Date("2026-12-04T00:00:00.000Z"),
            reviewCount: 1,
            correctCount: 1,
            incorrectCount: 0,
            intervalDays: 3,
            consecutiveSuccesses: 1,
            lastRating: "good",
          },
        ]),
        createMany: createManyRecords,
        update: updateRecord,
      },
      dailyActivity: {
        upsert: upsertDaily,
      },
      learningEvent: {
        count: vi.fn().mockResolvedValue(0),
      },
      notebookEntry: {
        count: vi.fn().mockResolvedValue(0),
      },
      achievement: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      userAchievement: {
        createMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
    };

    const fakePrisma = {
      isConfigured: () => true,
      $transaction: vi.fn(async (cb: (t: unknown) => Promise<unknown>, opts?: unknown) => {
        expect(opts).toEqual({ maxWait: 5000, timeout: 15000 });
        tx.quizAttempt.findUnique = vi.fn().mockResolvedValue(null);
        // evaluateAchievementsTx calls tx.quizAttempt.findMany
        Object.assign(tx.quizAttempt, {
          findMany: vi.fn().mockResolvedValue([{ totalQuestions: 5, correctAnswers: 4 }]),
        });
        Object.assign(tx.learningRecord, {
          count: vi.fn().mockResolvedValue(2),
        });
        return cb(tx);
      }),
    } as unknown as PrismaService;

    const service = new WorkspaceService(fakePrisma);
    const result = await service.submitQuizAttemptTx("user-1", {
      attemptId: "quiz-b1-1",
      quizType: "adaptive",
      title: "Quiz thích ứng · B1",
      seed: 12345.678,
      totalQuestions: 5,
      correctAnswers: 4,
      incorrectAnswers: 1,
      skippedAnswers: 0,
      durationSeconds: 45,
      xpEarned: 80,
      activityDate: "2026-12-03",
      answers: [
        {
          questionId: "q1",
          vocabularyId: "word_000001",
          kind: "context-choice",
          prompt: "Pick word",
          userAnswer: "abandon",
          correctAnswer: "abandon",
          isCorrect: true,
          skipped: false,
        },
        {
          questionId: "q2",
          vocabularyId: "word_000002",
          kind: "multiple-choice",
          prompt: "Meaning",
          userAnswer: "test",
          correctAnswer: "test",
          isCorrect: true,
          skipped: false,
        },
      ],
      recordUpdates: [
        {
          vocabularyId: "word_000001",
          status: "learning",
          firstStudiedAt: "2026-12-01T00:00:00.000Z",
          lastReviewedAt: "2026-12-03T02:00:00.000Z",
          nextReviewAt: "2026-12-06T02:00:00.000Z",
          reviewCount: 2,
          correctCount: 2,
          incorrectCount: 0,
          intervalDays: 3,
          consecutiveSuccesses: 2,
        },
        {
          vocabularyId: "word_000002",
          status: "learning",
          firstStudiedAt: "2026-12-03T02:00:00.000Z",
          lastReviewedAt: "2026-12-03T02:00:00.000Z",
          nextReviewAt: "2026-12-06T02:00:00.000Z",
          reviewCount: 1,
          correctCount: 1,
          incorrectCount: 0,
          intervalDays: 3,
          consecutiveSuccesses: 1,
        },
      ],
    });

    expect(result).toEqual({ duplicate: false, attemptId: "quiz-b1-1", xpAwarded: 80 });
    expect(createAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          seed: BigInt(12345),
          quizType: "adaptive",
          xpEarned: 80,
        }),
      }),
    );
    expect(createManyRecords).toHaveBeenCalledTimes(1);
    expect(updateRecord).toHaveBeenCalledTimes(1);
    expect(upsertDaily).toHaveBeenCalledTimes(1);
  });

  it("returns idempotent duplicate result without double-crediting XP when attemptId already exists", async () => {
    const createAttempt = vi.fn();
    const upsertDaily = vi.fn();

    const fakePrisma = {
      isConfigured: () => true,
      $transaction: vi.fn(async (cb: (t: unknown) => Promise<unknown>) =>
        cb({
          quizAttempt: {
            findUnique: vi.fn().mockResolvedValue({
              id: "quiz-b1-dup",
              userId: "user-1",
              xpEarned: 80,
            }),
            create: createAttempt,
          },
          dailyActivity: { upsert: upsertDaily },
        }),
      ),
    } as unknown as PrismaService;

    const service = new WorkspaceService(fakePrisma);
    const res = await service.submitQuizAttemptTx("user-1", {
      attemptId: "quiz-b1-dup",
      title: "Quiz thích ứng · B1",
      seed: 1,
      totalQuestions: 5,
      correctAnswers: 4,
      incorrectAnswers: 1,
      skippedAnswers: 0,
      durationSeconds: 30,
      xpEarned: 80,
      activityDate: "2026-12-03",
      answers: [],
      recordUpdates: [],
    });

    expect(res).toEqual({ duplicate: true, attemptId: "quiz-b1-dup", xpAwarded: 80 });
    expect(createAttempt).not.toHaveBeenCalled();
    expect(upsertDaily).not.toHaveBeenCalled();
  });

  it("throws clean InternalServerErrorException on unexpected database errors", async () => {
    const fakePrisma = {
      isConfigured: () => true,
      $transaction: vi.fn().mockRejectedValue(new Error("Connection pool timeout")),
    } as unknown as PrismaService;

    const service = new WorkspaceService(fakePrisma);
    await expect(
      service.submitQuizAttemptTx("user-1", {
        attemptId: "quiz-fail",
        title: "Quiz B1",
        seed: 1,
        totalQuestions: 5,
        correctAnswers: 4,
        incorrectAnswers: 1,
        skippedAnswers: 0,
        durationSeconds: 30,
        xpEarned: 80,
        activityDate: "2026-12-03",
        answers: [],
        recordUpdates: [],
      }),
    ).rejects.toThrow(InternalServerErrorException);
  });
});
