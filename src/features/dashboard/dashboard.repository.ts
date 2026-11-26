export type LearningLevel = "A1" | "A2" | "B1" | "TOEIC";

export type LearningUnitStatus = "completed" | "in-progress" | "locked";

export interface LearningUnit {
  id: string;
  title: string;
  lessons: number;
  status: LearningUnitStatus;
}

export interface VocabularyEntry {
  id: string;
  word: string;
  ipa: string;
  partOfSpeech: string;
  meaning: string;
  example: string;
  translation: string;
}

export interface DashboardSnapshot {
  learner: {
    name: string;
    initials: string;
    levelNumber: number;
    xp: number;
    streakDays: number;
    wordsLearned: number;
  };
  dailyGoal: {
    completedWords: number;
    targetWords: number;
  };
  currentLesson: {
    title: string;
    subtitle: string;
    completedWords: number;
    totalWords: number;
  };
  weeklyActivity: { day: string; words: number }[];
  vocabulary: VocabularyEntry[];
}

export interface DashboardRepository {
  getSnapshot(): DashboardSnapshot;
  getLearningUnits(level: LearningLevel): LearningUnit[];
}

export function advanceLessonProgress(current: number, added: number, total: number): number {
  return Math.min(total, current + Math.max(0, added));
}

const snapshot: DashboardSnapshot = {
  learner: {
    name: "Minh Anh",
    initials: "MA",
    levelNumber: 8,
    xp: 2480,
    streakDays: 7,
    wordsLearned: 38,
  },
  dailyGoal: { completedWords: 6, targetWords: 10 },
  currentLesson: {
    title: "Food & Drinks",
    subtitle: "A1 · Bài 03",
    completedWords: 6,
    totalWords: 10,
  },
  weeklyActivity: [
    { day: "T2", words: 8 },
    { day: "T3", words: 12 },
    { day: "T4", words: 6 },
    { day: "T5", words: 15 },
    { day: "T6", words: 10 },
    { day: "T7", words: 18 },
    { day: "CN", words: 9 },
  ],
  vocabulary: [
    {
      id: "fresh",
      word: "fresh",
      ipa: "/freʃ/",
      partOfSpeech: "adjective",
      meaning: "tươi, mới",
      example: "I like fresh fruit for breakfast.",
      translation: "Tôi thích trái cây tươi vào bữa sáng.",
    },
    {
      id: "ingredient",
      word: "ingredient",
      ipa: "/ɪnˈɡriː.di.ənt/",
      partOfSpeech: "noun",
      meaning: "nguyên liệu",
      example: "Rice is the main ingredient in this dish.",
      translation: "Gạo là nguyên liệu chính trong món ăn này.",
    },
    {
      id: "delicious",
      word: "delicious",
      ipa: "/dɪˈlɪʃ.əs/",
      partOfSpeech: "adjective",
      meaning: "ngon",
      example: "The soup smells delicious.",
      translation: "Món súp có mùi rất ngon.",
    },
    {
      id: "recipe",
      word: "recipe",
      ipa: "/ˈres.ə.pi/",
      partOfSpeech: "noun",
      meaning: "công thức nấu ăn",
      example: "This recipe is easy to follow.",
      translation: "Công thức này rất dễ làm theo.",
    },
    {
      id: "spicy",
      word: "spicy",
      ipa: "/ˈspaɪ.si/",
      partOfSpeech: "adjective",
      meaning: "cay",
      example: "Would you like your noodles spicy?",
      translation: "Bạn có muốn mì cay không?",
    },
    {
      id: "boil",
      word: "boil",
      ipa: "/bɔɪl/",
      partOfSpeech: "verb",
      meaning: "luộc, đun sôi",
      example: "Boil the eggs for six minutes.",
      translation: "Luộc trứng trong sáu phút.",
    },
  ],
};

const unitsByLevel: Record<LearningLevel, LearningUnit[]> = {
  A1: [
    { id: "greetings", title: "Greetings & Introductions", lessons: 4, status: "completed" },
    { id: "food", title: "Food & Drinks", lessons: 6, status: "in-progress" },
    { id: "daily-life", title: "Daily Life", lessons: 5, status: "locked" },
  ],
  A2: [
    { id: "travel", title: "Travel Essentials", lessons: 5, status: "in-progress" },
    { id: "shopping", title: "Shopping & Services", lessons: 4, status: "locked" },
    { id: "health", title: "Health & Wellness", lessons: 6, status: "locked" },
  ],
  B1: [
    { id: "work", title: "Work & Careers", lessons: 6, status: "in-progress" },
    { id: "culture", title: "Culture & Society", lessons: 5, status: "locked" },
    { id: "environment", title: "The Environment", lessons: 5, status: "locked" },
  ],
  TOEIC: [
    { id: "office", title: "Office & Meetings", lessons: 6, status: "in-progress" },
    { id: "business", title: "Business Travel", lessons: 4, status: "locked" },
    { id: "emails", title: "Emails & Reports", lessons: 5, status: "locked" },
  ],
};

export const mockDashboardRepository: DashboardRepository = {
  getSnapshot: () => snapshot,
  getLearningUnits: (level) => unitsByLevel[level],
};