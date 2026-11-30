import { createEmptyLearningRecord, toWordProgress } from "@/features/shared/learning-rules";
import { getPersistedState, mapLegacyWordId, updatePersistedState } from "@/features/shared/storage";
import type {
  DatasetStatistics,
  LearningRecord,
  LevelFilterValue,
  NotebookRecord,
  PaginatedVocabularyQuery,
  PaginatedVocabularyResult,
  PartOfSpeech,
  VocabLevel,
  VocabularyEntry,
  VocabularyQuery,
  VocabularyWithProgress,
  WordProgress,
} from "@/features/shared/types";
import {
  getVocabularyStoreSnapshot,
  type VocabularyDatasetStore,
} from "@/features/vocabulary/vocabulary.loader";
import { normalizeEnglish, normalizeSearchText } from "@/features/vocabulary/vocabulary.normalizer";
import type {
  RandomWordsOptions,
  VocabularyRepository,
} from "@/features/vocabulary/vocabulary.repository";

export interface VocabularyUserStateAccessor {
  getState(): {
    userId: string;
    learningRecords: Record<string, LearningRecord>;
    notebookRecords: Record<string, NotebookRecord>;
  };
  toggleSaved(wordId: string): WordProgress | null;
}

const LEVEL_SORT_ORDER: Record<string, number> = {
  A1: 1,
  A2: 2,
  B1: 3,
  TOEIC: 4,
  unclassified: 5,
};

function enrichEntry(
  entry: VocabularyEntry,
  state: ReturnType<VocabularyUserStateAccessor["getState"]>,
  now: Date = new Date(),
): VocabularyWithProgress {
  const learningRecord =
    state.learningRecords[entry.id] ?? createEmptyLearningRecord(entry.id, state.userId);
  const notebook = state.notebookRecords[entry.id] ?? null;
  const progress = toWordProgress(learningRecord, Boolean(notebook), now);
  return { entry, progress, notebook };
}

function getCandidateEntries(
  store: VocabularyDatasetStore,
  query: VocabularyQuery,
): readonly VocabularyEntry[] {
  const { indexes } = store;

  if (query.level && query.level !== "all") {
    if (query.level === "toeic-collection") {
      return indexes.toeicCollection;
    }
    return indexes.byLevel.get(query.level) ?? [];
  }

  if (query.tag && query.tag !== "all") {
    return indexes.byTag.get(query.tag) ?? [];
  }

  if (query.partOfSpeech && query.partOfSpeech !== "all") {
    return indexes.byPos.get(query.partOfSpeech) ?? [];
  }

  return store.entries;
}

function matchesSearch(
  store: VocabularyDatasetStore,
  entryId: string,
  englishQuery: string,
  asciiQuery: string,
): number {
  const row = store.indexes.searchableById.get(entryId);
  if (!row) return 0;

  if (row.wordLower === englishQuery) return 4;
  if (row.wordLower.startsWith(englishQuery)) return 3;
  if (row.wordLower.includes(englishQuery)) return 2;
  if (row.wordFormsLower.some((form) => form.includes(englishQuery))) return 2;
  if (
    row.meaningsViLower.some((m) => m.includes(englishQuery)) ||
    (asciiQuery.length > 0 && row.meaningsViAscii.some((m) => m.includes(asciiQuery))) ||
    row.meaningsEnLower.some((m) => m.includes(englishQuery))
  ) {
    return 1;
  }
  return 0;
}

function matchesStatus(progress: WordProgress, status: VocabularyQuery["status"]): boolean {
  if (!status || status === "all") return true;
  if (status === "due") return progress.isDue;
  if (status === "remembered") {
    return progress.masteryStatus === "reviewing" || progress.masteryStatus === "mastered";
  }
  return progress.masteryStatus === status;
}

function matchesLevel(
  store: VocabularyDatasetStore,
  entry: VocabularyEntry,
  level: LevelFilterValue | undefined,
): boolean {
  if (!level || level === "all") return true;
  if (level === "toeic-collection") {
    return store.indexes.toeicCollectionIds.has(entry.id);
  }
  if (level === "unclassified") {
    return entry.level === null;
  }
  return entry.level === level;
}

const defaultLocalAccessor: VocabularyUserStateAccessor = {
  getState: () => getPersistedState(),
  toggleSaved(wordId: string): WordProgress | null {
    const store = getVocabularyStoreSnapshot();
    if (store.status !== "ready") return null;

    const resolved =
      store.indexes.byId.get(wordId) ?? store.indexes.byId.get(mapLegacyWordId(wordId));
    if (!resolved) return null;

    let updated: WordProgress | null = null;
    const now = new Date();
    const nowIso = now.toISOString();

    updatePersistedState((prev) => {
      const existingNotebook = prev.notebookRecords[resolved.id];
      const nextNotebookRecords = { ...prev.notebookRecords };
      let isSaved: boolean;

      if (existingNotebook) {
        delete nextNotebookRecords[resolved.id];
        isSaved = false;
      } else {
        nextNotebookRecords[resolved.id] = {
          userId: prev.userId,
          vocabularyId: resolved.id,
          savedAt: nowIso,
          note: "",
          collectionIds: [],
        };
        isSaved = true;
      }

      const learningRecord =
        prev.learningRecords[resolved.id] ?? createEmptyLearningRecord(resolved.id, prev.userId);
      updated = toWordProgress(learningRecord, isSaved, now);

      return {
        ...prev,
        notebookRecords: nextNotebookRecords,
      };
    });

    return updated;
  },
};

export function createVocabularyRepository(
  accessor: VocabularyUserStateAccessor = defaultLocalAccessor,
): VocabularyRepository {
  return {
    getAll(): VocabularyWithProgress[] {
      const store = getVocabularyStoreSnapshot();
      if (store.status !== "ready") return [];
      const state = accessor.getState();
      const now = new Date();
      return store.entries.map((entry) => enrichEntry(entry, state, now));
    },

    list(query: VocabularyQuery = {}): VocabularyWithProgress[] {
      const store = getVocabularyStoreSnapshot();
      if (store.status !== "ready") return [];

      const state = accessor.getState();
      const now = new Date();
      const rawSearch = query.search?.trim() ?? "";
      const englishQuery = normalizeEnglish(rawSearch);
      const asciiQuery = normalizeSearchText(rawSearch);
      const hasSearch = englishQuery.length > 0;
      const tag = query.tag ?? "all";
      const pos = query.partOfSpeech ?? "all";
      const status = query.status ?? "all";
      const collectionId = query.collectionId ?? "all";
      const sortBy = query.sortBy ?? "default";

      const candidates = getCandidateEntries(store, query);
      const results: Array<{ item: VocabularyWithProgress; score: number }> = [];

      for (const entry of candidates) {
        if (!matchesLevel(store, entry, query.level)) continue;
        if (tag !== "all" && !entry.tags.includes(tag)) continue;
        if (pos !== "all" && !entry.partOfSpeech.includes(pos)) continue;

        const notebook = state.notebookRecords[entry.id] ?? null;
        if (query.savedOnly && !notebook) continue;
        if (collectionId !== "all" && (!notebook || !notebook.collectionIds.includes(collectionId))) {
          continue;
        }

        const learningRecord =
          state.learningRecords[entry.id] ?? createEmptyLearningRecord(entry.id, state.userId);
        const progress = toWordProgress(learningRecord, Boolean(notebook), now);

        if (!matchesStatus(progress, status)) continue;

        let searchScore = 0;
        if (hasSearch) {
          searchScore = matchesSearch(store, entry.id, englishQuery, asciiQuery);
          if (searchScore === 0) continue;
        }

        results.push({
          item: { entry, progress, notebook },
          score: searchScore,
        });
      }

      if (sortBy === "word-asc") {
        results.sort((a, b) => a.item.entry.word.localeCompare(b.item.entry.word));
      } else if (sortBy === "word-desc") {
        results.sort((a, b) => b.item.entry.word.localeCompare(a.item.entry.word));
      } else if (sortBy === "level") {
        results.sort((a, b) => {
          const orderA = LEVEL_SORT_ORDER[a.item.entry.level ?? "unclassified"] ?? 99;
          const orderB = LEVEL_SORT_ORDER[b.item.entry.level ?? "unclassified"] ?? 99;
          return orderA - orderB || a.item.entry.word.localeCompare(b.item.entry.word);
        });
      } else if (hasSearch) {
        results.sort((a, b) => b.score - a.score || a.item.entry.index - b.item.entry.index);
      }

      return results.map((r) => r.item);
    },

    getById(id: string): VocabularyWithProgress | null {
      const store = getVocabularyStoreSnapshot();
      if (store.status !== "ready") return null;

      const state = accessor.getState();
      const direct = store.indexes.byId.get(id);
      if (direct) {
        return enrichEntry(direct, state);
      }

      const mapped = mapLegacyWordId(id);
      if (mapped !== id) {
        const aliased = store.indexes.byId.get(mapped);
        if (aliased) return enrichEntry(aliased, state);
      }

      return null;
    },

    getBySlug(slug: string): VocabularyWithProgress[] {
      const store = getVocabularyStoreSnapshot();
      if (store.status !== "ready") return [];
      const normalized = slug.trim().toLowerCase();
      const matches = store.indexes.bySlug.get(normalized) ?? [];
      if (matches.length === 0) return [];
      const state = accessor.getState();
      const now = new Date();
      return matches.map((entry) => enrichEntry(entry, state, now));
    },

    resolveWordMatches(word: string): VocabularyWithProgress[] {
      const store = getVocabularyStoreSnapshot();
      if (store.status !== "ready") return [];
      const normalized = normalizeEnglish(word);
      if (!normalized) return [];
      const matches = store.indexes.byWordNormalized.get(normalized) ?? [];
      if (matches.length === 0) return [];
      const state = accessor.getState();
      const now = new Date();
      return matches.map((entry) => enrichEntry(entry, state, now));
    },

    search(query: string): VocabularyWithProgress[] {
      return this.list({ search: query });
    },

    getByLevel(level: VocabLevel | "unclassified" | "toeic-collection"): VocabularyWithProgress[] {
      const filterValue: LevelFilterValue = level === null ? "unclassified" : level;
      return this.list({ level: filterValue });
    },

    getByTag(tag: string): VocabularyWithProgress[] {
      return this.list({ tag });
    },

    getByPartOfSpeech(partOfSpeech: PartOfSpeech): VocabularyWithProgress[] {
      return this.list({ partOfSpeech });
    },

    getRelatedWords(id: string, limit = 6): VocabularyWithProgress[] {
      const store = getVocabularyStoreSnapshot();
      if (store.status !== "ready") return [];

      const target = store.indexes.byId.get(id) ?? store.indexes.byId.get(mapLegacyWordId(id));
      if (!target) return [];

      const state = accessor.getState();
      const now = new Date();
      const seen = new Set<string>([target.id]);
      const related: VocabularyEntry[] = [];

      for (const term of [...target.synonyms, ...target.antonyms]) {
        const matches = store.indexes.byWordNormalized.get(normalizeEnglish(term)) ?? [];
        for (const m of matches) {
          if (!seen.has(m.id)) {
            seen.add(m.id);
            related.push(m);
            if (related.length >= limit) {
              return related.map((entry) => enrichEntry(entry, state, now));
            }
          }
        }
      }

      const levelBucket =
        target.level !== null
          ? store.indexes.byLevel.get(target.level) ?? []
          : store.indexes.byLevel.get("unclassified") ?? [];

      const targetPos = new Set(target.partOfSpeech);
      for (const candidate of levelBucket) {
        if (seen.has(candidate.id)) continue;
        if (candidate.partOfSpeech.some((p) => targetPos.has(p))) {
          seen.add(candidate.id);
          related.push(candidate);
          if (related.length >= limit) break;
        }
      }

      return related.map((entry) => enrichEntry(entry, state, now));
    },

    getRandomWords(options: RandomWordsOptions = {}): VocabularyWithProgress[] {
      const store = getVocabularyStoreSnapshot();
      if (store.status !== "ready") return [];

      const count = Math.max(1, options.count ?? 10);
      const exclude = new Set(options.excludeIds ?? []);
      const pool = this.list({
        ...(options.level !== undefined ? { level: options.level } : {}),
        ...(options.tag !== undefined ? { tag: options.tag } : {}),
      }).filter((item) => !exclude.has(item.entry.id));

      if (pool.length <= count) return pool;

      let stateSeed = (options.seed ?? Date.now()) >>> 0;
      const rng = () => {
        stateSeed = (stateSeed * 1664525 + 1013904223) >>> 0;
        return stateSeed / 4294967296;
      };

      const copy = [...pool];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        const a = copy[i];
        const b = copy[j];
        if (a && b) {
          copy[i] = b;
          copy[j] = a;
        }
      }
      return copy.slice(0, count);
    },

    getPaginatedWords(query: PaginatedVocabularyQuery = {}): PaginatedVocabularyResult {
      const allMatching = this.list(query);
      const pageSize = Math.max(1, Math.min(100, query.pageSize ?? 24));
      const totalItems = allMatching.length;
      const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
      const page = Math.max(1, Math.min(totalPages, query.page ?? 1));
      const start = (page - 1) * pageSize;

      return {
        items: allMatching.slice(start, start + pageSize),
        totalItems,
        page,
        pageSize,
        totalPages,
      };
    },

    getDatasetStatistics(): DatasetStatistics {
      return getVocabularyStoreSnapshot().statistics;
    },

    getAvailableTags(): Array<{ tag: string; count: number }> {
      return getVocabularyStoreSnapshot().statistics.tagCounts;
    },

    toggleSaved(wordId: string): WordProgress | null {
      return accessor.toggleSaved(wordId);
    },
  };
}

export const mockVocabularyRepository: VocabularyRepository = createVocabularyRepository();
