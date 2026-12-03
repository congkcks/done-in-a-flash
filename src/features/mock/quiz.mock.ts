import type {
  GeneratedQuiz,
  QuizGenerationConfig,
  QuizRepository,
  QuizSubmissionResult,
  SubmitQuizParams,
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

const SEMANTIC_STOPWORDS = new Set([
  "a", "an", "the", "to", "of", "in", "on", "at", "for", "with", "by", "from",
  "and", "or", "not", "is", "are", "be", "being", "that", "this", "it", "its",
  "something", "someone", "somebody", "anything", "anyone", "used", "especially",
  "person", "thing", "way", "make", "made", "one", "two", "very", "more", "most",
]);

const DOMAIN_KEYWORDS: ReadonlyArray<[string, readonly string[]]> = [
  ["food_drink", ["food", "eat", "drink", "fruit", "vegetable", "plant", "meat", "cook", "meal", "dish", "bread", "sugar", "milk", "water", "tea", "coffee", "kitchen", "ăn", "uống", "món", "rau", "quả", "trái", "thực phẩm", "nấu", "bữa"]],
  ["person_role", ["person", "someone", "people", "worker", "teacher", "student", "friend", "family", "man", "woman", "child", "doctor", "manager", "officer", "người", "nhân viên", "giáo viên", "học sinh", "gia đình", "bạn"]],
  ["place_building", ["place", "building", "room", "city", "country", "area", "shop", "school", "office", "house", "street", "station", "airport", "nơi", "phòng", "tòa nhà", "cửa hàng", "thành phố", "địa điểm"]],
  ["object_device", ["object", "tool", "machine", "device", "vehicle", "clothes", "bag", "paper", "book", "table", "chair", "phone", "computer", "vật", "thiết bị", "máy", "xe", "quần áo", "sách", "đồ"]],
  ["time_event", ["time", "day", "year", "month", "week", "hour", "minute", "period", "event", "meeting", "moment", "schedule", "thời gian", "ngày", "năm", "tháng", "buổi", "sự kiện", "lịch"]],
  ["business_work", ["business", "company", "money", "work", "job", "contract", "price", "cost", "pay", "sell", "buy", "market", "trade", "finance", "công ty", "kinh doanh", "tiền", "hợp đồng", "công việc", "giá", "thị trường"]],
  ["mind_emotion", ["feel", "feeling", "emotion", "think", "thought", "idea", "opinion", "believe", "happy", "sad", "angry", "fear", "hope", "worry", "cảm xúc", "suy nghĩ", "ý kiến", "tình cảm", "hy vọng", "lo lắng"]],
  ["nature_weather", ["weather", "rain", "sun", "wind", "river", "sea", "animal", "tree", "earth", "sky", "mountain", "forest", "thời tiết", "thiên nhiên", "động vật", "cây", "biển", "núi", "mưa"]],
  ["abstract_quality", ["quality", "state", "condition", "ability", "situation", "appearance", "system", "process", "level", "effect", "result", "reason", "tính chất", "trạng thái", "tình huống", "hệ thống", "quá trình", "kết quả"]],
  ["motion_action", ["move", "go", "come", "walk", "run", "bring", "take", "carry", "put", "send", "turn", "leave", "arrive", "đi", "chạy", "mang", "đưa", "chuyển", "rời", "đến"]],
  ["communication", ["say", "tell", "speak", "talk", "ask", "answer", "write", "read", "explain", "report", "announce", "discuss", "nói", "hỏi", "viết", "trả lời", "báo cáo", "thảo luận", "giải thích"]],
];

interface SemanticProfile {
  domains: Set<string>;
  tokens: Set<string>;
  isMultiWord: boolean;
}

const semanticProfileCache = new WeakMap<VocabularyEntry, SemanticProfile>();

function getSemanticProfile(entry: VocabularyEntry): SemanticProfile {
  const cached = semanticProfileCache.get(entry);
  if (cached) return cached;

  const textParts = [
    ...entry.tags,
    ...entry.meanings.flatMap((m) => [m.meaningEn ?? "", m.meaningVi]),
  ];
  const combined = textParts.join(" ").toLowerCase();
  const rawTokens = combined.split(/[^a-zA-ZÀ-ỹ0-9]+/).filter((t) => t.length >= 3);
  const tokens = new Set<string>();
  for (const tok of rawTokens) {
    if (!SEMANTIC_STOPWORDS.has(tok)) {
      tokens.add(tok);
    }
  }

  const domains = new Set<string>();
  for (const [domain, keywords] of DOMAIN_KEYWORDS) {
    for (const kw of keywords) {
      if (tokens.has(kw) || (kw.includes(" ") && combined.includes(kw))) {
        domains.add(domain);
        break;
      }
    }
  }

  const profile: SemanticProfile = {
    domains,
    tokens,
    isMultiWord: entry.word.trim().includes(" "),
  };
  semanticProfileCache.set(entry, profile);
  return profile;
}

function scoreDistractorCompatibility(
  target: VocabularyEntry,
  targetProfile: SemanticProfile,
  candidate: VocabularyEntry,
  rng: () => number,
): number {
  const candProfile = getSemanticProfile(candidate);
  let score = 0;

  // Primary POS match bonus
  if (candidate.partOfSpeech[0] === target.partOfSpeech[0]) {
    score += 20;
  }

  // Same CEFR / TOEIC level tier
  if (candidate.level && target.level && candidate.level === target.level) {
    score += 18;
  }

  // Word shape match (single word vs phrase)
  if (candProfile.isMultiWord === targetProfile.isMultiWord) {
    score += 12;
  }

  // Similar word length avoids dead-obvious length outliers
  const lenDiff = Math.abs(candidate.word.length - target.word.length);
  if (lenDiff <= 3) score += 8;
  else if (lenDiff <= 6) score += 3;

  // Tag overlap
  for (const tag of target.tags) {
    if (candidate.tags.includes(tag)) score += 18;
  }

  // Domain compatibility: reward shared domain, penalize disjoint known domains
  if (targetProfile.domains.size > 0 && candProfile.domains.size > 0) {
    let sharedDomains = 0;
    for (const d of targetProfile.domains) {
      if (candProfile.domains.has(d)) sharedDomains += 1;
    }
    if (sharedDomains > 0) {
      score += sharedDomains * 45;
    } else {
      score -= 25;
    }
  }

  // Lexical content token overlap in meanings
  let sharedTokens = 0;
  for (const tok of targetProfile.tokens) {
    if (candProfile.tokens.has(tok)) sharedTokens += 1;
  }
  score += Math.min(45, sharedTokens * 15);

  // Small deterministic jitter so different seeds vary choices among top-compatible words
  score += rng() * 6;
  return score;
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
  const seenBucketIds = new Set<string>();
  for (const candidate of allEntries) {
    if (candidate.id === target.id || seenBucketIds.has(candidate.id)) continue;
    if (candidate.partOfSpeech.some((pos) => targetPos.has(pos))) {
      seenBucketIds.add(candidate.id);
      samePosBucket.push(candidate);
    }
  }

  const targetProfile = getSemanticProfile(target);

  const pickScoredFrom = (
    candidates: readonly VocabularyEntry[],
    chosen: string[],
    usedLabels: Set<string>,
  ) => {
    if (chosen.length >= count || candidates.length === 0) return;

    // Sample a diverse window deterministically, plus include same-domain matches so
    // strong semantic peers (e.g. food nouns for "potato") are always surfaced.
    const scoredCandidates: Array<{ candidate: VocabularyEntry; label: string; score: number }> = [];
    const seenSampleIds = new Set<string>();
    const total = candidates.length;
    const sampleSize = Math.min(total, 260);

    // First pass: check a deterministic stride / domain-matched subset up to 450 items
    const stride = total > 450 ? Math.max(1, Math.floor(total / 300)) : 1;
    const startOffset = Math.floor(rng() * total);
    for (let i = 0; i < total && scoredCandidates.length < sampleSize; i += stride) {
      const candidate = candidates[(startOffset + i) % total];
      if (!candidate || candidate.id === target.id || seenSampleIds.has(candidate.id)) continue;
      seenSampleIds.add(candidate.id);
      const wordLower = normalizeEnglish(candidate.word);
      if (excludeTermsLower.has(wordLower)) continue;
      const label = labelFor(candidate);
      if (!label) continue;
      const labelNorm = label.trim().toLowerCase();
      if (!labelNorm || usedLabels.has(labelNorm) || excludeTermsLower.has(labelNorm)) continue;

      scoredCandidates.push({
        candidate,
        label,
        score: scoreDistractorCompatibility(target, targetProfile, candidate, rng),
      });
    }

    // Also probe additional same-domain candidates across the full bucket if target has domains
    if (targetProfile.domains.size > 0 && total > 300) {
      for (const candidate of candidates) {
        if (seenSampleIds.has(candidate.id) || candidate.id === target.id) continue;
        const candProfile = getSemanticProfile(candidate);
        let sharesDomain = false;
        for (const d of targetProfile.domains) {
          if (candProfile.domains.has(d)) {
            sharesDomain = true;
            break;
          }
        }
        if (!sharesDomain) continue;
        seenSampleIds.add(candidate.id);
        const wordLower = normalizeEnglish(candidate.word);
        if (excludeTermsLower.has(wordLower)) continue;
        const label = labelFor(candidate);
        if (!label) continue;
        const labelNorm = label.trim().toLowerCase();
        if (!labelNorm || usedLabels.has(labelNorm) || excludeTermsLower.has(labelNorm)) continue;
        scoredCandidates.push({
          candidate,
          label,
          score: scoreDistractorCompatibility(target, targetProfile, candidate, rng),
        });
        if (scoredCandidates.length >= 340) break;
      }
    }

    scoredCandidates.sort((a, b) => b.score - a.score);

    for (const item of scoredCandidates) {
      if (chosen.length >= count) break;
      const wordLower = normalizeEnglish(item.candidate.word);
      const labelNorm = item.label.trim().toLowerCase();
      if (excludeTermsLower.has(wordLower) || usedLabels.has(labelNorm) || excludeTermsLower.has(labelNorm)) {
        continue;
      }
      usedLabels.add(labelNorm);
      excludeTermsLower.add(wordLower);
      chosen.push(item.label);
    }
  };

  const chosen: string[] = [];
  const usedLabels = new Set<string>();
  pickScoredFrom(samePosBucket, chosen, usedLabels);
  if (chosen.length < count) {
    pickScoredFrom(allEntries, chosen, usedLabels);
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
  const exclude = new Set<string>([
    normalizeEnglish(entry.word),
    ...entry.wordForms.map((wf) => normalizeEnglish(wf.form)),
  ]);
  for (const other of sameMeaningEntries) {
    exclude.add(normalizeEnglish(other.word));
  }
  for (const syn of entry.synonyms) {
    exclude.add(normalizeEnglish(syn));
  }
  for (const wf of entry.wordForms) {
    exclude.add(normalizeEnglish(wf.form));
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

  const exclude = new Set<string>([
    normalizeEnglish(entry.word),
    ...entry.wordForms.map((wf) => normalizeEnglish(wf.form)),
  ]);
  for (const syn of entry.synonyms) exclude.add(normalizeEnglish(syn));
  for (const wf of entry.wordForms) exclude.add(normalizeEnglish(wf.form));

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
  // Prefer base-form examples first so options match grammatical slot cleanly
  const candidates: Array<{
    meaning: VocabularyEntry["meanings"][number];
    ex: VocabularyEntry["meanings"][number]["examples"][number];
    built: { maskedSentence: string; removedText: string };
    matchedFormType: string | null;
  }> = [];

  for (const meaning of entry.meanings) {
    for (const ex of meaning.examples) {
      const built = buildFillBlankFromExample(ex.sentence, ex.highlight);
      if (!built) continue;
      const removedLower = normalizeEnglish(built.removedText);
      const isBase = removedLower === normalizeEnglish(entry.word);
      const matchedForm = isBase
        ? null
        : entry.wordForms.find((wf) => normalizeEnglish(wf.form) === removedLower)?.type ?? null;
      candidates.push({ meaning, ex, built, matchedFormType: matchedForm });
    }
  }

  candidates.sort((a, b) => {
    const aBase = normalizeEnglish(a.built.removedText) === normalizeEnglish(entry.word) ? 0 : 1;
    const bBase = normalizeEnglish(b.built.removedText) === normalizeEnglish(entry.word) ? 0 : 1;
    return aBase - bBase;
  });

  for (const item of candidates) {
    const { meaning, ex, built, matchedFormType } = item;
    const correct = built.removedText;
    const exclude = new Set<string>([
      normalizeEnglish(entry.word),
      normalizeEnglish(correct),
      ...entry.synonyms.map(normalizeEnglish),
      ...entry.antonyms.map(normalizeEnglish),
      ...entry.wordForms.map((wf) => normalizeEnglish(wf.form)),
    ]);

    const distractors = pickCompatibleDistractorEntries(
      entry,
      allEntries,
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
        if (matchedFormType) {
          const matchingForm = candidate.wordForms.find((wf) => wf.type === matchedFormType)?.form;
          return matchingForm ?? null;
        }
        return candidate.word;
      },
    );
    if (distractors.length < 3) continue;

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
      explanation: `Đáp án đúng là "${correct}" — "${ex.sentence}" (${ex.translation}).`,
      sourceRef: { id: entry.id, word: entry.word, slug: entry.slug, meaningId: meaning.id },
    };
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
  const exclude = new Set<string>([
    normalizeEnglish(entry.word),
    ...entry.wordForms.map((wf) => normalizeEnglish(wf.form)),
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
    (candidate) =>
      candidate.wordForms.find((wf) => wf.type === targetForm.type)?.form ??
      candidate.wordForms[0]?.form ??
      null,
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

  async submitQuizAttemptWithSync(params: SubmitQuizParams): Promise<QuizSubmissionResult> {
    const existing = params.submissionId
      ? getPersistedState().quizAttempts.find((a) => a.id === params.submissionId)
      : undefined;
    const attempt = this.submitQuizAttempt(params);
    return {
      ok: true,
      attempt,
      synced: true,
      duplicate: Boolean(existing),
    };
  },

  getAttempts(): QuizAttempt[] {
    return getPersistedState().quizAttempts;
  },
};

/**
 * Validates generated quiz questions for quality issues:
 * - Duplicate options (case-insensitive)
 * - Missing correctAnswer in options
 * - Distractors overlapping with target word's synonyms/antonyms/wordForms
 * - Distractors with incompatible part-of-speech
 * - Unmasked answer in fill-blank / context-choice sentences
 */
export function validateQuizQuestionQuality(
  question: QuizQuestion,
  store: VocabularyDatasetStore = getVocabularyStoreSnapshot(),
): string[] {
  const issues: string[] = [];
  const target = store.indexes.byId.get(question.vocabularyId);
  if (!target) {
    issues.push(`Unknown vocabularyId: ${question.vocabularyId}`);
    return issues;
  }

  if (question.kind === "context-choice") {
    if (!question.sentenceWithBlank.includes("______")) {
      issues.push(`${question.id}: sentenceWithBlank missing blank placeholder`);
    }
    if (
      question.sentenceWithBlank
        .toLowerCase()
        .includes(question.correctAnswer.trim().toLowerCase())
    ) {
      issues.push(`${question.id}: sentenceWithBlank leaks answer "${question.correctAnswer}"`);
    }
  }

  if (question.kind === "fill-blank") {
    if (!question.sentence.includes("______")) {
      issues.push(`${question.id}: fill-blank sentence missing blank placeholder`);
    }
  }

  if ("options" in question) {
    const normalized = question.options.map((o) => normalizeEnglish(o));
    if (new Set(normalized).size !== question.options.length) {
      issues.push(`${question.id}: duplicate options found`);
    }
    if (!question.options.includes(question.correctAnswer)) {
      issues.push(`${question.id}: correctAnswer missing from options`);
    }

    const targetPos = new Set(target.partOfSpeech);
    const forbidAntonyms =
      question.kind === "synonym" ||
      question.kind === "antonym" ||
      question.kind === "context-choice";
    const forbiddenDistractors = new Set<string>([
      normalizeEnglish(target.word),
      ...target.synonyms.map(normalizeEnglish),
      ...(forbidAntonyms ? target.antonyms.map(normalizeEnglish) : []),
      ...(question.kind !== "word-form" ? target.wordForms.map((wf) => normalizeEnglish(wf.form)) : []),
    ]);

    for (const opt of question.options) {
      if (opt === question.correctAnswer) continue;
      const optNorm = normalizeEnglish(opt);
      if (forbiddenDistractors.has(optNorm)) {
        issues.push(`${question.id}: distractor "${opt}" collides with target/synonym/antonym/wordForm`);
      }

      if (
        question.kind === "vi-to-en" ||
        question.kind === "en-definition" ||
        question.kind === "context-choice" ||
        question.kind === "listening"
      ) {
        const matchedEntries = store.entries.filter((e) => normalizeEnglish(e.word) === optNorm);
        if (
          matchedEntries.length > 0 &&
          !matchedEntries.some((m) => m.partOfSpeech.some((p) => targetPos.has(p)))
        ) {
          issues.push(`${question.id}: distractor "${opt}" has incompatible POS with "${target.word}"`);
        }
      }
    }
  }

  return issues;
}
