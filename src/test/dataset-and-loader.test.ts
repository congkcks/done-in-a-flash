import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { VocabularyEntry } from "@/features/shared/types";
import {
  getVocabularyStoreSnapshot,
  loadVocabularyDataset,
  resetVocabularyLoaderForTests,
} from "@/features/vocabulary/vocabulary.loader";
import { validateVocabularyDataset } from "@/features/vocabulary/vocabulary.validator";
import { seedTestVocabularyDataset } from "@/test/setup";

const rootJsonPath = path.resolve(process.cwd(), "vocabup-vocabulary.json");
const publicJsonPath = path.resolve(process.cwd(), "public/data/vocabup-vocabulary.json");
const rawRootDataset = JSON.parse(fs.readFileSync(rootJsonPath, "utf8")) as VocabularyEntry[];

describe("VocabUp dataset and centralized loader", () => {
  beforeEach(() => {
    seedTestVocabularyDataset();
  });

  afterEach(() => {
    seedTestVocabularyDataset();
    vi.restoreAllMocks();
  });

  it("validates the full 3,522-entry dataset against the official schema contract", () => {
    const result = validateVocabularyDataset(rawRootDataset);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("keeps public/data/vocabup-vocabulary.json identical to root vocabup-vocabulary.json", () => {
    const rootText = fs.readFileSync(rootJsonPath, "utf8");
    const publicText = fs.readFileSync(publicJsonPath, "utf8");
    expect(publicText).toBe(rootText);
  });

  it("recalculates exact dataset statistics without hardcoding", () => {
    const store = getVocabularyStoreSnapshot();
    expect(store.status).toBe("ready");
    expect(store.statistics.totalEntries).toBe(3522);
    expect(store.statistics.totalMeanings).toBe(4408);
    expect(store.statistics.totalExamples).toBe(4408);
    expect(store.statistics.byLevel).toEqual({
      A1: 824,
      A2: 951,
      B1: 1726,
      TOEIC: 14,
      unclassified: 7,
    });
    expect(store.statistics.toeicCollectionCount).toBe(981);
    expect(store.statistics.entriesWithIpa).toBe(3519);
    expect(store.statistics.entriesWithAudioUk).toBe(0);
    expect(store.statistics.entriesWithAudioUs).toBe(0);
    expect(store.statistics.duplicateSlugOccurrences).toBe(56);
    expect(store.statistics.duplicateWordOccurrences).toBe(52);
    expect(store.indexes.byId.size).toBe(3522);
  });

  it("preserves multiple meanings, nullable fields, multi-word entries, inflected highlights, and empty optional arrays", () => {
    const { indexes } = getVocabularyStoreSnapshot();

    // Multiple meanings (word_000001 abandon has 2 meanings)
    const abandon = indexes.byId.get("word_000001");
    expect(abandon?.meanings.length).toBeGreaterThanOrEqual(2);
    expect(abandon?.level).toBeNull();
    expect(abandon?.tags).toEqual([]);

    // Nullable IPA entries
    expect(indexes.byId.get("word_000153")?.pronunciation.ipa).toBeNull();
    expect(indexes.byId.get("word_001003")?.pronunciation.ipa).toBeNull();
    expect(indexes.byId.get("word_002487")?.pronunciation.ipa).toBeNull();

    // Multi-word with parentheses
    expect(indexes.byId.get("word_003421")?.word).toBe("as well (as)");

    // Inflected highlight
    const abandoned = indexes.byId.get("word_000002");
    expect(abandoned?.meanings[0]?.examples[0]?.highlight).toBe("abandoned");

    // Duplicate slug group ('close' adj vs verb)
    expect((indexes.bySlug.get("close") ?? []).length).toBe(2);
  });

  it("caches loaded dataset and exposes error state on fetch failure without copying into localStorage", async () => {
    resetVocabularyLoaderForTests();
    expect(getVocabularyStoreSnapshot().status).toBe("idle");

    const failingFetcher = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
    } as Response);

    const failedStore = await loadVocabularyDataset({ fetcher: failingFetcher });
    expect(failedStore.status).toBe("error");
    expect(failedStore.error).toContain("503");

    const sample = rawRootDataset.slice(0, 10);
    const okFetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => sample,
    } as Response);

    const loaded = await loadVocabularyDataset({ fetcher: okFetcher, forceReload: true });
    expect(loaded.status).toBe("ready");
    expect(loaded.entries.length).toBe(10);

    // Subsequent call uses cache without calling fetcher again
    await loadVocabularyDataset({ fetcher: okFetcher });
    expect(okFetcher).toHaveBeenCalledTimes(1);

    // Never writes dataset to localStorage
    expect(window.localStorage.length).toBe(0);
  });
});
