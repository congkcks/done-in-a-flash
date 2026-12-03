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

export interface SubmitQuizParams {
  submissionId?: string;
  quizType?: string;
  title: string;
  seed: number;
  durationMs?: number;
  answers: QuizAnswerRecord[];
}

export interface QuizSubmissionResult {
  ok: boolean;
  attempt: QuizAttempt;
  synced: boolean;
  duplicate?: boolean;
  error?: string;
}

export interface QuizRepository {
  generateQuiz(config?: QuizGenerationConfig): GeneratedQuiz;
  submitQuizAttempt(params: SubmitQuizParams): QuizAttempt;
  submitQuizAttemptWithSync(params: SubmitQuizParams): Promise<QuizSubmissionResult>;
  getAttempts(): QuizAttempt[];
}
