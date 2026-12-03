import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";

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
  private readonly logger = new Logger(WorkspaceService.name);

  constructor(private readonly prisma: PrismaService) {}

  private parseOptionalDate(value: string | null | undefined): Date | null {
    if (!value) return null;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  private parseActivityDate(value: string | null | undefined): Date {
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
      const parsed = new Date(`${value.trim()}T00:00:00.000Z`);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    return new Date(`${todayIso}T00:00:00.000Z`);
  }

  private safeBigIntSeed(value: unknown): bigint {
    const num = Number(value);
    if (!Number.isFinite(num)) return BigInt(0);
    return BigInt(Math.trunc(num));
  }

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
      userWithCore,
      learningRecords,
      notebookEntries,
      notebookCollectionsWithItems,
      studySessions,
      quizAttemptsWithAnswers,
      dailyActivities,
      learningEvents,
      achievements,
      placementAttempts,
    ] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          profile: true,
          preferences: true,
          userAchievements: true,
        },
      }),
      this.prisma.learningRecord.findMany({ where: { userId } }),
      this.prisma.notebookEntry.findMany({ where: { userId } }),
      this.prisma.notebookCollection.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
        include: {
          items: {
            select: { collectionId: true, vocabularyId: true },
          },
        },
      }),
      this.prisma.studySession.findMany({
        where: { userId },
        orderBy: { startedAt: "desc" },
        take: 30,
      }),
      this.prisma.quizAttempt.findMany({
        where: { userId },
        orderBy: { completedAt: "desc" },
        take: 30,
        include: {
          answers: {
            orderBy: { createdAt: "desc" },
          },
        },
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
      this.prisma.achievement.findMany({ select: { id: true, code: true } }),
      this.prisma.placementTestAttempt.findMany({
        where: { userId },
        orderBy: { completedAt: "desc" },
        take: 10,
      }),
    ]);

    const notebookCollections = notebookCollectionsWithItems.map(({ items: _items, ...col }) => col);
    const collectionItems = notebookCollectionsWithItems.flatMap((col) => col.items);
    const quizAttempts = quizAttemptsWithAnswers.map(({ answers: _answers, ...q }) => ({
      ...q,
      seed: Number(q.seed),
    }));
    const quizAnswers = quizAttemptsWithAnswers.flatMap((q) => q.answers);

    return {
      userId,
      email: userWithCore?.email ?? "",
      profile: userWithCore?.profile ?? null,
      preferences: userWithCore?.preferences ?? null,
      learningRecords,
      notebookEntries,
      notebookCollections,
      collectionItems,
      studySessions,
      quizAttempts,
      quizAnswers,
      dailyActivities: dailyActivities.map((d) => ({
        ...d,
        activityDate: d.activityDate.toISOString().slice(0, 10),
      })),
      learningEvents,
      userAchievements: userWithCore?.userAchievements ?? [],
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

      const activityDate = this.parseActivityDate(payload.activityDate);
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
    }, { maxWait: 5000, timeout: 10000 });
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

    if (!payload || typeof payload.attemptId !== "string" || !payload.attemptId.trim()) {
      throw new BadRequestException("Thiếu mã lượt làm Quiz (attemptId).");
    }

    const attemptId = payload.attemptId.trim();
    const rawAnswers = Array.isArray(payload.answers) ? payload.answers : [];
    const rawRecordUpdates = Array.isArray(payload.recordUpdates) ? payload.recordUpdates : [];

    // Deduplicate recordUpdates by vocabularyId so each word is written at most once per attempt
    const dedupedRecordsMap = new Map<string, QuizAttemptPayload["recordUpdates"][number]>();
    for (const rec of rawRecordUpdates) {
      if (!rec || typeof rec.vocabularyId !== "string" || !rec.vocabularyId.trim()) continue;
      const vocabId = rec.vocabularyId.trim();
      const prev = dedupedRecordsMap.get(vocabId);
      if (!prev) {
        dedupedRecordsMap.set(vocabId, { ...rec, vocabularyId: vocabId });
      } else {
        const prevTime = this.parseOptionalDate(prev.lastReviewedAt)?.getTime() ?? 0;
        const nextTime = this.parseOptionalDate(rec.lastReviewedAt)?.getTime() ?? 0;
        const newer = nextTime >= prevTime ? rec : prev;
        dedupedRecordsMap.set(vocabId, {
          ...newer,
          vocabularyId: vocabId,
          reviewCount: Math.max(prev.reviewCount ?? 0, rec.reviewCount ?? 0),
          correctCount: Math.max(prev.correctCount ?? 0, rec.correctCount ?? 0),
          incorrectCount: Math.max(prev.incorrectCount ?? 0, rec.incorrectCount ?? 0),
        });
      }
    }
    const dedupedRecords = Array.from(dedupedRecordsMap.values());
    const validAnswers = rawAnswers.filter(
      (ans) => ans && typeof ans.vocabularyId === "string" && ans.vocabularyId.trim().length > 0,
    );

    const totalQuestions = Math.max(0, Math.trunc(Number(payload.totalQuestions) || validAnswers.length));
    const correctAnswers = Math.max(0, Math.trunc(Number(payload.correctAnswers) || 0));
    const incorrectAnswers = Math.max(0, Math.trunc(Number(payload.incorrectAnswers) || 0));
    const skippedAnswers = Math.max(0, Math.trunc(Number(payload.skippedAnswers) || 0));
    const durationSeconds = Math.max(0, Math.trunc(Number(payload.durationSeconds) || 0));
    const xpEarned = Math.max(0, Math.trunc(Number(payload.xpEarned) || 0));
    const activityDate = this.parseActivityDate(payload.activityDate);
    const seedBigInt = this.safeBigIntSeed(payload.seed);
    const title =
      typeof payload.title === "string" && payload.title.trim()
        ? payload.title.trim().slice(0, 200)
        : "Quiz VocabUp";
    const quizType =
      typeof payload.quizType === "string" && payload.quizType.trim()
        ? payload.quizType.trim().slice(0, 64)
        : "mix";

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const existing = await tx.quizAttempt.findUnique({
            where: { id: attemptId },
            select: { id: true, userId: true, xpEarned: true },
          });
          if (existing) {
            if (existing.userId !== userId) {
              throw new ConflictException("Mã lượt làm Quiz đã thuộc về tài khoản khác.");
            }
            return {
              duplicate: true,
              attemptId,
              xpAwarded: existing.xpEarned,
            };
          }

          await tx.quizAttempt.create({
            data: {
              id: attemptId,
              userId,
              quizType,
              title,
              seed: seedBigInt,
              totalQuestions,
              correctAnswers,
              incorrectAnswers,
              skippedAnswers,
              durationSeconds,
              xpEarned,
            },
          });

          if (validAnswers.length > 0) {
            await tx.quizAnswer.createMany({
              data: validAnswers.map((ans) => ({
                attemptId,
                userId,
                questionId: String(ans.questionId || `${attemptId}-${ans.vocabularyId}`).slice(0, 200),
                vocabularyId: ans.vocabularyId.trim(),
                meaningId: ans.meaningId ?? null,
                questionType: String(ans.kind || "multiple-choice").slice(0, 64),
                prompt: String(ans.prompt ?? ""),
                selectedAnswer: String(ans.userAnswer ?? ""),
                correctAnswer: String(ans.correctAnswer ?? ""),
                explanation: ans.explanation ?? null,
                isCorrect: Boolean(ans.isCorrect),
                isSkipped: Boolean(ans.skipped),
              })),
            });
          }

          if (dedupedRecords.length > 0) {
            const vocabIds = dedupedRecords.map((r) => r.vocabularyId);
            const existingRows = await tx.learningRecord.findMany({
              where: { userId, vocabularyId: { in: vocabIds } },
            });
            const existingByVocab = new Map(existingRows.map((row) => [row.vocabularyId, row]));

            const toCreate: Prisma.LearningRecordCreateManyInput[] = [];
            const updateOps: Array<Promise<unknown>> = [];

            for (const rec of dedupedRecords) {
              const existingRec = existingByVocab.get(rec.vocabularyId);
              const firstStudiedAt = this.parseOptionalDate(rec.firstStudiedAt);
              const lastReviewedAt = this.parseOptionalDate(rec.lastReviewedAt);
              const nextReviewAt = this.parseOptionalDate(rec.nextReviewAt);
              const reviewCount = Math.max(0, Math.trunc(Number(rec.reviewCount) || 0));
              const correctCount = Math.max(0, Math.trunc(Number(rec.correctCount) || 0));
              const incorrectCount = Math.max(0, Math.trunc(Number(rec.incorrectCount) || 0));
              const intervalDays = Math.max(0, Number(rec.intervalDays) || 0);
              const consecutiveSuccesses = Math.max(
                0,
                Math.trunc(Number(rec.consecutiveSuccesses) || 0),
              );
              const status = ["new", "learning", "reviewing", "mastered"].includes(rec.status)
                ? rec.status
                : "learning";
              const lastRating =
                rec.lastRating && ["again", "hard", "good", "easy"].includes(rec.lastRating)
                  ? rec.lastRating
                  : null;

              if (!existingRec) {
                toCreate.push({
                  userId,
                  vocabularyId: rec.vocabularyId,
                  status,
                  firstStudiedAt,
                  lastReviewedAt,
                  nextReviewAt,
                  reviewCount,
                  correctCount,
                  incorrectCount,
                  intervalDays,
                  consecutiveSuccesses,
                  lastRating,
                });
              } else {
                const isNewer =
                  !existingRec.lastReviewedAt ||
                  !lastReviewedAt ||
                  lastReviewedAt.getTime() >= existingRec.lastReviewedAt.getTime();
                updateOps.push(
                  tx.learningRecord.update({
                    where: { id: existingRec.id },
                    data: {
                      status: isNewer ? status : existingRec.status,
                      firstStudiedAt: existingRec.firstStudiedAt ?? firstStudiedAt,
                      lastReviewedAt: isNewer
                        ? (lastReviewedAt ?? existingRec.lastReviewedAt)
                        : existingRec.lastReviewedAt,
                      nextReviewAt: isNewer ? nextReviewAt : existingRec.nextReviewAt,
                      reviewCount: Math.max(existingRec.reviewCount, reviewCount),
                      correctCount: Math.max(existingRec.correctCount, correctCount),
                      incorrectCount: Math.max(existingRec.incorrectCount, incorrectCount),
                      intervalDays: isNewer ? intervalDays : existingRec.intervalDays,
                      consecutiveSuccesses: isNewer
                        ? consecutiveSuccesses
                        : existingRec.consecutiveSuccesses,
                      lastRating: isNewer ? (lastRating ?? existingRec.lastRating) : existingRec.lastRating,
                    },
                  }),
                );
              }
            }

            if (toCreate.length > 0) {
              await tx.learningRecord.createMany({
                data: toCreate,
                skipDuplicates: true,
              });
            }
            if (updateOps.length > 0) {
              await Promise.all(updateOps);
            }
          }

          await tx.dailyActivity.upsert({
            where: { userId_activityDate: { userId, activityDate } },
            create: {
              userId,
              activityDate,
              quizQuestionsAnswered: validAnswers.length,
              correctAnswers,
              studySeconds: durationSeconds,
              xpEarned,
              sessionsCount: 1,
            },
            update: {
              quizQuestionsAnswered: { increment: validAnswers.length },
              correctAnswers: { increment: correctAnswers },
              studySeconds: { increment: durationSeconds },
              xpEarned: { increment: xpEarned },
              sessionsCount: { increment: 1 },
            },
          });

          await this.evaluateAchievementsTx(tx, userId);
          return { duplicate: false, attemptId, xpAwarded: xpEarned };
        },
        { maxWait: 5000, timeout: 15000 },
      );
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        const raced = await this.prisma.quizAttempt.findUnique({
          where: { id: attemptId },
          select: { userId: true, xpEarned: true },
        });
        if (raced && raced.userId === userId) {
          return { duplicate: true, attemptId, xpAwarded: raced.xpEarned };
        }
        throw new ConflictException("Lượt làm Quiz đã tồn tại.");
      }

      if (err instanceof BadRequestException || err instanceof ConflictException) {
        throw err;
      }

      const prismaCode =
        err instanceof Prisma.PrismaClientKnownRequestError ? err.code : undefined;
      const errMsg = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `submitQuizAttemptTx failed userId=${userId} attemptId=${attemptId} quizType=${quizType} totalQuestions=${totalQuestions} recordUpdates=${dedupedRecords.length} code=${prismaCode ?? "none"} message=${errMsg}`,
      );
      throw new InternalServerErrorException(
        "Không thể lưu kết quả Quiz lên cơ sở dữ liệu lúc này. Vui lòng thử lại.",
      );
    }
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
      targetLevel?: string;
      score: number;
      totalQuestions: number;
      assessmentDetails: Record<string, unknown>;
      recordUpdates?: QuizAttemptPayload["recordUpdates"];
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
          completedAt: this.parseOptionalDate(body.completedAt) ?? new Date(),
        },
      });
      await tx.profile.updateMany({
        where: { id: userId },
        data: {
          englishLevel: body.estimatedLevel,
          ...(body.targetLevel ? { targetLevel: body.targetLevel } : {}),
        },
      });

      const updates = Array.isArray(body.recordUpdates) ? body.recordUpdates : [];
      if (updates.length > 0) {
        const vocabIds = updates
          .map((u) => u.vocabularyId)
          .filter((id): id is string => typeof id === "string" && id.trim().length > 0);
        if (vocabIds.length > 0) {
          const existingRows = await tx.learningRecord.findMany({
            where: { userId, vocabularyId: { in: vocabIds } },
          });
          const existingByVocab = new Map(existingRows.map((r) => [r.vocabularyId, r]));
          const toCreate: Prisma.LearningRecordCreateManyInput[] = [];
          const updateOps: Array<Promise<unknown>> = [];

          for (const rec of updates) {
            if (!rec.vocabularyId) continue;
            const existing = existingByVocab.get(rec.vocabularyId);
            const firstStudiedAt = this.parseOptionalDate(rec.firstStudiedAt);
            const lastReviewedAt = this.parseOptionalDate(rec.lastReviewedAt);
            const nextReviewAt = this.parseOptionalDate(rec.nextReviewAt);
            if (!existing) {
              toCreate.push({
                userId,
                vocabularyId: rec.vocabularyId,
                status: rec.status === "mastered" ? "reviewing" : rec.status || "learning",
                firstStudiedAt,
                lastReviewedAt,
                nextReviewAt,
                reviewCount: Math.max(0, Math.trunc(Number(rec.reviewCount) || 0)),
                correctCount: Math.max(0, Math.trunc(Number(rec.correctCount) || 0)),
                incorrectCount: Math.max(0, Math.trunc(Number(rec.incorrectCount) || 0)),
                intervalDays: Math.max(0, Number(rec.intervalDays) || 0),
                consecutiveSuccesses: Math.max(0, Math.trunc(Number(rec.consecutiveSuccesses) || 0)),
                lastRating: rec.lastRating ?? null,
              });
            } else {
              updateOps.push(
                tx.learningRecord.update({
                  where: { id: existing.id },
                  data: {
                    status: existing.status === "new" ? rec.status || "learning" : existing.status,
                    firstStudiedAt: existing.firstStudiedAt ?? firstStudiedAt,
                    lastReviewedAt: lastReviewedAt ?? existing.lastReviewedAt,
                    nextReviewAt: existing.nextReviewAt ?? nextReviewAt,
                    correctCount: Math.max(existing.correctCount, rec.correctCount ?? 0),
                    incorrectCount: Math.max(existing.incorrectCount, rec.incorrectCount ?? 0),
                  },
                }),
              );
            }
          }

          if (toCreate.length > 0) {
            await tx.learningRecord.createMany({ data: toCreate, skipDuplicates: true });
          }
          if (updateOps.length > 0) {
            await Promise.all(updateOps);
          }
        }
      }

      return attempt;
    }, { maxWait: 5000, timeout: 10000 });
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
