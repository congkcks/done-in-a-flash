import type {
  GeneratedQuiz,
  QuizGenerationConfig,
  QuizRepository,
} from "@/features/quiz/quiz.repository";
import { getLocalDateKey } from "@/features/shared/date";
import {
  applyQuizAnswerToLearningRecord,
  calculateQuizScore,
  createEmptyLearningRecord,
} from "@/features/shared/learning-rules";
import {
  getPersistedState,
  mapLegacyWordId,
  updatePersistedState,
  upsertTodayActivity,
} from "@/features/shared/storage";
import type {
  ActivityLogEntry,
  LearningRecord,
  QuizAnswerRecord,
  QuizAttempt,
  QuizQuestion,
  QuizQuestionKind,
  VocabularyEntry,
} from "@/features/shared/types";
import {
  getVocabularyStoreSnapshot,
  type VocabularyDatasetStore,
} from "@/features/vocabulary/vocabulary.loader";
import {
  buildFillBlankFromExample,
  formatWordFormType,
  getAcceptedWordAnswers,
  getPrimaryMeaningVi,
  normalizeEnglish,
} from "@/features/vocabulary/vocabulary.normalizer";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    const swap = copy[j];
    if (tmp !== undefined && swap !== undefined) {
      copy[i] = swap;
      copy[j] = tmp;
    }
  }
  return copy;
}

function getPoolForConfig(
  store: VocabularyDatasetStore,
  config: QuizGenerationConfig,
): VocabularyEntry[] {
  const state = getPersistedState();
  const source = config.source ?? config.level ?? "all";

  if (config.wordIds && config.wordIds.length > 0) {
    const picked: VocabularyEntry[] = [];
    const seen = new Set<string>();
    for (const rawId of config.wordIds) {
      const id = store.indexes.byId.has(rawId) ? rawId : mapLegacyWordId(rawId);
      const entry = store.indexes.byId.get(id);
      if (entry && !seen.has(entry.id)) {
        seen.add(entry.id);
        picked.push(entry);
      }
    }
    if (picked.length > 0) return picked;
  }

  switch (source) {
    case "saved": {
      const saved = store.entries.filter((e) => Boolean(state.notebookRecords[e.id]));
      return saved.length > 0 ? saved : [...store.entries];
    }
    case "incorrect": {
      const weak = store.entries.filter((e) => (state.learningRecords[e.id]?.incorrectCount ?? 0) > 0);
      return weak.length > 0 ? weak : [...store.entries];
    }
    case "toeic-collection":
    case "TOEIC":
      return [...store.indexes.toeicCollection];
    case "unclassified":
      return [...(store.indexes.byLevel.get("unclassified") ?? [])];
    case "A1":
    case "A2":
    case "B1":
      return [...(store.indexes.byLevel.get(source) ?? [])];
    default:
      return [...store.entries];
  }
}

function pickCompatibleDistractorEntries(
  target: VocabularyEntry,
  allEntries: readonly VocabularyEntry[],
  rng: () => number,
  count: number,
  excludeTermsLower: Set<string>,
  labelFor: (entry: VocabularyEntry) => string | null,
): string[] {
  const targetPos = new Set(target.partOfSpeech);
  const samePosBucket: VocabularyEntry[] = [];
  for (const pos of targetPos) {
    for (const candidate of allEntries) {
      if (candidate.id !== target.id && candidate.partOfSpeech.includes(pos)) {
        samePosBucket.push(candidate);
      }
    }
  }

  const pickFrom = (candidates: readonly VocabularyEntry[], chosen: string[], usedLabels: Set<string>) => {
    if (chosen.length >= count) return;
    // Sample randomly without shuffling all 3,522 items repeatedly
    const total = candidates.length;
    if (total === 0) return;
    const maxAttempts = Math.min(total * 3, 250);
    for (let attempt = 0; attempt < maxAttempts && chosen.length < count; attempt += 1) {
      const candidate = candidates[Math.floor(rng() * total)];
      if (!candidate || candidate.id === target.id) continue;
      const wordLower = normalizeEnglish(candidate.word);
      if (excludeTermsLower.has(wordLower)) continue;

      const label = labelFor(candidate);
      if (!label) continue;
      const labelNorm = label.trim().toLowerCase();
      if (!labelNorm || usedLabels.has(labelNorm) || excludeTermsLower.has(labelNorm)) continue;

      usedLabels.add(labelNorm);
      excludeTermsLower.add(wordLower);
      chosen.push(label);
    }
  };

  const chosen: string[] = [];
  const usedLabels = new Set<string>();
  pickFrom(samePosBucket, chosen, usedLabels);
  if (chosen.length < count) {
    pickFrom(allEntries, chosen, usedLabels);
  }
  return chosen;
}

function buildEnToViQuestion(
  entry: VocabularyEntry,
  allEntries: readonly VocabularyEntry[],
  rng: () => number,
  index: number,
): QuizQuestion | null {
  const meaning = entry.meanings[0];
  if (!meaning) return null;
  const correct = meaning.meaningVi;
  const exclude = new Set<string>([
    normalizeEnglish(entry.word),
    correct.trim().toLowerCase(),
  ]);
  for (const m of entry.meanings) {
    exclude.add(m.meaningVi.trim().toLowerCase());
  }

  const distractors = pickCompatibleDistractorEntries(
    entry,
    allEntries,
    rng,
    3,
    exclude,
    (candidate) => candidate.meanings[0]?.meaningVi ?? null,
  );
  if (distractors.length < 3) return null;

  const options = seededShuffle([correct, ...distractors], rng);
  const ipaHint = entry.pronunciation.ipa ? `${entry.pronunciation.ipa} · ` : "";
  return {
    id: `q-mc-${entry.id}-${index}`,
    kind: "multiple-choice",
    wordId: entry.id,
    vocabularyId: entry.id,
    meaningId: meaning.id,
    level: entry.level,
    prompt: `Nghĩa tiếng Việt của từ "${entry.word}" là gì?`,
    hint: `${ipaHint}${entry.partOfSpeech.join(", ")}`,
    options,
    correctAnswer: correct,
    explanation: `"${entry.word}" (${entry.partOfSpeech.join(", ")}) có nghĩa: ${correct}.`,
    sourceRef: { id: entry.id, word: entry.word, slug: entry.slug, meaningId: meaning.id },
  };
}

function buildViToEnQuestion(
  entry: VocabularyEntry,
  store: VocabularyDatasetStore,
  rng: () => number,
  index: number,
): QuizQuestion | null {
  const meaning = entry.meanings[0];
  if (!meaning) return null;

  // Avoid ambiguous meanings shared by multiple words in the dataset
  const sameMeaningEntries =
    store.indexes.byMeaningViNormalized.get(meaning.meaningVi.trim().toLowerCase()) ?? [];
  const exclude = new Set<string>([normalizeEnglish(entry.word)]);
  for (const other of sameMeaningEntries) {
    exclude.add(normalizeEnglish(other.word));
  }
  for (const syn of entry.synonyms) {
    exclude.add(normalizeEnglish(syn));
  }

  const distractors = pickCompatibleDistractorEntries(
    entry,
    store.entries,
    rng,
    3,
    exclude,
    (candidate) => {
      if (
        candidate.meanings.some(
          (m) => m.meaningVi.trim().toLowerCase() === meaning.meaningVi.trim().toLowerCase(),
        )
      ) {
        return null;
      }
      return candidate.word;
    },
  );
  if (distractors.length < 3) return null;

  const options = seededShuffle([entry.word, ...distractors], rng);
  return {
    id: `q-v2e-${entry.id}-${index}`,
    kind: "vi-to-en",
    wordId: entry.id,
    vocabularyId: entry.id,
    meaningId: meaning.id,
    level: entry.level,
    prompt: `Từ tiếng Anh nào mang nghĩa "${meaning.meaningVi}"?`,
    hint: entry.partOfSpeech.join(", "),
    options,
    correctAnswer: entry.word,
    explanation: `"${entry.word}" mang nghĩa "${meaning.meaningVi}".`,
    sourceRef: { id: entry.id, word: entry.word, slug: entry.slug, meaningId: meaning.id },
  };
}

function buildEnDefinitionQuestion(
  entry: VocabularyEntry,
  allEntries: readonly VocabularyEntry[],
  rng: () => number,
  index: number,
): QuizQuestion | null {
  const meaning = entry.meanings.find((m) => Boolean(m.meaningEn && m.meaningEn.trim().length > 0));
  if (!meaning || !meaning.meaningEn) return null;

  const exclude = new Set<string>([normalizeEnglish(entry.word)]);
  for (const syn of entry.synonyms) exclude.add(normalizeEnglish(syn));

  const distractors = pickCompatibleDistractorEntries(
    entry,
    allEntries,
    rng,
    3,
    exclude,
    (candidate) => candidate.word,
  );
  if (distractors.length < 3) return null;

  const options = seededShuffle([entry.word, ...distractors], rng);
  return {
    id: `q-endef-${entry.id}-${index}`,
    kind: "en-definition",
    wordId: entry.id,
    vocabularyId: entry.id,
    meaningId: meaning.id,
    level: entry.level,
    prompt: `Which word matches this definition: "${meaning.meaningEn}"?`,
    hint: `${entry.partOfSpeech.join(", ")} · Nghĩa gợi ý: ${meaning.meaningVi}`,
    options,
    correctAnswer: entry.word,
    explanation: `"${entry.word}" (${meaning.meaningVi}) means "${meaning.meaningEn}".`,
    sourceRef: { id: entry.id, word: entry.word, slug: entry.slug, meaningId: meaning.id },
  };
}

function buildFillBlankQuestion(entry: VocabularyEntry, index: number): QuizQuestion | null {
  for (const meaning of entry.meanings) {
    for (const ex of meaning.examples) {
      const built = buildFillBlankFromExample(ex.sentence, ex.highlight);
      if (!built) continue;

      const accepted = new Set<string>([
        normalizeEnglish(built.removedText),
        ...getAcceptedWordAnswers(built.removedText),
      ]);
      // If highlight equals base word, also accept base word normalized forms
      if (normalizeEnglish(built.removedText) === normalizeEnglish(entry.word)) {
        for (const acc of getAcceptedWordAnswers(entry.word)) {
          accepted.add(acc);
        }
      }

      return {
        id: `q-fb-${entry.id}-${index}`,
        kind: "fill-blank",
        wordId: entry.id,
        vocabularyId: entry.id,
        meaningId: meaning.id,
        level: entry.level,
        prompt: `Điền từ tiếng Anh phù hợp (nghĩa "${meaning.meaningVi}") vào chỗ trống:`,
        sentence: built.maskedSentence,
        translation: ex.translation,
        acceptedAnswers: [...accepted],
        correctAnswer: built.removedText,
        explanation: `Câu đầy đủ: "${ex.sentence}" (${ex.translation}).`,
        sourceRef: { id: entry.id, word: entry.word, slug: entry.slug, meaningId: meaning.id },
      };
    }
  }
  return null;
}

function buildContextChoiceQuestion(
  entry: VocabularyEntry,
  allEntries: readonly VocabularyEntry[],
  rng: () => number,
  index: number,
): QuizQuestion | null {
  for (const meaning of entry.meanings) {
    for (const ex of meaning.examples) {
      const built = buildFillBlankFromExample(ex.sentence, ex.highlight);
      if (!built) continue;

      const correct = built.removedText;
      const exclude = new Set<string>([
        normalizeEnglish(entry.word),
        normalizeEnglish(correct),
      ]);
      for (const syn of entry.synonyms) exclude.add(normalizeEnglish(syn));

      const distractors = pickCompatibleDistractorEntries(
        entry,
        allEntries,
        rng,
        3,
        exclude,
        (candidate) => candidate.word,
      );
      if (distractors.length < 3) return null;

      const options = seededShuffle([correct, ...distractors], rng);
      return {
        id: `q-ctx-${entry.id}-${index}`,
        kind: "context-choice",
        wordId: entry.id,
        vocabularyId: entry.id,
        meaningId: meaning.id,
        level: entry.level,
        prompt: "Chọn từ vựng phù hợp nhất để hoàn thành câu ví dụ:",
        sentenceWithBlank: built.maskedSentence,
        translation: ex.translation,
        options,
        correctAnswer: correct,
        explanation: `Đáp án đúng là "${correct}" — "${ex.sentence}".`,
        sourceRef: { id: entry.id, word: entry.word, slug: entry.slug, meaningId: meaning.id },
      };
    }
  }
  return null;
}

function buildListeningQuestion(
  entry: VocabularyEntry,
  allEntries: readonly VocabularyEntry[],
  rng: () => number,
  index: number,
): QuizQuestion | null {
  const meaning = entry.meanings[0];
  const exclude = new Set<string>([normalizeEnglish(entry.word)]);
  const distractors = pickCompatibleDistractorEntries(
    entry,
    allEntries,
    rng,
    3,
    exclude,
    (candidate) => candidate.word,
  );
  if (distractors.length < 3) return null;

  const options = seededShuffle([entry.word, ...distractors], rng);
  return {
    id: `q-listen-${entry.id}-${index}`,
    kind: "listening",
    wordId: entry.id,
    vocabularyId: entry.id,
    ...(meaning ? { meaningId: meaning.id } : {}),
    level: entry.level,
    prompt: "Nghe phát âm và chọn đúng từ vựng bạn nghe được:",
    spokenText: entry.word,
    hint: entry.partOfSpeech.join(", "),
    options,
    correctAnswer: entry.word,
    explanation: `Từ được đọc là "${entry.word}"${meaning ? ` (${meaning.meaningVi})` : ""}.`,
    sourceRef: {
      id: entry.id,
      word: entry.word,
      slug: entry.slug,
      ...(meaning ? { meaningId: meaning.id } : {}),
    },
  };
}

function buildSynonymQuestion(
  entry: VocabularyEntry,
  allEntries: readonly VocabularyEntry[],
  rng: () => number,
  index: number,
): QuizQuestion | null {
  if (entry.synonyms.length === 0) return null;
  const correct = entry.synonyms[Math.floor(rng() * entry.synonyms.length)];
  if (!correct) return null;

  const exclude = new Set<string>([
    normalizeEnglish(entry.word),
    normalizeEnglish(correct),
    ...entry.synonyms.map(normalizeEnglish),
    ...entry.antonyms.map(normalizeEnglish),
  ]);

  const distractors = pickCompatibleDistractorEntries(
    entry,
    allEntries,
    rng,
    3,
    exclude,
    (candidate) => candidate.word,
  );
  if (distractors.length < 3) return null;

  const options = seededShuffle([correct, ...distractors], rng);
  return {
    id: `q-syn-${entry.id}-${index}`,
    kind: "synonym",
    wordId: entry.id,
    vocabularyId: entry.id,
    level: entry.level,
    prompt: `Chọn từ đồng nghĩa (synonym) với "${entry.word}":`,
    options,
    correctAnswer: correct,
    explanation: `"${correct}" là từ đồng nghĩa của "${entry.word}" (${getPrimaryMeaningVi(entry)}).`,
    sourceRef: { id: entry.id, word: entry.word, slug: entry.slug },
  };
}

function buildAntonymQuestion(
  entry: VocabularyEntry,
  allEntries: readonly VocabularyEntry[],
  rng: () => number,
  index: number,
): QuizQuestion | null {
  if (entry.antonyms.length === 0) return null;
  const correct = entry.antonyms[Math.floor(rng() * entry.antonyms.length)];
  if (!correct) return null;

  const exclude = new Set<string>([
    normalizeEnglish(entry.word),
    normalizeEnglish(correct),
    ...entry.synonyms.map(normalizeEnglish),
    ...entry.antonyms.map(normalizeEnglish),
  ]);

  const distractors = pickCompatibleDistractorEntries(
    entry,
    allEntries,
    rng,
    3,
    exclude,
    (candidate) => candidate.word,
  );
  if (distractors.length < 3) return null;

  const options = seededShuffle([correct, ...distractors], rng);
  return {
    id: `q-ant-${entry.id}-${index}`,
    kind: "antonym",
    wordId: entry.id,
    vocabularyId: entry.id,
    level: entry.level,
    prompt: `Chọn từ trái nghĩa (antonym) với "${entry.word}":`,
    options,
    correctAnswer: correct,
    explanation: `"${correct}" là từ trái nghĩa của "${entry.word}" (${getPrimaryMeaningVi(entry)}).`,
    sourceRef: { id: entry.id, word: entry.word, slug: entry.slug },
  };
}

function buildWordFormQuestion(
  entry: VocabularyEntry,
  allEntries: readonly VocabularyEntry[],
  rng: () => number,
  index: number,
): QuizQuestion | null {
  const candidateForms = entry.wordForms.filter(
    (wf) => normalizeEnglish(wf.form) !== normalizeEnglish(entry.word),
  );
  if (candidateForms.length === 0) return null;
  const targetForm = candidateForms[Math.floor(rng() * candidateForms.length)];
  if (!targetForm) return null;

  const formLabel = formatWordFormType(targetForm.type);
  const exclude = new Set<string>([
    normalizeEnglish(entry.word),
    normalizeEnglish(targetForm.form),
    ...entry.wordForms.map((wf) => normalizeEnglish(wf.form)),
  ]);

  const distractors = pickCompatibleDistractorEntries(
    entry,
    allEntries,
    rng,
    3,
    exclude,
    (candidate) => candidate.wordForms[0]?.form ?? candidate.word,
  );
  if (distractors.length < 3) return null;

  const options = seededShuffle([targetForm.form, ...distractors], rng);
  return {
    id: `q-wf-${entry.id}-${index}`,
    kind: "word-form",
    wordId: entry.id,
    vocabularyId: entry.id,
    level: entry.level,
    prompt: `Dạng "${formLabel}" (${targetForm.type}) của từ "${entry.word}" là gì?`,
    targetFormType: targetForm.type,
    targetFormLabel: formLabel,
    options,
    correctAnswer: targetForm.form,
    explanation: `Dạng ${formLabel} của "${entry.word}" là "${targetForm.form}".`,
    sourceRef: { id: entry.id, word: entry.word, slug: entry.slug },
  };
}

function buildMatchingQuestion(
  pool: readonly VocabularyEntry[],
  rng: () => number,
  index: number,
): QuizQuestion | null {
  const uniquePairs: Array<{ entry: VocabularyEntry; meaning: string }> = [];
  const usedWords = new Set<string>();
  const usedMeanings = new Set<string>();

  const shuffled = seededShuffle(pool.slice(0, Math.min(pool.length, 60)), rng);
  for (const entry of shuffled) {
    const wordLower = normalizeEnglish(entry.word);
    const meaningVi = entry.meanings[0]?.meaningVi;
    if (!meaningVi) continue;
    const meaningLower = meaningVi.trim().toLowerCase();
    if (usedWords.has(wordLower) || usedMeanings.has(meaningLower)) continue;

    usedWords.add(wordLower);
    usedMeanings.add(meaningLower);
    uniquePairs.push({ entry, meaning: meaningVi });
    if (uniquePairs.length >= 4) break;
  }

  if (uniquePairs.length < 3) return null;

  const primary = uniquePairs[0]!.entry;
  const pairs = uniquePairs.map((p) => ({
    id: p.entry.id,
    word: p.entry.word,
    meaning: p.meaning,
  }));

  return {
    id: `q-match-${primary.id}-${index}`,
    kind: "matching",
    wordId: primary.id,
    vocabularyId: primary.id,
    level: primary.level,
    prompt: "Ghép mỗi từ tiếng Anh ở cột trái với nghĩa tiếng Việt tương ứng ở cột phải:",
    pairs,
    correctAnswer: pairs.map((p) => `${p.word} → ${p.meaning}`).join(" · "),
    explanation: pairs.map((p) => `${p.word}: ${p.meaning}`).join("; "),
    sourceRef: { id: primary.id, word: primary.word, slug: primary.slug },
  };
}

function buildQuestionByKind(
  kind: QuizQuestionKind,
  entry: VocabularyEntry,
  pool: readonly VocabularyEntry[],
  store: VocabularyDatasetStore,
  rng: () => number,
  index: number,
): QuizQuestion | null {
  switch (kind) {
    case "multiple-choice":
      return buildEnToViQuestion(entry, store.entries, rng, index);
    case "vi-to-en":
      return buildViToEnQuestion(entry, store, rng, index);
    case "en-definition":
      return buildEnDefinitionQuestion(entry, store.entries, rng, index);
    case "fill-blank":
      return buildFillBlankQuestion(entry, index);
    case "context-choice":
      return buildContextChoiceQuestion(entry, store.entries, rng, index);
    case "listening":
      return buildListeningQuestion(entry, store.entries, rng, index);
    case "synonym":
      return buildSynonymQuestion(entry, store.entries, rng, index);
    case "antonym":
      return buildAntonymQuestion(entry, store.entries, rng, index);
    case "word-form":
      return buildWordFormQuestion(entry, store.entries, rng, index);
    case "matching":
      return buildMatchingQuestion(pool, rng, index);
  }
}

export const mockQuizRepository: QuizRepository = {
  generateQuiz(config: QuizGenerationConfig = {}): GeneratedQuiz {
    const store = getVocabularyStoreSnapshot();
    const count = Math.max(4, Math.min(15, config.count ?? 5));
    const seed = config.seed ?? 20261127;
    const rng = mulberry32(seed);

    if (store.status !== "ready" || store.entries.length === 0) {
      return { title: "Quiz VocabUp", seed, questions: [] };
    }

    const pool = getPoolForConfig(store, config);
    const activePool = pool.length > 0 ? pool : [...store.entries];
    const shuffledPool = seededShuffle(activePool, rng);

    const defaultKinds: QuizQuestionKind[] = [
      "multiple-choice",
      "fill-blank",
      "matching",
      "context-choice",
      "vi-to-en",
      "en-definition",
      "synonym",
      "antonym",
      "word-form",
      ...(config.includeListening ? (["listening"] as const) : []),
    ];

    const allowedKinds =
      config.kinds && config.kinds.length > 0 ? config.kinds : defaultKinds;

    const questions: QuizQuestion[] = [];
    const usedQuestionVocabIds = new Set<string>();
    let poolCursor = 0;
    let kindCursor = 0;
    let guard = 0;

    while (questions.length < count && guard < Math.max(shuffledPool.length * 3, 60)) {
      guard += 1;
      const entry = shuffledPool[poolCursor % shuffledPool.length];
      poolCursor += 1;
      if (!entry) break;

      if (usedQuestionVocabIds.has(entry.id) && usedQuestionVocabIds.size < shuffledPool.length) {
        continue;
      }

      const kind = allowedKinds[kindCursor % allowedKinds.length]!;
      kindCursor += 1;

      // Pass remaining entries for matching so matching doesn't reuse same word every time
      const matchingSubPool =
        kind === "matching"
          ? shuffledPool.slice(poolCursor % shuffledPool.length).concat(shuffledPool)
          : activePool;

      const built = buildQuestionByKind(
        kind,
        entry,
        matchingSubPool,
        store,
        rng,
        questions.length,
      );

      if (built) {
        questions.push(built);
        usedQuestionVocabIds.add(entry.id);
      }
    }

    const source = config.source ?? config.level ?? "all";
    const sourceLabels: Record<string, string> = {
      all: "Quiz tổng hợp VocabUp",
      A1: "Quiz cấp độ A1",
      A2: "Quiz cấp độ A2",
      B1: "Quiz cấp độ B1",
      TOEIC: "Quiz bộ sưu tập TOEIC",
      "toeic-collection": "Quiz bộ sưu tập TOEIC",
      unclassified: "Quiz từ vựng mở rộng",
      saved: "Quiz từ vựng đã lưu",
      incorrect: "Quiz ôn từ thường sai",
      custom: "Quiz luyện tập tùy chọn",
    };

    return {
      title: sourceLabels[source] ?? "Quiz VocabUp",
      seed,
      questions,
    };
  },

  submitQuizAttempt(params: {
    submissionId?: string;
    title: string;
    seed: number;
    durationMs?: number;
    answers: QuizAnswerRecord[];
  }): QuizAttempt {
    const existingState = getPersistedState();
    if (params.submissionId) {
      const existingAttempt = existingState.quizAttempts.find((a) => a.id === params.submissionId);
      if (existingAttempt) return existingAttempt;
    }

    const skippedCount = params.answers.filter((a) => a.skipped).length;
    const correctCount = params.answers.filter((a) => !a.skipped && a.isCorrect).length;
    const incorrectCount = params.answers.filter((a) => !a.skipped && !a.isCorrect).length;
    const { score, accuracyPercent, xpEarned } = calculateQuizScore(
      correctCount,
      params.answers.length,
    );
    const now = new Date();
    const nowIso = now.toISOString();
    const todayKey = getLocalDateKey(now);

    const attempt: QuizAttempt = {
      id: params.submissionId ?? `quiz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: params.title,
      seed: params.seed,
      score,
      incorrectCount,
      skippedCount,
      totalQuestions: params.answers.length,
      accuracyPercent,
      durationMs: Math.max(0, params.durationMs ?? 0),
      xpEarned,
      answers: params.answers,
      completedAt: nowIso,
    };

    updatePersistedState((prev) => {
      if (params.submissionId && prev.quizAttempts.some((a) => a.id === params.submissionId)) {
        return prev;
      }

      const nextRecords: Record<string, LearningRecord> = { ...prev.learningRecords };
      const uniqueWordIds = new Set<string>();

      for (const answer of params.answers) {
        if (answer.skipped) continue;
        const wordId = answer.vocabularyId || answer.wordId;
        uniqueWordIds.add(wordId);
        const current = nextRecords[wordId] ?? createEmptyLearningRecord(wordId, prev.userId);
        nextRecords[wordId] = applyQuizAnswerToLearningRecord(current, answer.isCorrect, now);
      }

      const logEntry: ActivityLogEntry = {
        id: `log-quiz-${Date.now()}`,
        kind: "quiz",
        title: `Hoàn thành ${params.title} (${score}/${params.answers.length} · ${accuracyPercent}%)`,
        xpEarned,
        wordsCount: uniqueWordIds.size,
        createdAt: nowIso,
      };

      return {
        ...prev,
        learningRecords: nextRecords,
        quizAttempts: [attempt, ...prev.quizAttempts].slice(0, 30),
        activities: upsertTodayActivity(
          prev.activities,
          {
            wordsCount: uniqueWordIds.size,
            xpEarned,
            sessionsCount: 1,
          },
          todayKey,
        ),
        activityLogs: [logEntry, ...prev.activityLogs].slice(0, 50),
      };
    });

    return attempt;
  },

  getAttempts(): QuizAttempt[] {
    return getPersistedState().quizAttempts;
  },
};
