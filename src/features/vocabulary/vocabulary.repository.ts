import type {
  DatasetStatistics,
  LevelFilterValue,
  PaginatedVocabularyQuery,
  PaginatedVocabularyResult,
  PartOfSpeech,
  VocabLevel,
  VocabularyQuery,
  VocabularyWithProgress,
  WordProgress,
} from "@/features/shared/types";

export interface RandomWordsOptions {
  count?: number;
  level?: LevelFilterValue;
  tag?: string;
  excludeIds?: string[];
  seed?: number;
}

export interface VocabularyRepository {
  getAll(): VocabularyWithProgress[];
  list(query?: VocabularyQuery): VocabularyWithProgress[];
  getById(id: string): VocabularyWithProgress | null;
  getBySlug(slug: string): VocabularyWithProgress[];
  resolveWordMatches(word: string): VocabularyWithProgress[];
  search(query: string): VocabularyWithProgress[];
  getByLevel(level: VocabLevel | "unclassified" | "toeic-collection"): VocabularyWithProgress[];
  getByTag(tag: string): VocabularyWithProgress[];
  getByPartOfSpeech(partOfSpeech: PartOfSpeech): VocabularyWithProgress[];
  getRelatedWords(id: string, limit?: number): VocabularyWithProgress[];
  getRandomWords(options?: RandomWordsOptions): VocabularyWithProgress[];
  getPaginatedWords(query?: PaginatedVocabularyQuery): PaginatedVocabularyResult;
  getDatasetStatistics(): DatasetStatistics;
  getAvailableTags(): Array<{ tag: string; count: number }>;
  toggleSaved(wordId: string): WordProgress | null;
}
