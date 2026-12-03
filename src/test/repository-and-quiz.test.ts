import { beforeEach, describe, expect, it, vi } from "vitest";

import { mockQuizRepository, validateQuizQuestionQuality } from "@/features/mock/quiz.mock";
import { mockVocabularyRepository } from "@/features/mock/vocabulary.mock";
import {
  isSpeechSupported,
  speakExampleSentence,
  speakVocabularyEntry,
  stopPronunciation,
} from "@/features/shared/speech";
import { resetStorageForTests } from "@/features/shared/storage";
import { splitHighlightParts } from "@/features/vocabulary/vocabulary.normalizer";
import { getVocabularyStoreSnapshot } from "@/features/vocabulary/vocabulary.loader";

describe("Vocabulary repository, pronunciation service, and quiz generator", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetStorageForTests();
  });

  it("supports lookup by ID, ambiguous slug lookup, search (VI accent-insensitive & word forms), filtering, and pagination", () => {
    expect(mockVocabularyRepository.getAll().length).toBe(3522);

    const abandon = mockVocabularyRepository.getById("word_000001");
    expect(abandon?.entry.word).toBe("abandon");

    // Ambiguous slug returns all entries rather than silently selecting first
    const closeMatches = mockVocabularyRepository.getBySlug("close");
    expect(closeMatches.length).toBe(2);
    expect(new Set(closeMatches.map((m) => m.entry.id)).size).toBe(2);

    // Vietnamese accent-insensitive search
    const viSearch = mockVocabularyRepository.search("tu bo");
    expect(viSearch.some((m) => m.entry.id === "word_000001")).toBe(true);

    // Word form search
    const formSearch = mockVocabularyRepository.search("abandoning");
    expect(formSearch.some((m) => m.entry.id === "word_000001")).toBe(true);

    // Level vs tag as separate dimensions + TOEIC deduplication
    const explicitToeic = mockVocabularyRepository.list({ level: "TOEIC" });
    expect(explicitToeic.length).toBe(14);
    const toeicCollection = mockVocabularyRepository.list({ level: "toeic-collection" });
    expect(toeicCollection.length).toBe(981);
    expect(new Set(toeicCollection.map((i) => i.entry.id)).size).toBe(981);

    const a1ToeicTagged = mockVocabularyRepository.list({ level: "A1", tag: "toeic" });
    expect(a1ToeicTagged.every((i) => i.entry.level === "A1" && i.entry.tags.includes("toeic"))).toBe(
      true,
    );

    // Pagination
    const page1 = mockVocabularyRepository.getPaginatedWords({ page: 1, pageSize: 24 });
    expect(page1.items.length).toBe(24);
    expect(page1.totalItems).toBe(3522);
    expect(page1.totalPages).toBe(Math.ceil(3522 / 24));
  });

  it("splits example highlights safely as plain text segments", () => {
    const parts = splitHighlightParts("The sailors had to abandon the sinking ship.", "abandon");
    expect(parts).toEqual([
      { text: "The sailors had to ", isHighlight: false },
      { text: "abandon", isHighlight: true },
      { text: " the sinking ship.", isHighlight: false },
    ]);
  });

  it("handles pronunciation playback with speechSynthesis mock, cancellation, and missing browser support", () => {
    // Unsupported in default jsdom
    expect(isSpeechSupported()).toBe(false);
    const entry = mockVocabularyRepository.getById("word_000001")!.entry;
    const unsupportedResult = speakVocabularyEntry(entry, "en-US");
    expect(unsupportedResult.supported).toBe(false);

    // Mock SpeechSynthesis
    const cancel = vi.fn();
    const speak = vi.fn();
    const getVoices = vi.fn().mockReturnValue([
      { lang: "en-GB", name: "UK English" },
      { lang: "en-US", name: "US English" },
    ]);

    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: { cancel, speak, getVoices },
    });
    Object.defineProperty(globalThis, "SpeechSynthesisUtterance", {
      configurable: true,
      value: class {
        text: string;
        lang = "";
        rate = 1;
        voice: unknown = null;
        onend: (() => void) | null = null;
        onerror: (() => void) | null = null;
        constructor(text: string) {
          this.text = text;
        }
      },
    });

    const ukRes = speakVocabularyEntry(entry, "en-GB");
    expect(ukRes.supported).toBe(true);
    expect(ukRes.provider).toBe("tts");
    expect(cancel).toHaveBeenCalled();
    expect(speak).toHaveBeenCalledTimes(1);

    const exRes = speakExampleSentence("This is a test sentence.", "en-US");
    expect(exRes.supported).toBe(true);
    expect(speak).toHaveBeenCalledTimes(2);

    stopPronunciation();
    // Cleanup mock
    // @ts-expect-error test cleanup
    delete window.speechSynthesis;
  });

  it("generates all quiz question kinds with unique non-ambiguous options and source references", () => {
    const generated = mockQuizRepository.generateQuiz({
      seed: 12345,
      count: 10,
      kinds: [
        "multiple-choice",
        "vi-to-en",
        "en-definition",
        "fill-blank",
        "context-choice",
        "synonym",
        "antonym",
        "word-form",
        "matching",
        "listening",
      ],
    });

    expect(generated.questions.length).toBe(10);
    for (const q of generated.questions) {
      expect(q.vocabularyId).toMatch(/^word_[0-9]{6}$/);
      expect(q.sourceRef.id).toBe(q.vocabularyId);
      expect(q.explanation.length).toBeGreaterThan(0);

      if ("options" in q) {
        const normalizedOptions = q.options.map((o) => o.trim().toLowerCase());
        expect(new Set(normalizedOptions).size).toBe(q.options.length);
        expect(q.options).toContain(q.correctAnswer);
      }
    }

    // Synonym/antonym distractors must not include valid synonyms or antonyms of target
    const synQuiz = mockQuizRepository.generateQuiz({
      seed: 777,
      count: 5,
      kinds: ["synonym"],
    });
    for (const q of synQuiz.questions) {
      if (q.kind !== "synonym") continue;
      const entry = mockVocabularyRepository.getById(q.vocabularyId)!.entry;
      const forbidden = new Set([
        entry.word.toLowerCase(),
        ...entry.synonyms.map((s) => s.toLowerCase()),
        ...entry.antonyms.map((a) => a.toLowerCase()),
      ]);
      for (const opt of q.options) {
        if (opt !== q.correctAnswer) {
          expect(forbidden.has(opt.toLowerCase())).toBe(false);
        }
      }
    }
  });

  it("passes quality validation across seeds and selects domain-compatible distractors (e.g. potato)", () => {
    const store = getVocabularyStoreSnapshot();
    const potato = mockVocabularyRepository.search("potato").find((i) => i.entry.word === "potato");
    if (potato) {
      const potatoQuiz = mockQuizRepository.generateQuiz({
        source: "custom",
        wordIds: [potato.entry.id],
        kinds: ["context-choice"],
        count: 4,
        seed: 42,
      });
      const potatoQ = potatoQuiz.questions.find((q) => q.vocabularyId === potato.entry.id);
      if (potatoQ && "options" in potatoQ) {
        expect(potatoQ.options).not.toContain("appearance");
        expect(validateQuizQuestionQuality(potatoQ, store)).toEqual([]);
      }
    }

    for (const seed of [101, 202, 303, 404, 505]) {
      const batch = mockQuizRepository.generateQuiz({ seed, count: 12 });
      for (const q of batch.questions) {
        expect(validateQuizQuestionQuality(q, store)).toEqual([]);
      }
    }
  });
});
