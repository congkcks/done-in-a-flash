import type {
  DatasetStatistics,
  PartOfSpeech,
  VocabLevel,
  VocabularyEntry,
} from "@/features/shared/types";
import { normalizeEnglish, normalizeSearchText } from "@/features/vocabulary/vocabulary.normalizer";
import { validateVocabularyDataset } from "@/features/vocabulary/vocabulary.validator";

export type VocabularyDatasetStatus = "idle" | "loading" | "ready" | "error";

export interface SearchableEntryRecord {
  id: string;
  wordLower: string;
  wordFormsLower: string[];
  meaningsViLower: string[];
  meaningsViAscii: string[];
  meaningsEnLower: string[];
}

export interface VocabularyDatasetIndexes {
  byId: Map<string, VocabularyEntry>;
  bySlug: Map<string, VocabularyEntry[]>;
  byWordNormalized: Map<string, VocabularyEntry[]>;
  byMeaningViNormalized: Map<string, VocabularyEntry[]>;
  byPos: Map<PartOfSpeech, VocabularyEntry[]>;
  byLevel: Map<NonNullable<VocabLevel> | "unclassified", VocabularyEntry[]>;
  byTag: Map<string, VocabularyEntry[]>;
  byWordForm: Map<string, VocabularyEntry[]>;
  toeicCollection: VocabularyEntry[];
  toeicCollectionIds: Set<string>;
  searchableById: Map<string, SearchableEntryRecord>;
}

export interface VocabularyDatasetStore {
  status: VocabularyDatasetStatus;
  error: string | null;
  entries: readonly VocabularyEntry[];
  indexes: VocabularyDatasetIndexes;
  statistics: DatasetStatistics;
}

const DATASET_URL = "/data/vocabup-vocabulary.json";

const ALL_POS: PartOfSpeech[] = [
  "noun",
  "verb",
  "adjective",
  "adverb",
  "preposition",
  "pronoun",
  "conjunction",
  "interjection",
  "other",
];

function createEmptyStore(
  status: VocabularyDatasetStatus = "idle",
  error: string | null = null,
): VocabularyDatasetStore {
  const byPos = new Map<PartOfSpeech, VocabularyEntry[]>();
  for (const pos of ALL_POS) byPos.set(pos, []);

  const byLevel = new Map<NonNullable<VocabLevel> | "unclassified", VocabularyEntry[]>([
    ["A1", []],
    ["A2", []],
    ["B1", []],
    ["TOEIC", []],
    ["unclassified", []],
  ]);

  return {
    status,
    error,
    entries: [],
    indexes: {
      byId: new Map(),
      bySlug: new Map(),
      byWordNormalized: new Map(),
      byMeaningViNormalized: new Map(),
      byPos,
      byLevel,
      byTag: new Map(),
      byWordForm: new Map(),
      toeicCollection: [],
      toeicCollectionIds: new Set(),
      searchableById: new Map(),
    },
    statistics: {
      totalEntries: 0,
      totalMeanings: 0,
      totalExamples: 0,
      byLevel: { A1: 0, A2: 0, B1: 0, TOEIC: 0, unclassified: 0 },
      toeicCollectionCount: 0,
      entriesWithIpa: 0,
      entriesWithAudioUk: 0,
      entriesWithAudioUs: 0,
      uniqueSlugs: 0,
      duplicateSlugOccurrences: 0,
      uniqueWords: 0,
      duplicateWordOccurrences: 0,
      uniqueWordsCaseInsensitive: 0,
      tagCounts: [],
      partOfSpeechCounts: {
        noun: 0,
        verb: 0,
        adjective: 0,
        adverb: 0,
        preposition: 0,
        pronoun: 0,
        conjunction: 0,
        interjection: 0,
        other: 0,
      },
    },
  };
}

function pushMapArray<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const existing = map.get(key);
  if (existing) {
    existing.push(value);
  } else {
    map.set(key, [value]);
  }
}

export function buildVocabularyStore(entries: VocabularyEntry[]): VocabularyDatasetStore {
  const byId = new Map<string, VocabularyEntry>();
  const bySlug = new Map<string, VocabularyEntry[]>();
  const byWordNormalized = new Map<string, VocabularyEntry[]>();
  const byMeaningViNormalized = new Map<string, VocabularyEntry[]>();
  const byPos = new Map<PartOfSpeech, VocabularyEntry[]>();
  for (const pos of ALL_POS) byPos.set(pos, []);

  const byLevel = new Map<NonNullable<VocabLevel> | "unclassified", VocabularyEntry[]>([
    ["A1", []],
    ["A2", []],
    ["B1", []],
    ["TOEIC", []],
    ["unclassified", []],
  ]);

  const byTag = new Map<string, VocabularyEntry[]>();
  const byWordForm = new Map<string, VocabularyEntry[]>();
  const toeicCollection: VocabularyEntry[] = [];
  const toeicCollectionIds = new Set<string>();
  const searchableById = new Map<string, SearchableEntryRecord>();

  const exactWords = new Set<string>();
  let totalMeanings = 0;
  let totalExamples = 0;
  let entriesWithIpa = 0;
  let entriesWithAudioUk = 0;
  let entriesWithAudioUs = 0;

  for (const entry of entries) {
    byId.set(entry.id, entry);
    pushMapArray(bySlug, entry.slug, entry);
    pushMapArray(byWordNormalized, normalizeEnglish(entry.word), entry);
    exactWords.add(entry.word);

    const levelKey = entry.level ?? "unclassified";
    pushMapArray(byLevel, levelKey, entry);

    for (const pos of entry.partOfSpeech) {
      pushMapArray(byPos, pos, entry);
    }

    for (const tag of entry.tags) {
      pushMapArray(byTag, tag, entry);
    }

    if ((entry.level === "TOEIC" || entry.tags.includes("toeic")) && !toeicCollectionIds.has(entry.id)) {
      toeicCollectionIds.add(entry.id);
      toeicCollection.push(entry);
    }

    if (entry.pronunciation.ipa) entriesWithIpa += 1;
    if (entry.pronunciation.audioUk) entriesWithAudioUk += 1;
    if (entry.pronunciation.audioUs) entriesWithAudioUs += 1;

    const meaningsViLower: string[] = [];
    const meaningsViAscii: string[] = [];
    const meaningsEnLower: string[] = [];

    for (const meaning of entry.meanings) {
      totalMeanings += 1;
      totalExamples += meaning.examples.length;
      const normalizedVi = normalizeSearchText(meaning.meaningVi);
      pushMapArray(byMeaningViNormalized, normalizedVi, entry);
      meaningsViLower.push(meaning.meaningVi.toLowerCase());
      meaningsViAscii.push(normalizedVi);
      if (meaning.meaningEn) {
        meaningsEnLower.push(meaning.meaningEn.toLowerCase());
      }
    }

    const wordFormsLower: string[] = [];
    for (const wf of entry.wordForms) {
      const normalizedForm = normalizeEnglish(wf.form);
      pushMapArray(byWordForm, normalizedForm, entry);
      wordFormsLower.push(normalizedForm);
    }

    searchableById.set(entry.id, {
      id: entry.id,
      wordLower: normalizeEnglish(entry.word),
      wordFormsLower,
      meaningsViLower,
      meaningsViAscii,
      meaningsEnLower,
    });
  }

  const tagCounts = [...byTag.entries()]
    .map(([tag, list]) => ({ tag, count: list.length }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));

  const partOfSpeechCounts: Record<PartOfSpeech, number> = {
    noun: byPos.get("noun")?.length ?? 0,
    verb: byPos.get("verb")?.length ?? 0,
    adjective: byPos.get("adjective")?.length ?? 0,
    adverb: byPos.get("adverb")?.length ?? 0,
    preposition: byPos.get("preposition")?.length ?? 0,
    pronoun: byPos.get("pronoun")?.length ?? 0,
    conjunction: byPos.get("conjunction")?.length ?? 0,
    interjection: byPos.get("interjection")?.length ?? 0,
    other: byPos.get("other")?.length ?? 0,
  };

  const statistics: DatasetStatistics = {
    totalEntries: entries.length,
    totalMeanings,
    totalExamples,
    byLevel: {
      A1: byLevel.get("A1")?.length ?? 0,
      A2: byLevel.get("A2")?.length ?? 0,
      B1: byLevel.get("B1")?.length ?? 0,
      TOEIC: byLevel.get("TOEIC")?.length ?? 0,
      unclassified: byLevel.get("unclassified")?.length ?? 0,
    },
    toeicCollectionCount: toeicCollection.length,
    entriesWithIpa,
    entriesWithAudioUk,
    entriesWithAudioUs,
    uniqueSlugs: bySlug.size,
    duplicateSlugOccurrences: entries.length - bySlug.size,
    uniqueWords: exactWords.size,
    duplicateWordOccurrences: entries.length - exactWords.size,
    uniqueWordsCaseInsensitive: byWordNormalized.size,
    tagCounts,
    partOfSpeechCounts,
  };

  return {
    status: "ready",
    error: null,
    entries: Object.freeze([...entries]),
    indexes: {
      byId,
      bySlug,
      byWordNormalized,
      byMeaningViNormalized,
      byPos,
      byLevel,
      byTag,
      byWordForm,
      toeicCollection,
      toeicCollectionIds,
      searchableById,
    },
    statistics,
  };
}

let cachedStore: VocabularyDatasetStore = createEmptyStore("idle");
let inFlightPromise: Promise<VocabularyDatasetStore> | null = null;
const storeListeners = new Set<() => void>();

function notifyStoreListeners(): void {
  for (const listener of storeListeners) {
    listener();
  }
}

export function subscribeVocabularyStore(listener: () => void): () => void {
  storeListeners.add(listener);
  return () => {
    storeListeners.delete(listener);
  };
}

export function getVocabularyStoreSnapshot(): VocabularyDatasetStore {
  return cachedStore;
}

export function seedVocabularyStoreDirect(entries: VocabularyEntry[]): VocabularyDatasetStore {
  cachedStore = buildVocabularyStore(entries);
  inFlightPromise = null;
  notifyStoreListeners();
  return cachedStore;
}

export function resetVocabularyLoaderForTests(): void {
  cachedStore = createEmptyStore("idle");
  inFlightPromise = null;
  notifyStoreListeners();
}

export interface LoadVocabularyOptions {
  url?: string;
  forceReload?: boolean;
  fetcher?: typeof fetch;
  validate?: boolean;
}

export async function loadVocabularyDataset(
  options: LoadVocabularyOptions = {},
): Promise<VocabularyDatasetStore> {
  if (!options.forceReload && cachedStore.status === "ready") {
    return cachedStore;
  }

  if (!options.forceReload && inFlightPromise) {
    return inFlightPromise;
  }

  const url = options.url ?? DATASET_URL;
  const fetcher = options.fetcher ?? (typeof fetch !== "undefined" ? fetch : undefined);
  const shouldValidate = options.validate ?? Boolean(import.meta.env?.DEV);

  cachedStore = createEmptyStore("loading");
  notifyStoreListeners();

  inFlightPromise = (async () => {
    try {
      let rawJson: unknown;

      if (typeof window !== "undefined" && fetcher) {
        const response = await fetcher(url);
        if (!response.ok) {
          throw new Error(`Không thể tải dữ liệu từ vựng (HTTP ${response.status}).`);
        }
        rawJson = (await response.json()) as unknown;
      } else if (fetcher && options.fetcher) {
        const response = await fetcher(url);
        if (!response.ok) {
          throw new Error(`Không thể tải dữ liệu từ vựng (HTTP ${response.status}).`);
        }
        rawJson = (await response.json()) as unknown;
      } else {
        throw new Error("Trình duyệt không hỗ trợ fetch để tải dữ liệu từ vựng.");
      }

      if (shouldValidate) {
        const validation = validateVocabularyDataset(rawJson);
        if (!validation.valid) {
          throw new Error(
            `Dữ liệu từ vựng không khớp schema: ${validation.errors.slice(0, 3).join("; ")}`,
          );
        }
      } else if (!Array.isArray(rawJson)) {
        throw new Error("Dữ liệu từ vựng phải là một mảng JSON.");
      }

      const entries = rawJson as VocabularyEntry[];
      cachedStore = buildVocabularyStore(entries);
      notifyStoreListeners();
      return cachedStore;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Đã xảy ra lỗi khi tải bộ từ vựng.";
      cachedStore = createEmptyStore("error", message);
      notifyStoreListeners();
      return cachedStore;
    } finally {
      inFlightPromise = null;
    }
  })();

  return inFlightPromise;
}
