import { useEffect, useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Bookmark,
  BookOpen,
  BookOpenCheck,
  ChartColumnIncreasing,
  Check,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Coffee,
  Flame,
  Headphones,
  Layers,
  LockKeyhole,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import {
  DatasetStatusState,
  HighlightedSentence,
  SpeakButton,
  StatusBadge,
  WordListRow,
} from "@/components/vocabulary/WordShared";
import {
  advanceLessonProgress,
  type LearningLevel,
} from "@/features/dashboard/dashboard.repository";
import { useProgressOverview, useRepositories } from "@/features/repositories";
import { formatVietnameseHeaderDate } from "@/features/shared/date";
import { QUICK_LESSON_REWARD_XP } from "@/features/shared/learning-rules";
import {
  formatPartOfSpeechList,
  getPrimaryExample,
  getPrimaryMeaningVi,
} from "@/features/vocabulary/vocabulary.normalizer";

const levels: LearningLevel[] = ["A1", "A2", "B1", "TOEIC"];

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "VocabUp — Dashboard học từ vựng" },
      {
        name: "description",
        content: "Theo dõi mục tiêu, chuỗi ngày học và lộ trình 3.522 từ vựng tiếng Anh của bạn.",
      },
      { property: "og:title", content: "VocabUp — Dashboard học từ vựng" },
      {
        property: "og:description",
        content: "Theo dõi mục tiêu, chuỗi ngày học và lộ trình 3.522 từ vựng tiếng Anh của bạn.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DashboardPage,
});

function DashboardPage() {
  const navigate = useNavigate();
  const { vocabulary, study, progress, personalization } = useRepositories();
  const { overview, hydrated, datasetStatus, datasetError, retryDataset } = useProgressOverview();

  const profile = personalization.getProfile();
  const dailyPlan = personalization.getDailyPlan();
  const recommendations = datasetStatus === "ready" ? personalization.getRecommendations(4) : [];

  const [selectedLevel, setSelectedLevel] = useState<LearningLevel>(
    overview.preferences.preferredLevel,
  );
  const [headerDateText, setHeaderDateText] = useState("Hôm nay");
  const [sessionOpen, setSessionOpen] = useState(false);
  const [activeLessonWordIds, setActiveLessonWordIds] = useState<string[]>([]);
  const [lessonOutcomes, setLessonOutcomes] = useState<Record<string, "remembered" | "again">>({});
  const [savingWord, setSavingWord] = useState(false);
  const [lessonSaveError, setLessonSaveError] = useState<string | null>(null);
  const [sessionIndex, setSessionIndex] = useState(0);
  const [sessionDone, setSessionDone] = useState(false);
  const [lessonOutcome, setLessonOutcome] = useState<{
    xpAwarded: number;
    alreadyCompleted: boolean;
  } | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setHeaderDateText(formatVietnameseHeaderDate(new Date()));
  }, []);

  useEffect(() => {
    setSelectedLevel(overview.preferences.preferredLevel);
  }, [overview.preferences.preferredLevel]);

  const lessonWordIdSource =
    sessionOpen && activeLessonWordIds.length > 0
      ? activeLessonWordIds
      : overview.currentLesson.wordIds;

  const sessionWords = lessonWordIdSource
    .map((id) => vocabulary.getById(id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const recentWords =
    datasetStatus === "ready"
      ? vocabulary.getPaginatedWords({
          level: selectedLevel === "TOEIC" ? "toeic-collection" : selectedLevel,
          page: 1,
          pageSize: 4,
        }).items
      : [];

  const currentWord = sessionWords[sessionIndex];
  const currentUnits = progress.getLearningUnits(selectedLevel);
  const maxWeeklyWords = Math.max(10, ...overview.weeklyActivity.map((item) => item.words));
  const accent = overview.preferences.accent;

  const currentLessonProgress = advanceLessonProgress(
    overview.currentLesson.completedWords,
    0,
    overview.currentLesson.totalWords,
  );

  function announce(text: string) {
    setNotice(text);
    window.setTimeout(() => setNotice(""), 2800);
  }

  function startLesson() {
    if (sessionWords.length === 0) return;
    setActiveLessonWordIds(sessionWords.map((w) => w.entry.id));
    setLessonOutcomes({});
    setLessonSaveError(null);
    setSavingWord(false);
    setSessionIndex(0);
    setSessionDone(false);
    setLessonOutcome(null);
    setSessionOpen(true);
  }

  function handleToggleSaved(wordId: string) {
    const updated = vocabulary.toggleSaved(wordId);
    if (updated) {
      announce(updated.saved ? "Đã lưu vào sổ tay." : "Đã bỏ khỏi sổ tay.");
    }
  }

  async function finishCurrentWord(outcome: "remembered" | "again") {
    if (!currentWord || savingWord) return;
    setSavingWord(true);
    setLessonSaveError(null);

    const wordId = currentWord.entry.id;
    const saved = await study.recordLessonWordRating(
      wordId,
      outcome,
      overview.currentLesson.id,
    );
    setSavingWord(false);

    if (!saved.ok) {
      setLessonSaveError(saved.error ?? "Không thể lưu trạng thái từ. Vui lòng thử lại.");
      return;
    }

    setLessonOutcomes((prev) => ({ ...prev, [wordId]: outcome }));

    if (sessionIndex + 1 < sessionWords.length) {
      setSessionIndex(sessionIndex + 1);
      return;
    }

    const result = study.completeQuickDashboardLesson(
      overview.currentLesson.id,
      sessionWords.map((item) => item.entry.id),
      QUICK_LESSON_REWARD_XP,
      { skipWordScheduling: true },
    );
    setLessonOutcome(result);
    setSessionDone(true);
  }

  return (
    <AppShell notice={notice}>
      <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-sm text-muted-foreground" suppressHydrationWarning>
            {hydrated ? headerDateText : "Hôm nay"}
          </p>
          <h1 className="font-display text-2xl font-bold sm:text-[28px]">
            Chào buổi sáng, {overview.learnerName} <span aria-hidden="true">✦</span>
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/profile"
            className="hidden items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-sm font-medium text-foreground no-underline hover:bg-muted/50 sm:flex"
          >
            <span className="size-2 rounded-full bg-secondary" />
            {profile.englishLevel === profile.targetLevel
              ? `Trình độ ${profile.englishLevel}`
              : `Trình độ ${profile.englishLevel} → ${profile.targetLevel}`}
          </Link>
          <span className="hidden size-10 items-center justify-center rounded-full bg-sage-soft font-semibold text-primary sm:flex">
            {overview.learnerInitials}
          </span>
        </div>
      </header>

      {!profile.onboardingCompleted ? (
        <section
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/25 bg-sage-soft/60 px-5 py-4"
          aria-label="Thiết lập cá nhân hóa"
        >
          <div className="flex items-center gap-3">
            <Sparkles className="size-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <p className="font-display text-sm font-bold">
                Cá nhân hóa lộ trình học từ vựng của bạn
              </p>
              <p className="text-xs text-muted-foreground">
                Chọn mục tiêu, chủ đề yêu thích hoặc làm bài kiểm tra đầu vào A1–B1.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline">
              <Link to="/placement-test">Kiểm tra trình độ</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/onboarding">Thiết lập ngay</Link>
            </Button>
          </div>
        </section>
      ) : null}

      <section
        className="dashboard-banner mb-6 grid gap-6 p-6 sm:grid-cols-[minmax(0,1fr)_220px] sm:items-center sm:p-8"
        aria-labelledby="continue-title"
      >
        <div className="relative z-10 max-w-xl">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-primary-foreground/10 px-3 py-1 text-xs font-medium text-primary-foreground/85">
            <Sparkles className="size-3.5" aria-hidden="true" /> Bài học đang tiếp tục
          </div>
          <p className="mb-2 text-sm text-primary-foreground/75">
            {overview.currentLesson.subtitle}
          </p>
          <h2 id="continue-title" className="mb-2 font-display text-2xl font-bold sm:text-[30px]">
            {overview.currentLesson.title}
          </h2>
          <p className="mb-5 max-w-md text-sm leading-6 text-primary-foreground/75">
            Luyện tập 5 từ vựng tiếp theo trong lộ trình {overview.preferences.preferredLevel} để
            tích lũy XP và duy trì chuỗi ngày học.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              disabled={sessionWords.length === 0}
              onClick={startLesson}
              className="bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary/90"
            >
              <Play className="size-4 fill-current" aria-hidden="true" /> Tiếp tục học{" "}
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
            <Button
              asChild
              variant="secondary"
              className="bg-primary-foreground/15 text-primary-foreground hover:bg-primary-foreground/25"
            >
              <Link to="/flashcards">Mở Flashcard</Link>
            </Button>
          </div>
        </div>
        <div className="relative z-10 mx-auto w-full max-w-[220px] rounded-lg border border-primary-foreground/15 bg-primary-foreground/10 p-5 sm:mx-0">
          <div className="mb-4 flex items-center justify-between text-xs text-primary-foreground/75">
            <span>Tiến độ bài học</span>
            <span>
              {currentLessonProgress}/{overview.currentLesson.totalWords}
            </span>
          </div>
          <div className="mb-3 h-2 overflow-hidden rounded-full bg-primary-foreground/20">
            <div
              className="h-full rounded-full bg-sidebar-primary"
              style={{
                width: `${(currentLessonProgress / Math.max(1, overview.currentLesson.totalWords)) * 100}%`,
              }}
            />
          </div>
          <p className="text-sm font-semibold">
            {overview.currentLesson.completedToday
              ? "Đã hoàn thành bài hôm nay"
              : `Còn ${overview.currentLesson.totalWords - currentLessonProgress} từ nữa`}
          </p>
        </div>
      </section>

      <section
        className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4"
        aria-label="Tổng quan học tập"
      >
        <MetricCard
          icon={<ChartColumnIncreasing />}
          label="Tổng XP"
          value={overview.levelInfo.totalXp.toLocaleString("vi-VN")}
          detail={`Còn ${overview.levelInfo.xpToNextLevel} XP lên cấp ${overview.levelInfo.level + 1}`}
          tone="sage"
        />
        <MetricCard
          icon={<Flame />}
          label="Chuỗi ngày"
          value={`${overview.streakDays} ngày`}
          detail={overview.streakDays > 0 ? "Bạn đang giữ nhịp tốt!" : "Học hôm nay để bắt đầu chuỗi"}
          tone="gold"
        />
        <MetricCard
          icon={<BookOpenCheck />}
          label="Từ đã học"
          value={`${overview.wordCounts.learned.toLocaleString("vi-VN")}/${overview.wordCounts.total.toLocaleString("vi-VN")}`}
          detail={`${overview.wordCounts.mastered} thành thạo · ${overview.wordCounts.learning} đang học · ${overview.wordCounts.reviewing} ôn tập`}
          tone="sage"
        />
        <MetricCard
          icon={<Bookmark />}
          label="Sổ tay & Đến hạn"
          value={`${overview.wordCounts.saved} đã lưu`}
          detail={`${overview.wordCounts.due} từ đến hạn · ${overview.wordCounts.newWords.toLocaleString("vi-VN")} từ mới`}
          tone="gold"
        />
      </section>

      <section className="mb-6 dashboard-card p-5 sm:p-6" aria-labelledby="daily-plan-title">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-secondary-foreground">
              Kế hoạch hôm nay · ~{dailyPlan.estimatedMinutes} phút
            </p>
            <h2 id="daily-plan-title" className="font-display text-lg font-bold">
              Lộ trình cá nhân hóa cho {profile.englishLevel}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {dailyPlan.unfinishedSessionId ? (
              <Button asChild size="sm" variant="outline">
                <Link to="/flashcards">
                  Tiếp tục phiên: {dailyPlan.unfinishedSessionTitle}
                </Link>
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              disabled={dailyPlan.newWordIds.length === 0}
              onClick={() => {
                study.startCustomFlashcardSession(
                  [...dailyPlan.weakWordIds, ...dailyPlan.newWordIds].slice(0, 15),
                  `Kế hoạch hôm nay (${profile.englishLevel})`,
                );
                void navigate({ to: "/flashcards" });
              }}
            >
              <Layers className="size-4" aria-hidden="true" /> Học theo kế hoạch
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Link
            to="/review"
            className="rounded-lg border border-border bg-muted/30 p-3.5 text-foreground no-underline hover:bg-muted/60"
          >
            <p className="text-xs text-muted-foreground">Ôn tập đến hạn</p>
            <p className="mt-1 font-display text-xl font-bold text-primary">
              {dailyPlan.dueReviewIds.length} từ
            </p>
          </Link>
          <div className="rounded-lg border border-border bg-muted/30 p-3.5">
            <p className="text-xs text-muted-foreground">Củng cố từ yếu</p>
            <p className="mt-1 font-display text-xl font-bold">{dailyPlan.weakWordIds.length} từ</p>
          </div>
          <div className="rounded-lg border border-border bg-muted/30 p-3.5">
            <p className="text-xs text-muted-foreground">Từ mới đề xuất</p>
            <p className="mt-1 font-display text-xl font-bold text-primary">
              {dailyPlan.newWordIds.length} từ
            </p>
          </div>
          <Link
            to="/quiz"
            search={{ source: "adaptive" }}
            className="rounded-lg border border-border bg-muted/30 p-3.5 text-foreground no-underline hover:bg-muted/60"
          >
            <p className="text-xs text-muted-foreground">Quiz thích ứng</p>
            <p className="mt-1 flex items-center gap-1.5 font-display text-xl font-bold">
              {dailyPlan.quizQuestionCount} câu
              <Clock className="size-4 text-muted-foreground" aria-hidden="true" />
            </p>
          </Link>
        </div>
      </section>

      {recommendations.length > 0 ? (
        <section className="mb-7 dashboard-card p-5 sm:p-6" aria-labelledby="recommended-vocab-title">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="recommended-vocab-title" className="font-display text-lg font-bold">
                Từ vựng đề xuất riêng cho bạn
              </h2>
              <p className="text-xs text-muted-foreground">
                Ưu tiên từ đến hạn, từ hay sai và mục tiêu {profile.targetLevel}
              </p>
            </div>
            <Link to="/vocabulary" className="text-xs font-semibold text-primary no-underline hover:underline">
              Xem thêm trong kho →
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {recommendations.map((rec) => (
              <Link
                key={rec.entry.id}
                to="/vocabulary/$wordId"
                params={{ wordId: rec.entry.id }}
                className="flex flex-col justify-between rounded-lg border border-border p-3.5 text-foreground no-underline transition-colors hover:bg-muted/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-base font-bold">{rec.entry.word}</span>
                  <Badge variant="outline">{rec.entry.level ?? "Mở rộng"}</Badge>
                </div>
                <p className="mt-1 truncate text-sm text-primary">
                  {getPrimaryMeaningVi(rec.entry)}
                </p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {rec.reasonLabels.slice(0, 2).map((label) => (
                    <Badge key={label} variant="secondary" className="text-[10px]">
                      {label}
                    </Badge>
                  ))}
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className="mb-6 grid gap-3 sm:grid-cols-3" aria-label="Lối tắt luyện tập">
        <Link
          to="/review"
          className="dashboard-card flex items-center justify-between gap-3 p-4 text-foreground no-underline transition-colors hover:bg-muted/50"
        >
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-primary">
              <RotateCcw className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-display text-sm font-bold">Ôn tập ngắt quãng</p>
              <p className="text-xs text-muted-foreground">
                {overview.wordCounts.due > 0
                  ? `${overview.wordCounts.due} từ đang đến hạn`
                  : "Chưa có từ đến hạn"}
              </p>
            </div>
          </div>
          <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
        </Link>

        <Link
          to="/quiz"
          className="dashboard-card flex items-center justify-between gap-3 p-4 text-foreground no-underline transition-colors hover:bg-muted/50"
        >
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-sage-soft text-primary">
              <ClipboardCheck className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-display text-sm font-bold">Kiểm tra Quiz</p>
              <p className="text-xs text-muted-foreground">
                {overview.quizStats.totalAttempts > 0
                  ? `${overview.quizStats.totalAttempts} lượt · TB ${overview.quizStats.averageAccuracy}%`
                  : "Trắc nghiệm, điền khuyết, ghép cặp"}
              </p>
            </div>
          </div>
          <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
        </Link>

        <Link
          to="/statistics"
          className="dashboard-card flex items-center justify-between gap-3 p-4 text-foreground no-underline transition-colors hover:bg-muted/50"
        >
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-forest-soft text-primary">
              <Trophy className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-display text-sm font-bold">Thống kê & Huy hiệu</p>
              <p className="text-xs text-muted-foreground">
                {overview.achievements.filter((a) => a.unlocked).length}/
                {overview.achievements.length} huy hiệu đã mở
              </p>
            </div>
          </div>
          <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
        </Link>
      </section>

      <section className="mb-7 grid gap-4 lg:grid-cols-[1.55fr_1fr]" aria-label="Tiến độ tuần này">
        <div className="dashboard-card p-5 sm:p-6">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold">Hoạt động tuần này</h2>
              <p className="mt-1 text-sm text-muted-foreground">Số từ bạn đã luyện mỗi ngày</p>
            </div>
            <Link
              to="/statistics"
              className="rounded-md bg-sage-soft px-2.5 py-1 text-xs font-semibold text-primary no-underline hover:underline"
            >
              7 ngày
            </Link>
          </div>
          <div className="flex h-[142px] items-end justify-between gap-3 px-1">
            {overview.weeklyActivity.map((activity, index) => {
              const isToday = index === overview.weeklyActivity.length - 1;
              return (
                <div
                  key={activity.dateKey}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-2"
                >
                  <span className="text-[11px] text-muted-foreground">{activity.words}</span>
                  <div className="flex h-[94px] w-full items-end justify-center rounded-t-md bg-muted">
                    <div
                      className={`activity-bar w-full max-w-8 ${isToday ? "is-current" : ""}`}
                      style={{
                        height: `${activity.words === 0 ? 0 : Math.min(100, (activity.words / maxWeeklyWords) * 100)}%`,
                      }}
                      title={`${activity.words} từ (${activity.xp} XP)`}
                    />
                  </div>
                  <span
                    className={`text-xs ${isToday ? "font-semibold text-primary" : "text-muted-foreground"}`}
                  >
                    {activity.day}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="dashboard-card flex flex-col p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold">Mục tiêu mỗi ngày</h2>
              <p className="mt-1 text-sm text-muted-foreground">Một bước nhỏ mỗi ngày</p>
            </div>
            <span className="flex size-10 items-center justify-center rounded-lg bg-gold-soft text-primary">
              <Target className="size-5" aria-hidden="true" />
            </span>
          </div>
          <div className="mb-2 flex items-end justify-between">
            <p className="text-3xl font-bold">
              {overview.dailyGoal.completedWords}
              <span className="ml-1 text-base font-medium text-muted-foreground">
                / {overview.dailyGoal.targetWords} từ
              </span>
            </p>
            <span className="pb-1 text-sm font-semibold text-primary">
              {overview.dailyGoal.percent}%
            </span>
          </div>
          <Progress value={overview.dailyGoal.percent} className="h-2.5" />
          <div className="mt-auto flex items-center gap-2 pt-5 text-sm text-muted-foreground">
            <Check className="size-4 text-primary" aria-hidden="true" />
            {overview.dailyGoal.completedWords >= overview.dailyGoal.targetWords
              ? "Bạn đã hoàn thành mục tiêu hôm nay!"
              : `Còn ${overview.dailyGoal.targetWords - overview.dailyGoal.completedWords} từ để đạt mục tiêu`}
          </div>
        </div>
      </section>

      <section id="learning-path" className="mb-7 scroll-mt-6" aria-labelledby="path-title">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-[0.1em] text-secondary-foreground">
              Hành trình của bạn
            </p>
            <h2 id="path-title" className="font-display text-xl font-bold">
              Lộ trình học
            </h2>
          </div>
          <div
            className="flex gap-1 rounded-lg border border-border bg-card p-1"
            role="group"
            aria-label="Chọn cấp độ"
          >
            {levels.map((level) => (
              <Button
                key={level}
                type="button"
                size="sm"
                variant={selectedLevel === level ? "default" : "ghost"}
                aria-pressed={selectedLevel === level}
                onClick={() => setSelectedLevel(level)}
                className="min-w-11"
              >
                {level}
              </Button>
            ))}
          </div>
        </div>
        <div className="dashboard-card grid gap-0 p-5 sm:grid-cols-2 sm:gap-6 sm:p-6">
          <div className="sm:border-r sm:border-border sm:pr-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold">Cấp độ {selectedLevel}</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {selectedLevel === "TOEIC" ? "Bộ sưu tập TOEIC chọn lọc" : "Chặng học theo dữ liệu thực"}
                </p>
              </div>
              <span className="flex size-10 items-center justify-center rounded-lg bg-forest-soft text-primary">
                <BookOpen className="size-5" aria-hidden="true" />
              </span>
            </div>
            {currentUnits.map((unit, index) => (
              <div className="path-unit" key={unit.id}>
                <span
                  className={`flex size-[34px] items-center justify-center rounded-full text-sm font-semibold ${
                    unit.status === "completed"
                      ? "bg-sage-soft text-primary"
                      : unit.status === "in-progress"
                        ? "bg-gold-soft text-primary"
                        : "bg-muted text-muted-foreground"
                  }`}
                >
                  {unit.status === "completed" ? (
                    <Check className="size-4" aria-hidden="true" />
                  ) : unit.status === "locked" ? (
                    <LockKeyhole className="size-4" aria-hidden="true" />
                  ) : (
                    String(index + 1).padStart(2, "0")
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{unit.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {unit.completedCount ?? 0}/{unit.totalCount ?? 0} từ · {unit.lessons} bài học
                  </p>
                </div>
                {unit.status === "in-progress" ? (
                  <span className="rounded-full bg-gold-soft px-2 py-1 text-[10px] font-semibold text-primary">
                    Đang học
                  </span>
                ) : unit.status === "completed" ? (
                  <span className="text-xs font-medium text-muted-foreground">Hoàn thành</span>
                ) : (
                  <span className="sr-only">Chưa mở</span>
                )}
              </div>
            ))}
          </div>
          <div className="flex flex-col justify-center py-5 sm:py-0 sm:pl-2">
            <span className="mb-3 flex size-11 items-center justify-center rounded-lg bg-gold-soft text-primary">
              <Sparkles className="size-5" aria-hidden="true" />
            </span>
            <h3 className="font-display text-lg font-bold">Học theo nhịp của bạn</h3>
            <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
              Mỗi từ vựng được gắn với ID cố định, nhiều tầng nghĩa, ví dụ song ngữ và lịch ôn tập
              ngắt quãng lưu bền vững trên trình duyệt.
            </p>
            <Link
              className="mt-4 inline-flex w-fit items-center gap-2 text-sm font-semibold text-primary no-underline hover:underline"
              to="/vocabulary"
            >
              Khám phá từ vựng <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section id="vocabulary" className="scroll-mt-6" aria-labelledby="vocabulary-title">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-[0.1em] text-secondary-foreground">
              Gợi ý theo cấp {selectedLevel}
            </p>
            <h2 id="vocabulary-title" className="font-display text-xl font-bold">
              Từ vựng nổi bật
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">
              {overview.wordCounts.total.toLocaleString("vi-VN")} từ trong kho
            </span>
            <Link
              to="/vocabulary"
              className="text-sm font-semibold text-primary no-underline hover:underline"
            >
              Xem tất cả →
            </Link>
          </div>
        </div>
        {datasetStatus !== "ready" ? (
          <DatasetStatusState
            status={datasetStatus}
            error={datasetError}
            onRetry={retryDataset}
          />
        ) : (
          <div className="dashboard-card p-5 sm:p-6">
            {recentWords.map((item) => (
              <WordListRow
                key={item.entry.id}
                item={item}
                accent={accent}
                onToggleSaved={handleToggleSaved}
                onSpeakFeedback={announce}
              />
            ))}
          </div>
        )}
      </section>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-xs text-muted-foreground">
        <span>Dữ liệu VocabUp chính thức · Tiến độ cá nhân được lưu trên trình duyệt này</span>
        <span aria-hidden="true">·</span>
        <Link
          to="/donate"
          className="inline-flex items-center gap-1 font-medium text-primary/80 no-underline transition-colors hover:text-primary hover:underline"
        >
          <Coffee className="size-3.5" aria-hidden="true" />
          <span>Ủng hộ dự án VocabUp</span>
        </Link>
      </div>

      <Dialog open={sessionOpen} onOpenChange={setSessionOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[540px]">
          {sessionDone ? (
            <div className="py-5 text-center">
              <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-sage-soft text-primary">
                <Trophy className="size-7" aria-hidden="true" />
              </span>
              <DialogHeader>
                <DialogTitle className="font-display text-2xl">
                  Tuyệt vời, hoàn thành rồi!
                </DialogTitle>
                <DialogDescription className="mt-2">
                  {lessonOutcome?.alreadyCompleted
                    ? `Bạn đã luyện lại ${sessionWords.length} từ trong ngày (phần thưởng XP hôm nay của bài này đã được ghi nhận trước đó).`
                    : `Bạn vừa luyện ${sessionWords.length} từ và nhận thêm ${lessonOutcome?.xpAwarded ?? QUICK_LESSON_REWARD_XP} XP.`}
                </DialogDescription>
              </DialogHeader>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {Object.values(lessonOutcomes).includes("again") ? (
                  <Button asChild>
                    <Link to="/review" onClick={() => setSessionOpen(false)}>
                      Ôn tập từ đã đánh dấu
                    </Link>
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant={Object.values(lessonOutcomes).includes("again") ? "outline" : "default"}
                  onClick={() => setSessionOpen(false)}
                >
                  Quay lại Dashboard
                </Button>
                <Button asChild variant="outline">
                  <Link to="/flashcards">Mở buổi Flashcard đầy đủ</Link>
                </Button>
              </div>
            </div>
          ) : currentWord ? (
            <>
              <DialogHeader>
                <div className="mb-1 flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span className="flex items-center gap-2">
                    <span>{overview.currentLesson.subtitle}</span>
                    <StatusBadge status={currentWord.progress.status} />
                  </span>
                  <span>
                    {sessionIndex + 1} / {sessionWords.length}
                  </span>
                </div>
                <Progress
                  value={((sessionIndex + 1) / sessionWords.length) * 100}
                  className="mb-3 h-1.5"
                />
                <DialogTitle className="font-display text-2xl">Từ mới hôm nay</DialogTitle>
                <DialogDescription>
                  Nghe phát âm, đọc ví dụ và đánh dấu để tiếp tục.
                </DialogDescription>
              </DialogHeader>
              {lessonSaveError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  {lessonSaveError}
                </div>
              ) : null}
              <div className="rounded-lg border border-border bg-muted/40 px-5 py-7 text-center sm:px-8">
                <div className="mb-4 flex items-center justify-center gap-3">
                  <h3 className="font-display text-3xl font-bold">{currentWord.entry.word}</h3>
                  <SpeakButton
                    entry={currentWord.entry}
                    accent={accent}
                    onFeedback={announce}
                  />
                </div>
                <p className="text-sm text-muted-foreground">
                  {currentWord.entry.pronunciation.ipa
                    ? `${currentWord.entry.pronunciation.ipa} · `
                    : ""}
                  {formatPartOfSpeechList(currentWord.entry.partOfSpeech)}
                </p>
                <p className="mt-3 text-lg font-semibold">
                  {getPrimaryMeaningVi(currentWord.entry)}
                </p>
                {(() => {
                  const ex = getPrimaryExample(currentWord.entry);
                  if (!ex) return null;
                  return (
                    <>
                      <p className="mx-auto mt-6 max-w-sm text-sm italic leading-6">
                        “
                        <HighlightedSentence sentence={ex.sentence} highlight={ex.highlight} />
                        ”
                      </p>
                      <p className="mt-2 text-sm text-muted-foreground">{ex.translation}</p>
                    </>
                  );
                })()}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={savingWord}
                  onClick={() => void finishCurrentWord("again")}
                >
                  <Headphones className="size-4" aria-hidden="true" /> Ôn lại
                </Button>
                <Button
                  type="button"
                  disabled={savingWord}
                  onClick={() => void finishCurrentWord("remembered")}
                >
                  <Check className="size-4" aria-hidden="true" /> Đã nhớ
                </Button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

function MetricCard({
  icon,
  label,
  value,
  detail,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  detail: string;
  tone: "sage" | "gold";
}) {
  return (
    <div className="dashboard-card min-w-0 p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</span>
        <span
          className={`flex size-8 shrink-0 items-center justify-center rounded-md ${
            tone === "sage" ? "bg-sage-soft text-primary" : "bg-gold-soft text-primary"
          }`}
        >
          {icon}
        </span>
      </div>
      <p className="truncate font-display text-xl font-bold sm:text-2xl">{value}</p>
      <p className="mt-1 truncate text-[11px] text-muted-foreground sm:text-xs">{detail}</p>
    </div>
  );
}
