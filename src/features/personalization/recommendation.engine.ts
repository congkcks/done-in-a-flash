import type {
  PersonalizationPreferences,
  RecommendationReason,
  RecommendationWeights,
  UserProfile,
  VocabularyRecommendation,
} from "@/features/personalization/personalization.types";
import {
  createEmptyLearningRecord,
  isLearningRecordDue,
  toWordProgress,
} from "@/features/shared/learning-rules";
import type {
  LearningRecord,
  NotebookRecord,
  VocabularyEntry,
} from "@/features/shared/types";

export const DEFAULT_RECOMMENDATION_WEIGHTS: RecommendationWeights = {
  overdueBase: 5000,
  overduePerDay: 20,
  incorrectBase: 1500,
  incorrectPerCount: 50,
  learningStatus: 600,
  levelMatch: 250,
  topicMatch: 80,
  toeicGoalMatch: 120,
};

export const RECOMMENDATION_REASON_LABELS: Record<RecommendationReason, string> = {
  due_for_review: "Đến hạn ôn tập",
  frequently_incorrect: "Thường trả lời sai",
  currently_learning: "Đang trong lộ trình học",
  matches_level: "Phù hợp trình độ hiện tại",
  matches_topic: "Khớp chủ đề quan tâm",
  matches_toeic_goal: "Đề xuất cho mục tiêu TOEIC",
};

export interface RecommendationQueryOptions {
  limit?: number;
  includeMastered?: boolean;
  onlyNew?: boolean;
  excludeIds?: ReadonlySet<string>;
  placementKnownWordIds?: ReadonlySet<string>;
  weights?: Partial<RecommendationWeights>;
  now?: Date;
}

function entryMatchesPreferredTopics(
  entry: VocabularyEntry,
  preferredTopics: readonly string[],
): boolean {
  if (preferredTopics.length === 0) return false;
  const tagSet = new Set(entry.tags.map((t) => t.toLowerCase()));
  for (const topic of preferredTopics) {
    const tLower = topic.trim().toLowerCase();
    if (!tLower) continue;
    if (tagSet.has(tLower)) return true;
    if (entry.tags.some((tag) => tag.toLowerCase().includes(tLower))) return true;
    if (
      entry.meanings.some(
        (m) =>
          m.meaningVi.toLowerCase().includes(tLower) ||
          (m.meaningEn?.toLowerCase().includes(tLower) ?? false),
      )
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Deterministic, explainable vocabulary recommendation engine.
 * Prioritizes:
 * 1. Overdue vocabulary (never excludes mastered words from due reviews)
 * 2. Frequently incorrect vocabulary
 * 3. Currently learning / reviewing vocabulary
 * 4. New vocabulary matching user level, preferred topics, and TOEIC goal
 */
export function rankVocabularyRecommendations(
  params: {
    entries: readonly VocabularyEntry[];
    toeicCollectionIds: ReadonlySet<string>;
    profile: Pick<UserProfile, "id" | "englishLevel" | "targetLevel" | "learningPurpose">;
    preferences: Pick<PersonalizationPreferences, "preferredTopics" | "targetExam">;
    learningRecords: Record<string, LearningRecord>;
    notebookRecords: Record<string, NotebookRecord>;
  },
  options: RecommendationQueryOptions = {},
): VocabularyRecommendation[] {
  const now = options.now ?? new Date();
  const limit = Math.max(1, options.limit ?? 20);
  const weights: RecommendationWeights = {
    ...DEFAULT_RECOMMENDATION_WEIGHTS,
    ...options.weights,
  };
  const includeMastered = options.includeMastered ?? false;
  const onlyNew = options.onlyNew ?? false;
  const isToeicLearner =
    params.profile.englishLevel === "TOEIC" ||
    params.profile.targetLevel === "TOEIC" ||
    params.profile.learningPurpose === "toeic" ||
    params.preferences.targetExam === "toeic";

  const scored: VocabularyRecommendation[] = [];
  const seenIds = new Set<string>();

  for (const entry of params.entries) {
    if (seenIds.has(entry.id)) continue;
    if (options.excludeIds?.has(entry.id)) continue;
    seenIds.add(entry.id);

    const record =
      params.learningRecords[entry.id] ?? createEmptyLearningRecord(entry.id, params.profile.id);
    const isPlacementKnown = Boolean(options.placementKnownWordIds?.has(entry.id));
    const isDue = isLearningRecordDue(record, now);
    const isNew =
      !isPlacementKnown &&
      record.status === "new" &&
      record.reviewCount === 0 &&
      record.correctCount === 0 &&
      record.incorrectCount === 0;

    if (onlyNew && !isNew) continue;
    if (!includeMastered && record.status === "mastered" && !isDue) continue;

    let score = 0;
    const reasons: RecommendationReason[] = [];

    if (isDue && record.nextReviewAt) {
      const overdueMs = Math.max(0, now.getTime() - new Date(record.nextReviewAt).getTime());
      const overdueDays = overdueMs / (24 * 60 * 60_000);
      score += weights.overdueBase + Math.min(30, overdueDays) * weights.overduePerDay;
      reasons.push("due_for_review");
    }

    if (record.incorrectCount > 0) {
      score += weights.incorrectBase + record.incorrectCount * weights.incorrectPerCount;
      reasons.push("frequently_incorrect");
    }

    if (!isNew && record.status !== "mastered") {
      score += weights.learningStatus;
      reasons.push("currently_learning");
    }

    const isToeicEntry = params.toeicCollectionIds.has(entry.id) || entry.level === "TOEIC";
    if (
      (params.profile.englishLevel === "TOEIC" && isToeicEntry) ||
      entry.level === params.profile.englishLevel
    ) {
      score += weights.levelMatch;
      reasons.push("matches_level");
    }

    if (entryMatchesPreferredTopics(entry, params.preferences.preferredTopics)) {
      score += weights.topicMatch;
      reasons.push("matches_topic");
    }

    if (isToeicLearner && isToeicEntry) {
      score += weights.toeicGoalMatch;
      reasons.push("matches_toeic_goal");
    }

    if (score === 0 && isNew) {
      // Base tie-breaker so unstudied words remain discoverable in order
      score = 1;
    }

    if (score <= 0) continue;

    const notebook = params.notebookRecords[entry.id];
    const progress = toWordProgress(record, Boolean(notebook), now);

    scored.push({
      entry,
      progress,
      score,
      reasons,
      reasonLabels: reasons.map((r) => RECOMMENDATION_REASON_LABELS[r]),
    });
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      a.entry.index - b.entry.index,
  );

  return scored.slice(0, limit);
}
