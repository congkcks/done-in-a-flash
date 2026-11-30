import type {
  LevelFilterValue,
  QuizAnswerRecord,
  QuizAttempt,
  QuizQuestion,
  QuizQuestionKind,
} from "@/features/shared/types";

export type QuizSource = LevelFilterValue | "saved" | "incorrect" | "custom";

export interface QuizGenerationConfig {
  level?: LevelFilterValue;
  source?: QuizSource;
  wordIds?: string[];
  kinds?: QuizQuestionKind[];
  includeListening?: boolean;
  count?: number;
  seed?: number;
}

export interface GeneratedQuiz {
  title: string;
  seed: number;
  questions: QuizQuestion[];
}

export interface QuizRepository {
  generateQuiz(config?: QuizGenerationConfig): GeneratedQuiz;
  submitQuizAttempt(params: {
    submissionId?: string;
    title: string;
    seed: number;
    durationMs?: number;
    answers: QuizAnswerRecord[];
  }): QuizAttempt;
  getAttempts(): QuizAttempt[];
}
