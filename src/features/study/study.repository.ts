import type {
  FlashcardSourceType,
  LearningLevel,
  ReviewEvent,
  ReviewRating,
  StudySession,
  VocabularyWithProgress,
  WordProgress,
} from "@/features/shared/types";

export interface FlashcardDeck {
  id: string;
  source: FlashcardSourceType;
  title: string;
  subtitle: string;
  level: LearningLevel | "all";
  totalAvailable: number;
  wordIds: string[];
}

export interface StartFlashcardOptions {
  size?: number;
  shuffle?: boolean;
}

export interface FlashcardCompletionResult {
  session: StudySession;
  xpAwarded: number;
  alreadyClaimed: boolean;
}

export interface ReviewSubmissionResult {
  event: ReviewEvent;
  progress: WordProgress;
  xpEarned: number;
  intervalLabel: string;
}

export interface StudyRepository {
  getDecks(): FlashcardDeck[];
  getActiveSession(): StudySession | null;
  startFlashcardSession(deckId: string, options?: StartFlashcardOptions): StudySession;
  startSourceSession(
    source: FlashcardSourceType,
    options?: StartFlashcardOptions & { title?: string },
  ): StudySession;
  startCustomFlashcardSession(
    wordIds: string[],
    title?: string,
    options?: StartFlashcardOptions,
  ): StudySession;
  recordCardRating(
    sessionId: string,
    wordId: string,
    rating: ReviewRating,
  ): StudySession | null;
  recordCardResult(
    sessionId: string,
    wordId: string,
    outcome: "remembered" | "again",
  ): StudySession | null;
  shuffleSessionCards(sessionId: string): StudySession | null;
  moveSessionIndex(sessionId: string, nextIndex: number): StudySession | null;
  completeFlashcardSession(sessionId: string): FlashcardCompletionResult | null;
  clearActiveSession(): void;
  getStudySessionHistory(limit?: number): StudySession[];
  getDueQueue(now?: Date): VocabularyWithProgress[];
  getUpcomingReviewWords(now?: Date): VocabularyWithProgress[];
  submitReview(
    wordId: string,
    rating: ReviewRating,
    now?: Date,
  ): ReviewSubmissionResult | null;
  getRecentReviewEvents(limit?: number): ReviewEvent[];
  recordLessonWordRating(
    wordId: string,
    outcome: "remembered" | "again",
    lessonId?: string,
    now?: Date,
  ): Promise<{ ok: boolean; result: ReviewSubmissionResult | null; error?: string }>;
  completeQuickDashboardLesson(
    lessonId: string,
    wordIds: string[],
    xpReward: number,
    options?: { skipWordScheduling?: boolean },
  ): { xpAwarded: number; alreadyCompleted: boolean };
  isSessionCompleted(sessionId: string): boolean;
}
