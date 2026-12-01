import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

import { sanitizeAvatarUrl } from "../auth/auth.utils";
import { PrismaService } from "../prisma/prisma.service";

export interface StudyReviewPayload {
  eventId: string;
  vocabularyId: string;
  meaningId?: string | null;
  eventType: "flashcard" | "review" | "quiz" | "lesson";
  rating?: "again" | "hard" | "good" | "easy" | null;
  status: "new" | "learning" | "reviewing" | "mastered";
  firstStudiedAt?: string | null;
  lastReviewedAt?: string | null;
  nextReviewAt?: string | null;
  reviewCount: number;
  correctCount: number;
  incorrectCount: number;
  intervalDays: number;
  consecutiveSuccesses: number;
  xpEarned: number;
  activityDate: string;
  isNewWord: boolean;
  durationMs?: number;
  metadata?: Record<string, unknown>;
}

export interface QuizAttemptPayload {
  attemptId: string;
  quizType?: string;
  title: string;
  seed: number;
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  skippedAnswers: number;
  durationSeconds: number;
  xpEarned: number;
  activityDate: string;
  answers: Array<{
    questionId: string;
    vocabularyId: string;
    meaningId?: string;
    kind: string;
    prompt: string;
    userAnswer: string;
    correctAnswer: string;
    explanation?: string;
    isCorrect: boolean;
    skipped: boolean;
  }>;
  recordUpdates: Array<{
    vocabularyId: string;
    status: string;
    firstStudiedAt?: string | null;
    lastReviewedAt?: string | null;
    nextReviewAt?: string | null;
    reviewCount: number;
    correctCount: number;
    incorrectCount: number;
    intervalDays: number;
    consecutiveSuccesses: number;
    lastRating?: string | null;
  }>;
}

@Injectable()
export class WorkspaceService {
  constructor(private readonly prisma: PrismaService) {}

  private assertDb(): void {
    if (!this.prisma.isConfigured()) {
      throw new ServiceUnavailableException("DATABASE_URL chưa được cấu hình.");
    }
  }

  private async evaluateAchievementsTx(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<void> {
    const [learnedCount, reviewCount, attempts, savedCount, catalog] = await Promise.all([
      tx.learningRecord.count({
        where: {
          userId,
          OR: [{ reviewCount: { gt: 0 } }, { correctCount: { gt: 0 } }],
        },
      }),
      tx.learningEvent.count({
        where: { userId, eventType: { in: ["review", "flashcard"] } },
      }),
      tx.quizAttempt.findMany({
        where: { userId },
        select: { totalQuestions: true, correctAnswers: true },
      }),
      tx.notebookEntry.count({ where: { userId } }),
      tx.achievement.findMany({ select: { id: true, code: true } }),
    ]);

    const quizCount = attempts.length;
    const highQuizCount = attempts.filter(
      (a) => a.totalQuestions > 0 && a.correctAnswers / a.totalQuestions >= 0.8,
    ).length;

    const unlockCodes = new Set<string>();
    if (learnedCount >= 1) unlockCodes.add("first_word");
    if (learnedCount >= 10) unlockCodes.add("words_10");
    if (learnedCount >= 100) unlockCodes.add("words_100");
    if (learnedCount >= 500) unlockCodes.add("words_500");
    if (quizCount >= 1) unlockCodes.add("first_quiz");
    if (highQuizCount >= 1) unlockCodes.add("quiz_sharpshooter");
    if (reviewCount >= 100) unlockCodes.add("reviews_100");
    if (savedCount >= 5) unlockCodes.add("notebook_collector");

    const toCreate = catalog
      .filter((a) => unlockCodes.has(a.code))
      .map((a) => ({ userId, achievementId: a.id }));

    if (toCreate.length > 0) {
      await tx.userAchievement.createMany({
        data: toCreate,
        skipDuplicates: true,
      });
    }
  }

  async hydrateWorkspace(userId: string) {
    this.assertDb();
    const [
      user,
      profile,
      preferences,
      learningRecords,
      notebookEntries,
      notebookCollections,
      collectionItems,
      studySessions,
      quizAttempts,
      quizAnswers,
      dailyActivities,
      learningEvents,
      userAchievements,
      achievements,
      placementAttempts,
    ] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true } }),
      this.prisma.profile.findUnique({ where: { id: userId } }),
      this.prisma.userPreference.findUnique({ where: { userId } }),
      this.prisma.learningRecord.findMany({ where: { userId } }),
      this.prisma.notebookEntry.findMany({ where: { userId } }),
      this.prisma.notebookCollection.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.notebookCollectionItem.findMany({ where: { userId } }),
      this.prisma.studySession.findMany({
        where: { userId },
        orderBy: { startedAt: "desc" },
        take: 30,
      }),
      this.prisma.quizAttempt.findMany({
        where: { userId },
        orderBy: { completedAt: "desc" },
        take: 30,
      }),
      this.prisma.quizAnswer.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 300,
      }),
      this.prisma.dailyActivity.findMany({
        where: { userId },
        orderBy: { activityDate: "desc" },
        take: 60,
      }),
      this.prisma.learningEvent.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      this.prisma.userAchievement.findMany({ where: { userId } }),
      this.prisma.achievement.findMany({ select: { id: true, code: true } }),
      this.prisma.placementTestAttempt.findMany({
        where: { userId },
        orderBy: { completedAt: "desc" },
        take: 10,
      }),
    ]);

    return {
      userId,
      email: user?.email ?? "",
      profile,
      preferences,
      learningRecords,
      notebookEntries,
      notebookCollections,
      collectionItems,
      studySessions,
      quizAttempts: quizAttempts.map((q) => ({ ...q, seed: Number(q.seed) })),
      quizAnswers,
      dailyActivities: dailyActivities.map((d) => ({
        ...d,
        activityDate: d.activityDate.toISOString().slice(0, 10),
      })),
      learningEvents,
      userAchievements,
      achievements,
      placementAttempts,
    };
  }

  async updateProfile(
    userId: string,
    body: {
      displayName?: string;
      avatarUrl?: string | null;
      englishLevel?: string;
      targetLevel?: string;
      learningPurpose?: string;
      timezone?: string;
      onboardingCompleted?: boolean;
    },
  ) {
    this.assertDb();
    const safeAvatar =
      body.avatarUrl === undefined
        ? undefined
        : body.avatarUrl === null
          ? null
          : body.avatarUrl.startsWith("data:image/")
            ? body.avatarUrl.slice(0, 350_000)
            : sanitizeAvatarUrl(body.avatarUrl);

    return this.prisma.profile.upsert({
      where: { id: userId },
      create: {
        id: userId,
        displayName: body.displayName?.trim() || "Học viên VocabUp",
        avatarUrl: safeAvatar ?? null,
        englishLevel: body.englishLevel || "A1",
        targetLevel: body.targetLevel || "B1",
        learningPurpose: body.learningPurpose || "general",
        timezone: body.timezone || "Asia/Ho_Chi_Minh",
        onboardingCompleted: Boolean(body.onboardingCompleted),
      },
      update: {
        ...(body.displayName !== undefined
          ? { displayName: body.displayName.trim() || "Học viên VocabUp" }
          : {}),
        ...(safeAvatar !== undefined ? { avatarUrl: safeAvatar } : {}),
        ...(body.englishLevel !== undefined ? { englishLevel: body.englishLevel } : {}),
        ...(body.targetLevel !== undefined ? { targetLevel: body.targetLevel } : {}),
        ...(body.learningPurpose !== undefined
          ? { learningPurpose: body.learningPurpose }
          : {}),
        ...(body.timezone !== undefined ? { timezone: body.timezone } : {}),
        ...(body.onboardingCompleted !== undefined
          ? { onboardingCompleted: body.onboardingCompleted }
          : {}),
      },
    });
  }

  async updatePreferences(
    userId: string,
    body: {
      dailyNewWordsGoal?: number;
      dailyReviewGoal?: number;
      dailyStudyMinutes?: number;
      preferredLearningModes?: string[];
      pronunciationAccent?: string;
      preferredTopics?: string[];
      targetExam?: string;
      notificationPreferences?: { dailyReminder?: boolean; reviewAlerts?: boolean };
    },
  ) {
    this.assertDb();
    return this.prisma.userPreference.upsert({
      where: { userId },
      create: {
        userId,
        dailyNewWordsGoal: body.dailyNewWordsGoal ?? 10,
        dailyReviewGoal: body.dailyReviewGoal ?? 20,
        dailyStudyMinutes: body.dailyStudyMinutes ?? 15,
        preferredLearningModes: body.preferredLearningModes ?? ["flashcard", "quiz", "review"],
        pronunciationAccent: body.pronunciationAccent ?? "en-US",
        preferredTopics: body.preferredTopics ?? [],
        targetExam: body.targetExam ?? "none",
        notificationPreferences: (body.notificationPreferences ?? {
          dailyReminder: true,
          reviewAlerts: true,
        }) as Prisma.InputJsonValue,
      },
      update: {
        ...(body.dailyNewWordsGoal !== undefined
          ? { dailyNewWordsGoal: body.dailyNewWordsGoal }
          : {}),
        ...(body.dailyReviewGoal !== undefined
          ? { dailyReviewGoal: body.dailyReviewGoal }
          : {}),
        ...(body.dailyStudyMinutes !== undefined
          ? { dailyStudyMinutes: body.dailyStudyMinutes }
          : {}),
        ...(body.preferredLearningModes !== undefined
          ? { preferredLearningModes: body.preferredLearningModes }
          : {}),
        ...(body.pronunciationAccent !== undefined
          ? { pronunciationAccent: body.pronunciationAccent }
          : {}),
        ...(body.preferredTopics !== undefined
          ? { preferredTopics: body.preferredTopics }
          : {}),
        ...(body.targetExam !== undefined ? { targetExam: body.targetExam } : {}),
        ...(body.notificationPreferences !== undefined
          ? { notificationPreferences: body.notificationPreferences as Prisma.InputJsonValue }
          : {}),
      },
    });
  }

  async recordLearningReviewTx(userId: string, payload: StudyReviewPayload) {
    this.assertDb();
    return this.prisma.$transaction(async (tx) => {
      const existingEvent = await tx.learningEvent.findUnique({
        where: { id: payload.eventId },
        select: { id: true },
      });

      if (existingEvent) {
        return { duplicate: true, eventId: payload.eventId };
      }

      await tx.learningEvent.create({
        data: {
          id: payload.eventId,
          userId,
          vocabularyId: payload.vocabularyId,
          meaningId: payload.meaningId ?? null,
          eventType: payload.eventType,
          rating: payload.rating ?? null,
          isCorrect: payload.rating ? payload.rating !== "again" : null,
          durationMs: Math.max(0, payload.durationMs ?? 0),
          xpEarned: Math.max(0, payload.xpEarned ?? 0),
          metadata: (payload.metadata ?? {}) as Prisma.InputJsonValue,
        },
      });

      const incomingLastReviewed = payload.lastReviewedAt
        ? new Date(payload.lastReviewedAt)
        : new Date();
      const existingRecord = await tx.learningRecord.findUnique({
        where: { userId_vocabularyId: { userId, vocabularyId: payload.vocabularyId } },
      });

      if (!existingRecord) {
        await tx.learningRecord.create({
          data: {
            userId,
            vocabularyId: payload.vocabularyId,
            status: payload.status,
            firstStudiedAt: payload.firstStudiedAt ? new Date(payload.firstStudiedAt) : null,
            lastReviewedAt: incomingLastReviewed,
            nextReviewAt: payload.nextReviewAt ? new Date(payload.nextReviewAt) : null,
            reviewCount: payload.reviewCount,
            correctCount: payload.correctCount,
            incorrectCount: payload.incorrectCount,
            intervalDays: payload.intervalDays,
            consecutiveSuccesses: payload.consecutiveSuccesses,
            lastRating: payload.rating ?? null,
          },
        });
      } else {
        const isNewer =
          !existingRecord.lastReviewedAt ||
          incomingLastReviewed.getTime() >= existingRecord.lastReviewedAt.getTime();
        await tx.learningRecord.update({
          where: { id: existingRecord.id },
          data: {
            status: isNewer ? payload.status : existingRecord.status,
            firstStudiedAt:
              existingRecord.firstStudiedAt ??
              (payload.firstStudiedAt ? new Date(payload.firstStudiedAt) : null),
            lastReviewedAt: isNewer ? incomingLastReviewed : existingRecord.lastReviewedAt,
            nextReviewAt: isNewer
              ? payload.nextReviewAt
                ? new Date(payload.nextReviewAt)
                : null
              : existingRecord.nextReviewAt,
            reviewCount: Math.max(existingRecord.reviewCount, payload.reviewCount),
            correctCount: Math.max(existingRecord.correctCount, payload.correctCount),
            incorrectCount: Math.max(existingRecord.incorrectCount, payload.incorrectCount),
            intervalDays: isNewer ? payload.intervalDays : existingRecord.intervalDays,
            consecutiveSuccesses: isNewer
              ? payload.consecutiveSuccesses
              : existingRecord.consecutiveSuccesses,
            lastRating: isNewer ? (payload.rating ?? null) : existingRecord.lastRating,
          },
        });
      }

      const activityDate = new Date(`${payload.activityDate}T00:00:00.000Z`);
      await tx.dailyActivity.upsert({
        where: { userId_activityDate: { userId, activityDate } },
        create: {
          userId,
          activityDate,
          newWordsStudied: payload.isNewWord ? 1 : 0,
          wordsReviewed: payload.isNewWord ? 0 : 1,
          xpEarned: Math.max(0, payload.xpEarned ?? 0),
          studySeconds: Math.max(0, Math.round((payload.durationMs ?? 0) / 1000)),
        },
        update: {
          newWordsStudied: { increment: payload.isNewWord ? 1 : 0 },
          wordsReviewed: { increment: payload.isNewWord ? 0 : 1 },
          xpEarned: { increment: Math.max(0, payload.xpEarned ?? 0) },
          studySeconds: {
            increment: Math.max(0, Math.round((payload.durationMs ?? 0) / 1000)),
          },
        },
      });

      await this.evaluateAchievementsTx(tx, userId);
      return { duplicate: false, eventId: payload.eventId };
    });
  }

  async upsertStudySession(
    userId: string,
    body: {
      id: string;
      sessionType: string;
      source: string;
      vocabularyIds: string[];
      currentPosition: number;
      status: string;
      sessionState: Record<string, unknown>;
    },
  ) {
    this.assertDb();
    return this.prisma.studySession.upsert({
      where: { id: body.id },
      create: {
        id: body.id,
        userId,
        sessionType: body.sessionType,
        source: body.source,
        vocabularyIds: body.vocabularyIds,
        currentPosition: body.currentPosition,
        status: body.status,
        sessionState: body.sessionState as Prisma.InputJsonValue,
      },
      update: {
        currentPosition: body.currentPosition,
        status: body.status,
        sessionState: body.sessionState as Prisma.InputJsonValue,
      },
    });
  }

  async completeStudySessionTx(
    userId: string,
    sessionId: string,
    body: {
      eventId: string;
      xpEarned: number;
      wordsCount: number;
      durationSeconds: number;
      activityDate: string;
      sessionState: Record<string, unknown>;
    },
  ) {
    this.assertDb();
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.studySession.findFirst({
        where: { id: sessionId, userId },
      });
      if (existing?.status === "completed") {
        return { alreadyCompleted: true, xpAwarded: 0 };
      }

      await tx.studySession.updateMany({
        where: { id: sessionId, userId },
        data: {
          status: "completed",
          completedAt: new Date(),
          durationSeconds: Math.max(0, body.durationSeconds),
          sessionState: body.sessionState as Prisma.InputJsonValue,
        },
      });

      const xp = Math.max(0, body.xpEarned);
      if (xp > 0) {
        const existingEv = await tx.learningEvent.findUnique({
          where: { id: body.eventId },
          select: { id: true },
        });
        if (!existingEv) {
          await tx.learningEvent.create({
            data: {
              id: body.eventId,
              userId,
              vocabularyId: `session:${sessionId}`,
              eventType: "flashcard",
              xpEarned: xp,
              durationMs: Math.max(0, body.durationSeconds) * 1000,
              metadata: body.sessionState as Prisma.InputJsonValue,
            },
          });

          const activityDate = new Date(`${body.activityDate}T00:00:00.000Z`);
          await tx.dailyActivity.upsert({
            where: { userId_activityDate: { userId, activityDate } },
            create: {
              userId,
              activityDate,
              wordsReviewed: Math.max(0, body.wordsCount),
              xpEarned: xp,
              studySeconds: Math.max(0, body.durationSeconds),
              sessionsCount: 1,
            },
            update: {
              wordsReviewed: { increment: Math.max(0, body.wordsCount) },
              xpEarned: { increment: xp },
              studySeconds: { increment: Math.max(0, body.durationSeconds) },
              sessionsCount: { increment: 1 },
            },
          });
        }
      }

      await this.evaluateAchievementsTx(tx, userId);
      return { alreadyCompleted: false, xpAwarded: xp };
    });
  }

  async submitQuizAttemptTx(userId: string, payload: QuizAttemptPayload) {
    this.assertDb();
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.quizAttempt.findUnique({
        where: { id: payload.attemptId },
        select: { id: true },
      });
      if (existing) {
        return { duplicate: true, attemptId: payload.attemptId };
      }

      await tx.quizAttempt.create({
        data: {
          id: payload.attemptId,
          userId,
          quizType: payload.quizType ?? "mix",
          title: payload.title,
          seed: BigInt(payload.seed || 0),
          totalQuestions: payload.totalQuestions,
          correctAnswers: payload.correctAnswers,
          incorrectAnswers: payload.incorrectAnswers,
          skippedAnswers: payload.skippedAnswers,
          durationSeconds: Math.max(0, payload.durationSeconds),
          xpEarned: Math.max(0, payload.xpEarned),
        },
      });

      if (payload.answers.length > 0) {
        await tx.quizAnswer.createMany({
          data: payload.answers.map((ans) => ({
            attemptId: payload.attemptId,
            userId,
            questionId: ans.questionId,
            vocabularyId: ans.vocabularyId,
            meaningId: ans.meaningId ?? null,
            questionType: ans.kind,
            prompt: ans.prompt,
            selectedAnswer: ans.userAnswer,
            correctAnswer: ans.correctAnswer,
            explanation: ans.explanation ?? null,
            isCorrect: Boolean(ans.isCorrect),
            isSkipped: Boolean(ans.skipped),
          })),
        });
      }

      for (const rec of payload.recordUpdates) {
        const existingRec = await tx.learningRecord.findUnique({
          where: { userId_vocabularyId: { userId, vocabularyId: rec.vocabularyId } },
        });
        if (!existingRec) {
          await tx.learningRecord.create({
            data: {
              userId,
              vocabularyId: rec.vocabularyId,
              status: rec.status,
              firstStudiedAt: rec.firstStudiedAt ? new Date(rec.firstStudiedAt) : null,
              lastReviewedAt: rec.lastReviewedAt ? new Date(rec.lastReviewedAt) : null,
              nextReviewAt: rec.nextReviewAt ? new Date(rec.nextReviewAt) : null,
              reviewCount: rec.reviewCount,
              correctCount: rec.correctCount,
              incorrectCount: rec.incorrectCount,
              intervalDays: rec.intervalDays,
              consecutiveSuccesses: rec.consecutiveSuccesses,
              lastRating: rec.lastRating ?? null,
            },
          });
        } else {
          await tx.learningRecord.update({
            where: { id: existingRec.id },
            data: {
              status: rec.status,
              firstStudiedAt:
                existingRec.firstStudiedAt ??
                (rec.firstStudiedAt ? new Date(rec.firstStudiedAt) : null),
              lastReviewedAt: rec.lastReviewedAt
                ? new Date(rec.lastReviewedAt)
                : existingRec.lastReviewedAt,
              nextReviewAt: rec.nextReviewAt ? new Date(rec.nextReviewAt) : null,
              reviewCount: Math.max(existingRec.reviewCount, rec.reviewCount),
              correctCount: Math.max(existingRec.correctCount, rec.correctCount),
              incorrectCount: Math.max(existingRec.incorrectCount, rec.incorrectCount),
              intervalDays: rec.intervalDays,
              consecutiveSuccesses: rec.consecutiveSuccesses,
            },
          });
        }
      }

      const activityDate = new Date(`${payload.activityDate}T00:00:00.000Z`);
      await tx.dailyActivity.upsert({
        where: { userId_activityDate: { userId, activityDate } },
        create: {
          userId,
          activityDate,
          quizQuestionsAnswered: payload.answers.length,
          correctAnswers: Math.max(0, payload.correctAnswers),
          studySeconds: Math.max(0, payload.durationSeconds),
          xpEarned: Math.max(0, payload.xpEarned),
          sessionsCount: 1,
        },
        update: {
          quizQuestionsAnswered: { increment: payload.answers.length },
          correctAnswers: { increment: Math.max(0, payload.correctAnswers) },
          studySeconds: { increment: Math.max(0, payload.durationSeconds) },
          xpEarned: { increment: Math.max(0, payload.xpEarned) },
          sessionsCount: { increment: 1 },
        },
      });

      await this.evaluateAchievementsTx(tx, userId);
      return { duplicate: false, attemptId: payload.attemptId };
    });
  }

  async saveNotebookWord(
    userId: string,
    vocabularyId: string,
    body: { note?: string; savedAt?: string; collectionIds?: string[] },
  ) {
    this.assertDb();
    return this.prisma.$transaction(async (tx) => {
      const entry = await tx.notebookEntry.upsert({
        where: { userId_vocabularyId: { userId, vocabularyId } },
        create: {
          userId,
          vocabularyId,
          note: body.note ?? "",
          savedAt: body.savedAt ? new Date(body.savedAt) : new Date(),
        },
        update: {
          ...(body.note !== undefined ? { note: body.note } : {}),
        },
      });

      if (body.collectionIds !== undefined) {
        await tx.notebookCollectionItem.deleteMany({
          where: { userId, vocabularyId },
        });
        if (body.collectionIds.length > 0) {
          const validCollections = await tx.notebookCollection.findMany({
            where: { userId, id: { in: body.collectionIds } },
            select: { id: true },
          });
          if (validCollections.length > 0) {
            await tx.notebookCollectionItem.createMany({
              data: validCollections.map((c) => ({
                collectionId: c.id,
                vocabularyId,
                userId,
              })),
              skipDuplicates: true,
            });
          }
        }
      }

      await this.evaluateAchievementsTx(tx, userId);
      return entry;
    });
  }

  async removeNotebookWord(userId: string, vocabularyId: string) {
    this.assertDb();
    await this.prisma.$transaction(async (tx) => {
      await tx.notebookCollectionItem.deleteMany({ where: { userId, vocabularyId } });
      await tx.notebookEntry.deleteMany({ where: { userId, vocabularyId } });
    });
    return { deleted: true };
  }

  async createNotebookCollection(
    userId: string,
    body: { id: string; name: string; description?: string | null },
  ) {
    this.assertDb();
    return this.prisma.notebookCollection.upsert({
      where: { id: body.id },
      create: {
        id: body.id,
        userId,
        name: body.name.trim() || "Bộ sưu tập mới",
        description: body.description ?? null,
      },
      update: {},
    });
  }

  async savePlacementAttempt(
    userId: string,
    body: {
      estimatedLevel: string;
      score: number;
      totalQuestions: number;
      assessmentDetails: Record<string, unknown>;
      completedAt?: string;
    },
  ) {
    this.assertDb();
    return this.prisma.$transaction(async (tx) => {
      const attempt = await tx.placementTestAttempt.create({
        data: {
          userId,
          estimatedLevel: body.estimatedLevel,
          score: body.score,
          totalQuestions: body.totalQuestions,
          assessmentDetails: body.assessmentDetails as Prisma.InputJsonValue,
          completedAt: body.completedAt ? new Date(body.completedAt) : new Date(),
        },
      });
      await tx.profile.updateMany({
        where: { id: userId },
        data: { englishLevel: body.estimatedLevel },
      });
      return attempt;
    });
  }

  async resetProgress(userId: string) {
    this.assertDb();
    await this.prisma.$transaction(async (tx) => {
      await tx.learningRecord.deleteMany({ where: { userId } });
      await tx.learningEvent.deleteMany({ where: { userId } });
      await tx.notebookCollectionItem.deleteMany({ where: { userId } });
      await tx.notebookEntry.deleteMany({ where: { userId } });
      await tx.studySession.deleteMany({ where: { userId } });
      await tx.quizAnswer.deleteMany({ where: { userId } });
      await tx.quizAttempt.deleteMany({ where: { userId } });
      await tx.dailyActivity.deleteMany({ where: { userId } });
      await tx.userAchievement.deleteMany({ where: { userId } });
    });
    return { ok: true };
  }

  async migrateLocalProgress(
    userId: string,
    body: {
      learningRecords: Array<{
        vocabularyId: string;
        status: string;
        firstStudiedAt?: string | null;
        lastReviewedAt?: string | null;
        nextReviewAt?: string | null;
        reviewCount: number;
        correctCount: number;
        incorrectCount: number;
        intervalDays: number;
        consecutiveSuccesses: number;
        lastRating?: string | null;
      }>;
      notebookEntries: Array<{
        vocabularyId: string;
        note: string;
        savedAt?: string;
      }>;
      activities: Array<{
        dateKey: string;
        wordsCount: number;
        xpEarned: number;
        sessionsCount: number;
      }>;
      quizAttempts: QuizAttemptPayload[];
    },
  ) {
    this.assertDb();
    await this.prisma.$transaction(async (tx) => {
      for (const rec of body.learningRecords ?? []) {
        const existing = await tx.learningRecord.findUnique({
          where: { userId_vocabularyId: { userId, vocabularyId: rec.vocabularyId } },
        });
        if (!existing) {
          await tx.learningRecord.create({
            data: {
              userId,
              vocabularyId: rec.vocabularyId,
              status: rec.status,
              firstStudiedAt: rec.firstStudiedAt ? new Date(rec.firstStudiedAt) : null,
              lastReviewedAt: rec.lastReviewedAt ? new Date(rec.lastReviewedAt) : null,
              nextReviewAt: rec.nextReviewAt ? new Date(rec.nextReviewAt) : null,
              reviewCount: rec.reviewCount,
              correctCount: rec.correctCount,
              incorrectCount: rec.incorrectCount,
              intervalDays: rec.intervalDays,
              consecutiveSuccesses: rec.consecutiveSuccesses,
              lastRating: rec.lastRating ?? null,
            },
          });
        }
      }

      for (const nb of body.notebookEntries ?? []) {
        await tx.notebookEntry.upsert({
          where: { userId_vocabularyId: { userId, vocabularyId: nb.vocabularyId } },
          create: {
            userId,
            vocabularyId: nb.vocabularyId,
            note: nb.note,
            savedAt: nb.savedAt ? new Date(nb.savedAt) : new Date(),
          },
          update: {},
        });
      }

      for (const act of body.activities ?? []) {
        const activityDate = new Date(`${act.dateKey}T00:00:00.000Z`);
        await tx.dailyActivity.upsert({
          where: { userId_activityDate: { userId, activityDate } },
          create: {
            userId,
            activityDate,
            wordsReviewed: Math.max(0, act.wordsCount),
            xpEarned: Math.max(0, act.xpEarned),
            sessionsCount: Math.max(0, act.sessionsCount),
          },
          update: {
            wordsReviewed: { increment: Math.max(0, act.wordsCount) },
            xpEarned: { increment: Math.max(0, act.xpEarned) },
            sessionsCount: { increment: Math.max(0, act.sessionsCount) },
          },
        });
      }
    });

    for (const attempt of body.quizAttempts ?? []) {
      await this.submitQuizAttemptTx(userId, attempt);
    }

    return {
      ok: true,
      migratedWords: (body.learningRecords?.length ?? 0) + (body.notebookEntries?.length ?? 0),
    };
  }
}
