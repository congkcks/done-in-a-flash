import { useEffect, useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  BookOpen,
  BookOpenCheck,
  ChartColumnIncreasing,
  Check,
  ChevronRight,
  Flame,
  Headphones,
  Home,
  LibraryBig,
  LockKeyhole,
  Play,
  Sparkles,
  Star,
  Target,
  Trophy,
  Volume2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import {
  advanceLessonProgress,
  mockDashboardRepository,
  type LearningLevel,
  type VocabularyEntry,
} from "@/features/dashboard/dashboard.repository";

const dashboard = mockDashboardRepository.getSnapshot();
const levels: LearningLevel[] = ["A1", "A2", "B1", "TOEIC"];
const sessionWords = dashboard.vocabulary.slice(0, 5);
const favoriteStorageKey = "vocabup:favorites:v1";
const goalStorageKey = `vocabup:daily-progress:${new Date().toISOString().slice(0, 10)}`;
const xpStorageKey = "vocabup:bonus-xp:v1";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "VocabUp — Không gian học tập" },
      { name: "description", content: "Tiếp tục bài học, theo dõi mục tiêu và ôn từ vựng tiếng Anh cùng VocabUp." },
      { property: "og:title", content: "VocabUp — Không gian học tập" },
      { property: "og:description", content: "Tiếp tục bài học, theo dõi mục tiêu và ôn từ vựng tiếng Anh cùng VocabUp." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const [selectedLevel, setSelectedLevel] = useState<LearningLevel>("A1");
  const [favoriteWords, setFavoriteWords] = useState<string[]>([]);
  const [dailyWords, setDailyWords] = useState(dashboard.dailyGoal.completedWords);
  const [bonusXp, setBonusXp] = useState(0);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [sessionIndex, setSessionIndex] = useState(0);
  const [sessionDone, setSessionDone] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    try {
      const savedFavorites: unknown = JSON.parse(window.localStorage.getItem(favoriteStorageKey) ?? "[]");
      if (Array.isArray(savedFavorites) && savedFavorites.every((item) => typeof item === "string")) {
        setFavoriteWords(savedFavorites);
      }
      const savedDailyWords = Number(window.localStorage.getItem(goalStorageKey));
      if (Number.isFinite(savedDailyWords) && savedDailyWords > 0) setDailyWords(savedDailyWords);
      const savedBonusXp = Number(window.localStorage.getItem(xpStorageKey));
      if (Number.isFinite(savedBonusXp) && savedBonusXp > 0) setBonusXp(savedBonusXp);
    } catch {
      setNotice("Không thể tải dữ liệu đã lưu trên thiết bị này.");
    }
  }, []);

  const currentWord = sessionWords[sessionIndex];
  const currentUnits = mockDashboardRepository.getLearningUnits(selectedLevel);
  const currentLessonProgress = advanceLessonProgress(
    dashboard.currentLesson.completedWords,
    dailyWords - dashboard.dailyGoal.completedWords,
    dashboard.currentLesson.totalWords,
  );
  const goalPercent = Math.min(100, (dailyWords / dashboard.dailyGoal.targetWords) * 100);

  function announce(text: string) {
    setNotice(text);
    window.setTimeout(() => setNotice(""), 2800);
  }

  function startLesson() {
    setSessionIndex(0);
    setSessionDone(false);
    setSessionOpen(true);
  }

  function speakWord(word: string) {
    if (!("speechSynthesis" in window)) {
      announce("Thiết bị này chưa hỗ trợ phát âm tự động.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = "en-US";
    window.speechSynthesis.speak(utterance);
  }

  function toggleFavorite(wordId: string) {
    const nextFavorites = favoriteWords.includes(wordId)
      ? favoriteWords.filter((id) => id !== wordId)
      : [...favoriteWords, wordId];
    setFavoriteWords(nextFavorites);
    window.localStorage.setItem(favoriteStorageKey, JSON.stringify(nextFavorites));
    announce(nextFavorites.includes(wordId) ? "Đã lưu vào sổ tay." : "Đã bỏ khỏi sổ tay.");
  }

  function finishCurrentWord() {
    if (sessionIndex + 1 < sessionWords.length) {
      setSessionIndex(sessionIndex + 1);
      return;
    }
    const updatedDailyWords = dailyWords + sessionWords.length;
    const updatedBonusXp = bonusXp + 40;
    setDailyWords(updatedDailyWords);
    setBonusXp(updatedBonusXp);
    window.localStorage.setItem(goalStorageKey, String(updatedDailyWords));
    window.localStorage.setItem(xpStorageKey, String(updatedBonusXp));
    setSessionDone(true);
  }

  return (
    <div className="dashboard-shell">
      <aside className="dashboard-sidebar" aria-label="Điều hướng chính">
        <a className="mb-10 flex items-center gap-3 px-3 text-sidebar-foreground no-underline" href="#overview">
          <span className="flex size-10 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            <BookOpenCheck className="size-5" aria-hidden="true" />
          </span>
          <span className="font-display text-xl font-bold">VocabUp</span>
        </a>
        <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-sidebar-foreground/55">Không gian học</p>
        <nav className="flex flex-col gap-1">
          <a className="dashboard-nav-link" href="#overview" aria-current="page"><Home className="size-[18px]" />Tổng quan</a>
          <a className="dashboard-nav-link" href="#learning-path"><BookOpen className="size-[18px]" />Lộ trình học</a>
          <a className="dashboard-nav-link" href="#vocabulary"><LibraryBig className="size-[18px]" />Từ vựng của tôi</a>
        </nav>
        <div className="mt-auto rounded-lg border border-sidebar-border bg-sidebar-accent p-4">
          <div className="mb-3 flex items-center justify-between text-sm font-semibold">
            <span className="flex items-center gap-2"><Target className="size-4 text-sidebar-primary" />Mục tiêu hôm nay</span>
            <span>{Math.min(dailyWords, dashboard.dailyGoal.targetWords)}/{dashboard.dailyGoal.targetWords}</span>
          </div>
          <Progress value={goalPercent} className="h-2 bg-sidebar-foreground/15 [&>div]:bg-sidebar-primary" />
          <p className="mt-3 text-xs leading-5 text-sidebar-foreground/65">Mỗi ngày một chút, tiếng Anh gần hơn.</p>
        </div>
        <div className="mt-5 flex items-center gap-3 border-t border-sidebar-border px-2 pt-5">
          <span className="flex size-10 items-center justify-center rounded-full bg-sidebar-primary font-semibold text-sidebar-primary-foreground">{dashboard.learner.initials}</span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{dashboard.learner.name}</p>
            <p className="text-xs text-sidebar-foreground/60">Thành viên cấp {dashboard.learner.levelNumber}</p>
          </div>
        </div>
      </aside>

      <main className="dashboard-content" id="overview">
        <div className="dashboard-main">
          <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="mb-1 text-sm text-muted-foreground">Thứ Năm, 26 tháng 11, 2026</p>
              <h1 className="font-display text-2xl font-bold sm:text-[28px]">Chào buổi sáng, {dashboard.learner.name} <span aria-hidden="true">✦</span></h1>
            </div>
            <div className="flex items-center gap-3">
              <div className="hidden items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-sm font-medium sm:flex">
                <span className="size-2 rounded-full bg-secondary" /> Cấp {dashboard.learner.levelNumber}
              </div>
              <span className="hidden size-10 items-center justify-center rounded-full bg-sage-soft font-semibold text-primary sm:flex">{dashboard.learner.initials}</span>
            </div>
          </header>

          <section className="dashboard-banner mb-6 grid gap-6 p-6 sm:grid-cols-[minmax(0,1fr)_220px] sm:items-center sm:p-8" aria-labelledby="continue-title">
            <div className="relative z-10 max-w-xl">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-primary-foreground/10 px-3 py-1 text-xs font-medium text-primary-foreground/85">
                <Sparkles className="size-3.5" /> Bài học đang tiếp tục
              </div>
              <p className="mb-2 text-sm text-primary-foreground/75">{dashboard.currentLesson.subtitle}</p>
              <h2 id="continue-title" className="mb-2 font-display text-2xl font-bold sm:text-[30px]">{dashboard.currentLesson.title}</h2>
              <p className="mb-5 max-w-md text-sm leading-6 text-primary-foreground/75">Thêm vài từ mới hôm nay để hoàn thành bài học của bạn.</p>
              <Button onClick={startLesson} className="bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary/90">
                <Play className="size-4 fill-current" /> Tiếp tục học <ChevronRight className="size-4" />
              </Button>
            </div>
              <div className="relative z-10 mx-auto w-full max-w-[220px] rounded-lg border border-primary-foreground/15 bg-primary-foreground/10 p-5 sm:mx-0">
              <div className="mb-4 flex items-center justify-between text-xs text-primary-foreground/75"><span>Tiến độ bài học</span><span>{currentLessonProgress}/{dashboard.currentLesson.totalWords}</span></div>
              <div className="mb-3 h-2 overflow-hidden rounded-full bg-primary-foreground/20">
                <div className="h-full rounded-full bg-sidebar-primary" style={{ width: `${(currentLessonProgress / dashboard.currentLesson.totalWords) * 100}%` }} />
              </div>
              <p className="text-sm font-semibold">{currentLessonProgress >= dashboard.currentLesson.totalWords ? "Đã hoàn thành bài học" : `Còn ${dashboard.currentLesson.totalWords - currentLessonProgress} từ nữa`}</p>
            </div>
          </section>

          <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Tổng quan học tập">
            <MetricCard icon={<ChartColumnIncreasing />} label="Tổng XP" value={(dashboard.learner.xp + bonusXp).toLocaleString("vi-VN")} detail={bonusXp > 0 ? `+${bonusXp} XP từ bài học` : "Học tiếp để nhận XP"} tone="sage" />
            <MetricCard icon={<Flame />} label="Chuỗi ngày" value={`${dashboard.learner.streakDays} ngày`} detail="Bạn đang giữ nhịp tốt!" tone="gold" />
            <MetricCard icon={<BookOpenCheck />} label="Từ đã học" value={`${dashboard.learner.wordsLearned}`} detail="Trong hành trình của bạn" tone="sage" />
            <MetricCard icon={<Trophy />} label="Cấp độ" value={`${dashboard.learner.levelNumber}`} detail="Học tiếp để lên cấp" tone="gold" />
          </section>

          <section className="mb-7 grid gap-4 lg:grid-cols-[1.55fr_1fr]" aria-label="Tiến độ tuần này">
            <div className="dashboard-card p-5 sm:p-6">
              <div className="mb-5 flex items-start justify-between gap-3">
                <div><h2 className="font-display text-base font-bold">Hoạt động tuần này</h2><p className="mt-1 text-sm text-muted-foreground">Số từ bạn đã luyện mỗi ngày</p></div>
                <span className="rounded-md bg-sage-soft px-2.5 py-1 text-xs font-semibold text-primary">7 ngày</span>
              </div>
              <div className="flex h-[142px] items-end justify-between gap-3 px-1">
                {dashboard.weeklyActivity.map((activity, index) => (
                  <div key={activity.day} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                    <span className="text-[11px] text-muted-foreground">{activity.words}</span>
                    <div className="flex h-[94px] w-full items-end justify-center rounded-t-md bg-muted">
                      <div className={`activity-bar w-full max-w-8 ${index === 3 ? "is-current" : ""}`} style={{ height: `${(activity.words / 20) * 100}%` }} title={`${activity.words} từ`} />
                    </div>
                    <span className={`text-xs ${index === 3 ? "font-semibold text-primary" : "text-muted-foreground"}`}>{activity.day}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="dashboard-card flex flex-col p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <div><h2 className="font-display text-base font-bold">Mục tiêu mỗi ngày</h2><p className="mt-1 text-sm text-muted-foreground">Một bước nhỏ mỗi ngày</p></div>
                <span className="flex size-10 items-center justify-center rounded-lg bg-gold-soft text-primary"><Target className="size-5" /></span>
              </div>
              <div className="mb-2 flex items-end justify-between"><p className="text-3xl font-bold">{dailyWords}<span className="ml-1 text-base font-medium text-muted-foreground">/ {dashboard.dailyGoal.targetWords} từ</span></p><span className="pb-1 text-sm font-semibold text-primary">{Math.round(goalPercent)}%</span></div>
              <Progress value={goalPercent} className="h-2.5" />
              <div className="mt-auto flex items-center gap-2 pt-5 text-sm text-muted-foreground"><Check className="size-4 text-primary" />{dailyWords >= dashboard.dailyGoal.targetWords ? "Bạn đã hoàn thành mục tiêu hôm nay!" : `Còn ${dashboard.dailyGoal.targetWords - dailyWords} từ để đạt mục tiêu`}</div>
            </div>
          </section>

          <section id="learning-path" className="mb-7 scroll-mt-6" aria-labelledby="path-title">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div><p className="mb-1 text-xs font-semibold uppercase tracking-[0.1em] text-secondary-foreground">Hành trình của bạn</p><h2 id="path-title" className="font-display text-xl font-bold">Lộ trình học</h2></div>
              <div className="flex gap-1 rounded-lg border border-border bg-card p-1" role="group" aria-label="Chọn cấp độ">
                {levels.map((level) => <Button key={level} size="sm" variant={selectedLevel === level ? "default" : "ghost"} aria-pressed={selectedLevel === level} onClick={() => setSelectedLevel(level)} className="min-w-11">{level}</Button>)}
              </div>
            </div>
            <div className="dashboard-card grid gap-0 p-5 sm:grid-cols-2 sm:gap-6 sm:p-6">
              <div className="sm:border-r sm:border-border sm:pr-6">
                <div className="mb-5 flex items-center justify-between"><div><h3 className="font-display font-bold">Cấp độ {selectedLevel}</h3><p className="mt-1 text-sm text-muted-foreground">Chủ đề học tập</p></div><span className="flex size-10 items-center justify-center rounded-lg bg-forest-soft text-primary"><BookOpen className="size-5" /></span></div>
                {currentUnits.map((unit, index) => <div className="path-unit" key={unit.id}>
                  <span className={`flex size-[34px] items-center justify-center rounded-full text-sm font-semibold ${unit.status === "completed" ? "bg-sage-soft text-primary" : unit.status === "in-progress" ? "bg-gold-soft text-primary" : "bg-muted text-muted-foreground"}`}>
                    {unit.status === "completed" ? <Check className="size-4" /> : unit.status === "locked" ? <LockKeyhole className="size-4" /> : String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0"><p className="truncate text-sm font-semibold">{unit.title}</p><p className="mt-1 text-xs text-muted-foreground">{unit.lessons} bài học</p></div>
                  {unit.status === "in-progress" ? <span className="rounded-full bg-gold-soft px-2 py-1 text-[10px] font-semibold text-primary">Đang học</span> : unit.status === "completed" ? <span className="text-xs font-medium text-muted-foreground">Hoàn thành</span> : <span className="sr-only">Đang khóa</span>}
                </div>)}
              </div>
              <div className="flex flex-col justify-center py-5 sm:py-0 sm:pl-2">
                <span className="mb-3 flex size-11 items-center justify-center rounded-lg bg-gold-soft text-primary"><Sparkles className="size-5" /></span>
                <h3 className="font-display text-lg font-bold">Học theo nhịp của bạn</h3>
                <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">Mỗi chủ đề được chia thành những bài ngắn, giúp bạn ghi nhớ từ vựng một cách tự nhiên.</p>
                <a className="mt-4 inline-flex w-fit items-center gap-2 text-sm font-semibold text-primary no-underline hover:underline" href="#vocabulary">Khám phá từ vựng <ChevronRight className="size-4" /></a>
              </div>
            </div>
          </section>

          <section id="vocabulary" className="scroll-mt-6" aria-labelledby="vocabulary-title">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div><p className="mb-1 text-xs font-semibold uppercase tracking-[0.1em] text-secondary-foreground">Ôn tập nhanh</p><h2 id="vocabulary-title" className="font-display text-xl font-bold">Từ vựng đang học</h2></div>
              <span className="text-sm text-muted-foreground">{dashboard.vocabulary.length} từ gần đây</span>
            </div>
            <div className="dashboard-card p-5 sm:p-6">
              {dashboard.vocabulary.slice(0, 4).map((entry) => <VocabularyRow key={entry.id} entry={entry} isFavorite={favoriteWords.includes(entry.id)} onFavorite={toggleFavorite} onSpeak={speakWord} />)}
            </div>
          </section>

          <p className="mt-8 text-center text-xs text-muted-foreground">Dữ liệu demo · Tiến độ được lưu trên thiết bị này</p>
        </div>
      </main>

      <nav className="mobile-dashboard-nav" aria-label="Điều hướng nhanh">
        <a href="#overview" aria-current="page"><Home className="size-[18px]" />Tổng quan</a>
        <a href="#learning-path"><BookOpen className="size-[18px]" />Lộ trình</a>
        <a href="#vocabulary"><LibraryBig className="size-[18px]" />Từ vựng</a>
      </nav>

      <Dialog open={sessionOpen} onOpenChange={setSessionOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[540px]">
          {sessionDone ? <div className="py-5 text-center">
            <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-sage-soft text-primary"><Trophy className="size-7" /></span>
            <DialogHeader><DialogTitle className="font-display text-2xl">Tuyệt vời, hoàn thành rồi!</DialogTitle><DialogDescription className="mt-2">Bạn vừa luyện {sessionWords.length} từ và nhận thêm 40 XP.</DialogDescription></DialogHeader>
            <Button className="mt-6" onClick={() => setSessionOpen(false)}>Quay lại Dashboard</Button>
          </div> : currentWord ? <>
            <DialogHeader>
              <div className="mb-1 flex items-center justify-between text-xs font-medium text-muted-foreground"><span>{dashboard.currentLesson.subtitle}</span><span>{sessionIndex + 1} / {sessionWords.length}</span></div>
              <Progress value={((sessionIndex + 1) / sessionWords.length) * 100} className="mb-3 h-1.5" />
              <DialogTitle className="font-display text-2xl">Từ mới hôm nay</DialogTitle>
              <DialogDescription>Nghe phát âm, đọc ví dụ và chọn mức độ ghi nhớ.</DialogDescription>
            </DialogHeader>
            <FlashcardWord entry={currentWord} onSpeak={speakWord} />
            <div className="grid grid-cols-2 gap-3">
              <Button variant="outline" onClick={finishCurrentWord}>Ôn lại</Button>
              <Button onClick={finishCurrentWord}><Check className="size-4" />Đã nhớ</Button>
            </div>
          </> : null}
        </DialogContent>
      </Dialog>

      <p className="sr-only" aria-live="polite">{notice}</p>
    </div>
  );
}

function MetricCard({ icon, label, value, detail, tone }: { icon: ReactNode; label: string; value: string; detail: string; tone: "sage" | "gold" }) {
  return <div className="dashboard-card min-w-0 p-4 sm:p-5">
    <div className="mb-3 flex items-center justify-between gap-2"><span className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</span><span className={`flex size-8 shrink-0 items-center justify-center rounded-md ${tone === "sage" ? "bg-sage-soft text-primary" : "bg-gold-soft text-primary"}`}>{icon}</span></div>
    <p className="truncate font-display text-xl font-bold sm:text-2xl">{value}</p>
    <p className="mt-1 truncate text-[11px] text-muted-foreground sm:text-xs">{detail}</p>
  </div>;
}

function VocabularyRow({ entry, isFavorite, onFavorite, onSpeak }: { entry: VocabularyEntry; isFavorite: boolean; onFavorite: (id: string) => void; onSpeak: (word: string) => void }) {
  return <div className="vocabulary-row">
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h3 className="font-display text-base font-bold">{entry.word}</h3>
        <span className="text-xs text-muted-foreground">{entry.ipa}</span>
        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{entry.partOfSpeech}</span>
      </div>
      <p className="mt-1 text-sm font-medium">{entry.meaning}</p>
      <p className="mt-1 truncate text-xs text-muted-foreground">{entry.example}</p>
    </div>
    <div className="flex shrink-0 items-center gap-1">
      <Button variant="ghost" size="icon" title={`Nghe phát âm ${entry.word}`} aria-label={`Nghe phát âm ${entry.word}`} onClick={() => onSpeak(entry.word)}><Volume2 /></Button>
      <Button variant="ghost" size="icon" title={isFavorite ? "Bỏ khỏi sổ tay" : "Lưu vào sổ tay"} aria-label={isFavorite ? `Bỏ ${entry.word} khỏi sổ tay` : `Lưu ${entry.word} vào sổ tay`} aria-pressed={isFavorite} onClick={() => onFavorite(entry.id)}><Star className={isFavorite ? "fill-current text-primary" : ""} /></Button>
    </div>
  </div>;
}

function FlashcardWord({ entry, onSpeak }: { entry: VocabularyEntry; onSpeak: (word: string) => void }) {
  return <div className="rounded-lg border border-border bg-muted/40 px-5 py-7 text-center sm:px-8">
    <div className="mb-4 flex items-center justify-center gap-3">
      <h3 className="font-display text-3xl font-bold">{entry.word}</h3>
      <Button variant="ghost" size="icon" title={`Nghe phát âm ${entry.word}`} aria-label={`Nghe phát âm ${entry.word}`} onClick={() => onSpeak(entry.word)}><Headphones /></Button>
    </div>
    <p className="text-sm text-muted-foreground">{entry.ipa} · {entry.partOfSpeech}</p>
    <p className="mt-3 text-lg font-semibold">{entry.meaning}</p>
    <p className="mx-auto mt-6 max-w-sm text-sm italic leading-6">“{entry.example}”</p>
    <p className="mt-2 text-sm text-muted-foreground">{entry.translation}</p>
  </div>;
}
