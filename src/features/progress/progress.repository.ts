import type {
  Achievement,
  ActivityLogEntry,
  LearningLevel,
  LearningUnit,
  LevelProgressInfo,
  ReviewEvent,
  StudySession,
  UserPreferences,
  VocabularyWithProgress,
} from "@/features/shared/types";

export interface ProgressActivityPoint {
  dateKey: string;
  day: string;
  words: number;
  xp: number;
}

export interface LevelProgressBreakdown {
  level: LearningLevel | "unclassified";
  label: string;
  total: number;
  studied: number;
  mastered: number;
  percent: number;
}

export interface WeakWordSummary {
  item: VocabularyWithProgress;
  incorrectCount: number;
  correctCount: number;
}

export interface ProgressOverview {
  learnerName: string;
  learnerInitials: string;
  learnerEmail: string;
  signedIn: boolean;
  preferences: UserPreferences;
  levelInfo: LevelProgressInfo;
  streakDays: number;
  dailyGoal: {
    completedWords: number;
    targetWords: number;
    percent: number;
  };
  wordCounts: {
    total: number;
    learned: number;
    remembered: number;
    learning: number;
    reviewing: number;
    mastered: number;
    due: number;
    newWords: number;
    saved: number;
  };
  levelProgress: LevelProgressBreakdown[];
  weeklyActivity: ProgressActivityPoint[];
  recentActivities: ProgressActivityPoint[];
  achievements: Achievement[];
  activityLogs: ActivityLogEntry[];
  reviewEvents: ReviewEvent[];
  sessionHistory: StudySession[];
  frequentlyIncorrectWords: WeakWordSummary[];
  quizStats: {
    totalAttempts: number;
    averageAccuracy: number;
    bestAccuracy: number;
  };
  currentLesson: {
    id: string;
    title: string;
    subtitle: string;
    completedWords: number;
    totalWords: number;
    completedToday: boolean;
    wordIds: string[];
  };
}

export interface ProgressRepository {
  getOverview(): ProgressOverview;
  getLearningUnits(level: LearningLevel): LearningUnit[];
  updatePreferences(partial: Partial<UserPreferences>): UserPreferences;
  resetDemoData(): void;
  subscribe(listener: () => void): () => void;
  hydrate(): void;
  getStorageNotice(): string | null;
}
