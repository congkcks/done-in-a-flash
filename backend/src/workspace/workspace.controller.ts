import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";

import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { JwtAccessGuard } from "../auth/guards/jwt-access.guard";
import {
  type QuizAttemptPayload,
  type StudyReviewPayload,
  WorkspaceService,
} from "./workspace.service";

@Controller("api")
@UseGuards(JwtAccessGuard)
export class WorkspaceController {
  constructor(private readonly workspace: WorkspaceService) {}

  @Get("workspace/hydrate")
  hydrate(@CurrentUser() user: AuthenticatedUser) {
    return this.workspace.hydrateWorkspace(user.userId);
  }

  @Patch("profile")
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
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
    return this.workspace.updateProfile(user.userId, body);
  }

  @Patch("preferences")
  updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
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
    return this.workspace.updatePreferences(user.userId, body);
  }

  @Post("study/review")
  recordReview(@CurrentUser() user: AuthenticatedUser, @Body() body: StudyReviewPayload) {
    return this.workspace.recordLearningReviewTx(user.userId, body);
  }

  @Post("study/sessions")
  upsertSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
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
    return this.workspace.upsertStudySession(user.userId, body);
  }

  @Post("study/sessions/:id/complete")
  completeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") sessionId: string,
    @Body()
    body: {
      eventId: string;
      xpEarned: number;
      wordsCount: number;
      durationSeconds: number;
      activityDate: string;
      sessionState: Record<string, unknown>;
    },
  ) {
    return this.workspace.completeStudySessionTx(user.userId, sessionId, body);
  }

  @Post("quiz/attempts")
  submitQuiz(@CurrentUser() user: AuthenticatedUser, @Body() body: QuizAttemptPayload) {
    return this.workspace.submitQuizAttemptTx(user.userId, body);
  }

  @Put("notebook/words/:vocabularyId")
  saveNotebookWord(
    @CurrentUser() user: AuthenticatedUser,
    @Param("vocabularyId") vocabularyId: string,
    @Body() body: { note?: string; savedAt?: string; collectionIds?: string[] },
  ) {
    return this.workspace.saveNotebookWord(user.userId, vocabularyId, body);
  }

  @Delete("notebook/words/:vocabularyId")
  removeNotebookWord(
    @CurrentUser() user: AuthenticatedUser,
    @Param("vocabularyId") vocabularyId: string,
  ) {
    return this.workspace.removeNotebookWord(user.userId, vocabularyId);
  }

  @Post("notebook/collections")
  createCollection(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { id: string; name: string; description?: string | null },
  ) {
    return this.workspace.createNotebookCollection(user.userId, body);
  }

  @Post("placement-tests")
  savePlacement(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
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
    return this.workspace.savePlacementAttempt(user.userId, body);
  }

  @Delete("workspace/reset")
  resetWorkspace(@CurrentUser() user: AuthenticatedUser) {
    return this.workspace.resetProgress(user.userId);
  }

  @Post("workspace/migrate-local")
  migrateLocal(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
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
    return this.workspace.migrateLocalProgress(user.userId, body);
  }
}
