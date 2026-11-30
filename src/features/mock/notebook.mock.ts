import { mockVocabularyRepository } from "@/features/mock/vocabulary.mock";
import type { NotebookQuery, NotebookRepository } from "@/features/notebook/notebook.repository";
import { getPersistedState, mapLegacyWordId, updatePersistedState } from "@/features/shared/storage";
import type {
  NotebookCollection,
  NotebookRecord,
  VocabularyWithProgress,
  WordProgress,
} from "@/features/shared/types";
import { getVocabularyStoreSnapshot } from "@/features/vocabulary/vocabulary.loader";
import { normalizeSearchText } from "@/features/vocabulary/vocabulary.normalizer";

function resolveValidEntryId(wordId: string): string | null {
  const store = getVocabularyStoreSnapshot();
  if (store.status !== "ready") return null;
  if (store.indexes.byId.has(wordId)) return wordId;
  const mapped = mapLegacyWordId(wordId);
  return store.indexes.byId.has(mapped) ? mapped : null;
}

export const mockNotebookRepository: NotebookRepository = {
  listSaved(query: NotebookQuery = {}): VocabularyWithProgress[] {
    const statusFilter = query.status ?? "all";
    const collectionId = query.collectionId ?? "all";
    const rawSearch = query.search?.trim() ?? "";

    // List all saved items matching level & collection first, then allow note search as well.
    const savedItems = mockVocabularyRepository.list({
      savedOnly: true,
      ...(query.level !== undefined ? { level: query.level } : {}),
      ...(collectionId !== "all" ? { collectionId } : {}),
      ...(statusFilter !== "all" ? { status: statusFilter } : {}),
    });

    if (!rawSearch) return savedItems;

    const searchAscii = normalizeSearchText(rawSearch);
    const searchLower = rawSearch.toLowerCase();
    const matchedByVocab = new Set(
      mockVocabularyRepository
        .list({
          savedOnly: true,
          search: rawSearch,
          ...(query.level !== undefined ? { level: query.level } : {}),
          ...(collectionId !== "all" ? { collectionId } : {}),
          ...(statusFilter !== "all" ? { status: statusFilter } : {}),
        })
        .map((item) => item.entry.id),
    );

    return savedItems.filter((item) => {
      if (matchedByVocab.has(item.entry.id)) return true;
      const note = item.notebook?.note ?? "";
      return (
        note.toLowerCase().includes(searchLower) ||
        normalizeSearchText(note).includes(searchAscii)
      );
    });
  },

  toggleSaved(wordId: string): WordProgress | null {
    return mockVocabularyRepository.toggleSaved(wordId);
  },

  saveWord(
    wordId: string,
    options: { note?: string; collectionIds?: string[] } = {},
  ): NotebookRecord | null {
    const resolvedId = resolveValidEntryId(wordId);
    if (!resolvedId) return null;

    let savedRecord: NotebookRecord | null = null;
    const nowIso = new Date().toISOString();

    updatePersistedState((prev) => {
      const existing = prev.notebookRecords[resolvedId];
      const nextRecord: NotebookRecord = {
        userId: prev.userId,
        vocabularyId: resolvedId,
        savedAt: existing?.savedAt ?? nowIso,
        note: options.note !== undefined ? options.note : (existing?.note ?? ""),
        collectionIds:
          options.collectionIds !== undefined
            ? options.collectionIds
            : (existing?.collectionIds ?? []),
      };
      savedRecord = nextRecord;
      return {
        ...prev,
        notebookRecords: {
          ...prev.notebookRecords,
          [resolvedId]: nextRecord,
        },
      };
    });

    return savedRecord;
  },

  removeWord(wordId: string): boolean {
    const resolvedId = resolveValidEntryId(wordId) ?? wordId;
    let removed = false;

    updatePersistedState((prev) => {
      if (!prev.notebookRecords[resolvedId]) return prev;
      removed = true;
      const next = { ...prev.notebookRecords };
      delete next[resolvedId];
      // Important: Removing bookmark never deletes learningRecords or reviewEvents.
      return {
        ...prev,
        notebookRecords: next,
      };
    });

    return removed;
  },

  updateNote(wordId: string, note: string): NotebookRecord | null {
    return this.saveWord(wordId, { note });
  },

  setWordCollections(wordId: string, collectionIds: string[]): NotebookRecord | null {
    return this.saveWord(wordId, { collectionIds });
  },

  getCollections(): NotebookCollection[] {
    return getPersistedState().notebookCollections;
  },

  createCollection(name: string, description?: string): NotebookCollection {
    const cleanName = name.trim() || "Bộ sưu tập mới";
    const collection: NotebookCollection = {
      id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      ...(description?.trim() ? { description: description.trim() } : {}),
      createdAt: new Date().toISOString(),
    };

    updatePersistedState((prev) => ({
      ...prev,
      notebookCollections: [...prev.notebookCollections, collection],
    }));

    return collection;
  },

  getRecord(wordId: string): NotebookRecord | null {
    const resolvedId = resolveValidEntryId(wordId) ?? wordId;
    return getPersistedState().notebookRecords[resolvedId] ?? null;
  },

  getSavedCount(): number {
    const store = getVocabularyStoreSnapshot();
    const state = getPersistedState();
    const keys = Object.keys(state.notebookRecords);
    if (store.status !== "ready") return keys.length;
    return keys.filter((id) => store.indexes.byId.has(id)).length;
  },
};
