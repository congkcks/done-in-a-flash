import type {
  LevelFilterValue,
  NotebookCollection,
  NotebookRecord,
  VocabularyWithProgress,
  WordProgress,
} from "@/features/shared/types";

export type NotebookStatusFilter =
  | "all"
  | "new"
  | "learning"
  | "reviewing"
  | "mastered"
  | "remembered"
  | "due";

export interface NotebookQuery {
  search?: string;
  status?: NotebookStatusFilter;
  level?: LevelFilterValue;
  collectionId?: string | "all";
}

export interface NotebookRepository {
  listSaved(query?: NotebookQuery): VocabularyWithProgress[];
  toggleSaved(wordId: string): WordProgress | null;
  saveWord(
    wordId: string,
    options?: { note?: string; collectionIds?: string[] },
  ): NotebookRecord | null;
  removeWord(wordId: string): boolean;
  updateNote(wordId: string, note: string): NotebookRecord | null;
  setWordCollections(wordId: string, collectionIds: string[]): NotebookRecord | null;
  getCollections(): NotebookCollection[];
  createCollection(name: string, description?: string): NotebookCollection;
  getRecord(wordId: string): NotebookRecord | null;
  getSavedCount(): number;
}
