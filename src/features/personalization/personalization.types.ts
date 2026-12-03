import type {
  LearningLevel,
  LearningRecord,
  NotebookRecord,
  PronunciationAccent,
  QuizAttempt,
  QuizQuestion,
  QuizQuestionKind,
  VocabularyEntry,
  WordProgress,
} from "@/features/shared/types";

export type LearningPurpose = "everyday" | "communication" | "work" | "toeic" | "general";
export type TargetExam = "none" | "toeic" | "ielts" | "communication";

export interface UserProfile {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  englishLevel: LearningLevel;
  targetLevel: LearningLevel;
  learningPurpose: LearningPurpose;
  timezone: string;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PersonalizationPreferences {
  dailyNewWordsGoal: number;
  dailyReviewGoal: number;
  dailyStudyMinutes: number;
  preferredLearningModes: Array<"flashcard" | "quiz" | "review">;
  pronunciationAccent: PronunciationAccent;
  preferredTopics: string[];
  targetExam: TargetExam;
  notificationPreferences: {
    dailyReminder: boolean;
    reviewAlerts: boolean;
  };
}

export interface OnboardingInput {
  displayName: string;
  englishLevel: LearningLevel;
  targetLevel: LearningLevel;
  learningPurpose: LearningPurpose;
  targetExam: TargetExam;
  preferredTopics: string[];
  dailyStudyMinutes: number;
  dailyNewWordsGoal: number;
  accent: PronunciationAccent;
}

export type RecommendationReason =
  | "due_for_review"
  | "frequently_incorrect"
  | "currently_learning"
  | "matches_level"
  | "matches_topic"
  | "matches_toeic_goal";

export interface RecommendationWeights {
  overdueBase: number;
  overduePerDay: number;
  incorrectBase: number;
  incorrectPerCount: number;
  learningStatus: number;
  levelMatch: number;
  topicMatch: number;
  toeicGoalMatch: number;
}

export interface VocabularyRecommendation {
  entry: VocabularyEntry;
  progress: WordProgress;
  score: number;
  reasons: RecommendationReason[];
  reasonLabels: string[];
}

export interface DailyLearningPlan {
  dateKey: string;
  dueReviewIds: string[];
  weakWordIds: string[];
  newWordIds: string[];
  quizWordIds: string[];
  quizQuestionCount: number;
  estimatedMinutes: number;
  dailyGoalWords: number;
  completedTodayWords: number;
  goalPercent: number;
  unfinishedSessionId: string | null;
  unfinishedSessionTitle: string | null;
}

export interface PlacementQuestionItem {
  question: QuizQuestion;
  targetLevel: "A1" | "A2" | "B1";
}

export interface PlacementAnswerEntry {
  questionId: string;
  vocabularyId: string;
  targetLevel: "A1" | "A2" | "B1";
  kind: QuizQuestionKind;
  isCorrect: boolean;
}

export interface PlacementTestResult {
  id: string;
  estimatedLevel: "A1" | "A2" | "B1";
  recommendedTargetLevel?: LearningLevel;
  score: number;
  totalQuestions: number;
  accuracyPercent: number;
  breakdownByLevel: Record<
    "A1" | "A2" | "B1",
    { correct: number; total: number; accuracyPercent: number }
  >;
  answeredItems?: Array<{
    vocabularyId: string;
    targetLevel: "A1" | "A2" | "B1";
    isCorrect: boolean;
  }>;
  disclaimer: string;
  completedAt: string;
}

export interface AdaptiveQuizPlan {
  targetDifficulty: LearningLevel;
  prioritizedWordIds: string[];
  prioritizedKinds: QuizQuestionKind[];
  questionCount: number;
  adaptationReason: string;
}

export interface PersonalizationContextSnapshot {
  profile: UserProfile;
  preferences: PersonalizationPreferences;
  learningRecords: Record<string, LearningRecord>;
  notebookRecords: Record<string, NotebookRecord>;
  quizAttempts: QuizAttempt[];
  entries: readonly VocabularyEntry[];
  toeicCollectionIds: ReadonlySet<string>;
}
