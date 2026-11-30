export type PartOfSpeech =
  | "noun"
  | "verb"
  | "adjective"
  | "adverb"
  | "preposition"
  | "pronoun"
  | "conjunction"
  | "interjection"
  | "other";

export type VocabLevel = "A1" | "A2" | "B1" | "TOEIC" | null;
export type LearningLevel = "A1" | "A2" | "B1" | "TOEIC";
export type LevelFilterValue = LearningLevel | "unclassified" | "toeic-collection" | "all";

export interface LearningUnit {
  id: string;
  title: string;
  lessons: number;
  status: "completed" | "in-progress" | "locked";
  completedCount?: number;
  totalCount?: number;
}

export interface Pronunciation {
  ipa: string | null;
  audioUk: string | null;
  audioUs: string | null;
}

export interface ExampleItem {
  sentence: string;
  translation: string;
  highlight: string;
}

export interface MeaningItem {
  id: string;
  meaningVi: string;
  meaningEn: string | null;
  examples: ExampleItem[];
}

export interface WordFormItem {
  form: string;
  type: string;
}

export interface VocabularySource {
  originalIndex: number;
  originalText: string;
  verified: boolean;
}

export interface VocabularyEntry {
  id: string;
  index: number;
  word: string;
  slug: string;
  pronunciation: Pronunciation;
  partOfSpeech: PartOfSpeech[];
  meanings: MeaningItem[];
  wordForms: WordFormItem[];
  collocations: string[];
  synonyms: string[];
  antonyms: string[];
  tags: string[];
  level: VocabLevel;
  source: VocabularySource;
}

export type MasteryStatus = "new" | "learning" | "reviewing" | "mastered";
export type LearningStatus =
  | "new"
  | "learning"
  | "reviewing"
  | "mastered"
  | "remembered"
  | "due";
export type ReviewRating = "again" | "hard" | "good" | "easy";

export interface LearningRecord {
  vocabularyId: string;
  userId: string;
  status: MasteryStatus;
  firstStudiedAt: string | null;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  reviewCount: number;
  correctCount: number;
  incorrectCount: number;
  intervalDays: number;
  consecutiveSuccesses: number;
  lastRating: ReviewRating | null;
}

export interface WordProgress {
  wordId: string;
  status: LearningStatus;
  masteryStatus: MasteryStatus;
  isDue: boolean;
  saved: boolean;
  firstStudiedAt: string | null;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  reviewCount: number;
  correctCount: number;
  incorrectCount: number;
  intervalDays: number;
  consecutiveSuccesses: number;
  lastRating: ReviewRating | null;
}

export interface NotebookRecord {
  userId: string;
  vocabularyId: string;
  savedAt: string;
  note: string;
  collectionIds: string[];
}

export interface NotebookCollection {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
}

export interface Topic {
  id: string;
  title: string;
  level: LearningLevel;
  description: string;
}

export interface StudySession {
  id: string;
  kind: "flashcard" | "review" | "quiz";
  deckId: string;
  source: FlashcardSourceType;
  title: string;
  itemIds: string[];
  completedItemIds: string[];
  rememberedIds: string[];
  reviewAgainIds: string[];
  ratingsByWordId: Record<string, ReviewRating>;
  currentIndex: number;
  rewardClaimed: boolean;
  startedAt: string;
  completedAt: string | null;
}

export type FlashcardSourceType =
  | "all"
  | "A1"
  | "A2"
  | "B1"
  | "TOEIC"
  | "saved"
  | "unlearned"
  | "due"
  | "incorrect"
  | "custom";

export interface ReviewEvent {
  id: string;
  wordId: string;
  rating: ReviewRating;
  previousStatus: LearningStatus;
  nextStatus: LearningStatus;
  reviewedAt: string;
  nextReviewAt: string;
  intervalDays: number;
}

export interface MatchingPair {
  id: string;
  word: string;
  meaning: string;
}

export type QuizQuestionKind =
  | "multiple-choice"
  | "vi-to-en"
  | "en-definition"
  | "fill-blank"
  | "context-choice"
  | "listening"
  | "synonym"
  | "antonym"
  | "word-form"
  | "matching";

export interface QuizSourceRef {
  id: string;
  word: string;
  slug: string;
  meaningId?: string;
}

interface BaseQuizQuestion {
  id: string;
  kind: QuizQuestionKind;
  wordId: string;
  vocabularyId: string;
  meaningId?: string;
  level: VocabLevel;
  prompt: string;
  explanation: string;
  sourceRef: QuizSourceRef;
  correctAnswer: string;
}

export type QuizQuestion =
  | (BaseQuizQuestion & {
      kind: "multiple-choice";
      hint?: string;
      options: string[];
    })
  | (BaseQuizQuestion & {
      kind: "vi-to-en";
      hint?: string;
      options: string[];
    })
  | (BaseQuizQuestion & {
      kind: "en-definition";
      hint?: string;
      options: string[];
    })
  | (BaseQuizQuestion & {
      kind: "fill-blank";
      sentence: string;
      translation: string;
      acceptedAnswers: string[];
    })
  | (BaseQuizQuestion & {
      kind: "context-choice";
      sentenceWithBlank: string;
      translation: string;
      options: string[];
    })
  | (BaseQuizQuestion & {
      kind: "listening";
      spokenText: string;
      hint?: string;
      options: string[];
    })
  | (BaseQuizQuestion & {
      kind: "synonym";
      options: string[];
    })
  | (BaseQuizQuestion & {
      kind: "antonym";
      options: string[];
    })
  | (BaseQuizQuestion & {
      kind: "word-form";
      targetFormType: string;
      targetFormLabel: string;
      options: string[];
    })
  | (BaseQuizQuestion & {
      kind: "matching";
      pairs: MatchingPair[];
    });

export interface QuizAnswerRecord {
  questionId: string;
  wordId: string;
  vocabularyId: string;
  meaningId?: string;
  kind: QuizQuestion["kind"];
  prompt: string;
  userAnswer: string;
  correctAnswer: string;
  explanation?: string;
  isCorrect: boolean;
  skipped?: boolean;
}

export interface QuizAttempt {
  id: string;
  title: string;
  seed: number;
  score: number;
  incorrectCount: number;
  skippedCount: number;
  totalQuestions: number;
  accuracyPercent: number;
  durationMs: number;
  xpEarned: number;
  answers: QuizAnswerRecord[];
  completedAt: string;
}

export interface LearningActivity {
  dateKey: string;
  wordsCount: number;
  xpEarned: number;
  sessionsCount: number;
}

export interface ActivityLogEntry {
  id: string;
  kind: "flashcard" | "review" | "quiz" | "lesson";
  title: string;
  xpEarned: number;
  wordsCount: number;
  createdAt: string;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  target: number;
  current: number;
  unlocked: boolean;
  category: "words" | "streak" | "quiz" | "review";
}

export interface LevelProgressInfo {
  level: number;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  xpToNextLevel: number;
  progressPercent: number;
}

export type PronunciationAccent = "en-US" | "en-GB";

export interface UserPreferences {
  dailyGoalWords: number;
  preferredLevel: LearningLevel;
  accent: PronunciationAccent;
  defaultSessionSize: number;
}

export interface VocabularyQuery {
  search?: string;
  level?: LevelFilterValue;
  tag?: string | "all";
  partOfSpeech?: PartOfSpeech | "all";
  status?: LearningStatus | "all";
  savedOnly?: boolean;
  collectionId?: string | "all";
  sortBy?: "default" | "word-asc" | "word-desc" | "level";
}

export interface PaginatedVocabularyQuery extends VocabularyQuery {
  page?: number;
  pageSize?: number;
}

export interface PaginatedVocabularyResult {
  items: VocabularyWithProgress[];
  totalItems: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface VocabularyWithProgress {
  entry: VocabularyEntry;
  progress: WordProgress;
  notebook?: NotebookRecord | null;
}

export interface DatasetStatistics {
  totalEntries: number;
  totalMeanings: number;
  totalExamples: number;
  byLevel: {
    A1: number;
    A2: number;
    B1: number;
    TOEIC: number;
    unclassified: number;
  };
  toeicCollectionCount: number;
  entriesWithIpa: number;
  entriesWithAudioUk: number;
  entriesWithAudioUs: number;
  uniqueSlugs: number;
  duplicateSlugOccurrences: number;
  uniqueWords: number;
  duplicateWordOccurrences: number;
  uniqueWordsCaseInsensitive: number;
  tagCounts: Array<{ tag: string; count: number }>;
  partOfSpeechCounts: Record<PartOfSpeech, number>;
}
