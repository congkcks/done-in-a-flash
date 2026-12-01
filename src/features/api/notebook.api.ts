import { apiRequest } from "@/features/api/http-client";
import {
  enqueueCloudMutation,
  getCloudSnapshot,
  updateCloudSnapshot,
} from "@/features/api/sync.service";
import { createVocabularyRepository } from "@/features/mock/vocabulary.mock";
import type { NotebookQuery, NotebookRepository } from "@/features/notebook/notebook.repository";
import { createEmptyLearningRecord, toWordProgress } from "@/features/shared/learning-rules";
import { mapLegacyWordId } from "@/features/shared/storage";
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
  if (store.status !== "ready") return wordId;
  if (store.indexes.byId.has(wordId)) return wordId;
  const mapped = mapLegacyWordId(wordId);
  return store.indexes.byId.has(mapped) ? mapped : null;
}

export function createApiNotebookRepository(): NotebookRepository {
  const vocabRepo = createVocabularyRepository({
    getState: () => {
      const snap = getCloudSnapshot();
      return {
        userId: snap.userId,
        learningRecords: snap.learningRecords,
        notebookRecords: snap.notebookRecords,
      };
    },
    toggleSaved: (wordId) => repo.toggleSaved(wordId),
  });

  const repo: NotebookRepository = {
    listSaved(query: NotebookQuery = {}): VocabularyWithProgress[] {
      const statusFilter = query.status ?? "all";
      const collectionId = query.collectionId ?? "all";
      const rawSearch = query.search?.trim() ?? "";

      const savedItems = vocabRepo.list({
        savedOnly: true,
        ...(query.level !== undefined ? { level: query.level } : {}),
        ...(collectionId !== "all" ? { collectionId } : {}),
        ...(statusFilter !== "all" ? { status: statusFilter } : {}),
      });

      if (!rawSearch) return savedItems;

      const searchAscii = normalizeSearchText(rawSearch);
      const searchLower = rawSearch.toLowerCase();
      const matchedByVocab = new Set(
        vocabRepo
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
      const resolvedId = resolveValidEntryId(wordId);
      if (!resolvedId) return null;

      const snap = getCloudSnapshot();
      const existing = snap.notebookRecords[resolvedId];
      const now = new Date();

      if (existing) {
        this.removeWord(resolvedId);
        const lr = snap.learningRecords[resolvedId] ?? createEmptyLearningRecord(resolvedId, snap.userId);
        return toWordProgress(lr, false, now);
      }

      this.saveWord(resolvedId);
      const lr = snap.learningRecords[resolvedId] ?? createEmptyLearningRecord(resolvedId, snap.userId);
      return toWordProgress(lr, true, now);
    },

    saveWord(
      wordId: string,
      options: { note?: string; collectionIds?: string[] } = {},
    ): NotebookRecord | null {
      const resolvedId = resolveValidEntryId(wordId);
      if (!resolvedId) return null;

      const snap = getCloudSnapshot();
      const existing = snap.notebookRecords[resolvedId];
      const nowIso = new Date().toISOString();
      const nextRecord: NotebookRecord = {
        userId: snap.userId,
        vocabularyId: resolvedId,
        savedAt: existing?.savedAt ?? nowIso,
        note: options.note !== undefined ? options.note : (existing?.note ?? ""),
        collectionIds:
          options.collectionIds !== undefined
            ? options.collectionIds
            : (existing?.collectionIds ?? []),
      };

      updateCloudSnapshot((prev) => ({
        ...prev,
        notebookRecords: {
          ...prev.notebookRecords,
          [resolvedId]: nextRecord,
        },
      }));

      void enqueueCloudMutation({
        id: `nb-save-${resolvedId}-${Date.now()}`,
        kind: "upsert",
        description: `Lưu từ "${resolvedId}" vào sổ tay`,
        run: async () => {
          await apiRequest(`/api/notebook/words/${encodeURIComponent(resolvedId)}`, {
            method: "PUT",
            body: JSON.stringify({
              note: nextRecord.note,
              savedAt: nextRecord.savedAt,
              ...(options.collectionIds !== undefined ? { collectionIds: options.collectionIds } : {}),
            }),
          });
        },
      });

      return nextRecord;
    },

    removeWord(wordId: string): boolean {
      const resolvedId = resolveValidEntryId(wordId) ?? wordId;
      const snap = getCloudSnapshot();
      if (!snap.notebookRecords[resolvedId]) return false;

      updateCloudSnapshot((prev) => {
        const next = { ...prev.notebookRecords };
        delete next[resolvedId];
        return { ...prev, notebookRecords: next };
      });

      void enqueueCloudMutation({
        id: `nb-del-${resolvedId}-${Date.now()}`,
        kind: "delete",
        description: `Xóa từ "${resolvedId}" khỏi sổ tay`,
        run: async () => {
          await apiRequest(`/api/notebook/words/${encodeURIComponent(resolvedId)}`, {
            method: "DELETE",
          });
        },
      });

      return true;
    },

    updateNote(wordId: string, note: string): NotebookRecord | null {
      return this.saveWord(wordId, { note });
    },

    setWordCollections(wordId: string, collectionIds: string[]): NotebookRecord | null {
      return this.saveWord(wordId, { collectionIds });
    },

    getCollections(): NotebookCollection[] {
      return getCloudSnapshot().notebookCollections;
    },

    createCollection(name: string, description?: string): NotebookCollection {
      const snap = getCloudSnapshot();
      const cleanName = name.trim() || "Bộ sưu tập mới";
      const collection: NotebookCollection = {
        id: `${snap.userId}:col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        ...(description?.trim() ? { description: description.trim() } : {}),
        createdAt: new Date().toISOString(),
      };

      updateCloudSnapshot((prev) => ({
        ...prev,
        notebookCollections: [...prev.notebookCollections, collection],
      }));

      void enqueueCloudMutation({
        id: `nb-col-${collection.id}`,
        kind: "upsert",
        description: `Tạo bộ sưu tập "${cleanName}"`,
        run: async () => {
          await apiRequest("/api/notebook/collections", {
            method: "POST",
            body: JSON.stringify({
              id: collection.id,
              name: collection.name,
              description: collection.description ?? null,
            }),
          });
        },
      });

      return collection;
    },

    getRecord(wordId: string): NotebookRecord | null {
      const resolvedId = resolveValidEntryId(wordId) ?? wordId;
      return getCloudSnapshot().notebookRecords[resolvedId] ?? null;
    },

    getSavedCount(): number {
      const store = getVocabularyStoreSnapshot();
      const keys = Object.keys(getCloudSnapshot().notebookRecords);
      if (store.status !== "ready") return keys.length;
      return keys.filter((id) => store.indexes.byId.has(id)).length;
    },
  };

  return repo;
}
