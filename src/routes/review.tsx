import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, Eye, Layers, RotateCcw, Sparkles, Star, Trophy } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  DatasetStatusState,
  HighlightedSentence,
  PageHeader,
  SpeakButton,
  StatusBadge,
} from "@/components/vocabulary/WordShared";
import { useProgressOverview, useRepositories } from "@/features/repositories";
import { formatRelativeScheduleVi } from "@/features/shared/date";
import { getReviewRatingMeta } from "@/features/shared/learning-rules";
import type { ReviewRating } from "@/features/shared/types";
import { formatPartOfSpeechList } from "@/features/vocabulary/vocabulary.normalizer";

const RATINGS: ReviewRating[] = ["again", "hard", "good", "easy"];

interface SessionReviewLog {
  word: string;
  rating: ReviewRating;
  nextLabel: string;
  xpEarned: number;
}

export const Route = createFileRoute("/review")({
  head: () => ({
    meta: [
      { title: "VocabUp — Ôn tập ngắt quãng" },
      {
        name: "description",
        content: "Ôn tập các từ đến hạn với 4 mức đánh giá Again, Hard, Good và Easy.",
      },
    ],
  }),
  component: ReviewPage,
});

function ReviewPage() {
  const { study, vocabulary } = useRepositories();
  const { overview, datasetStatus, datasetError, retryDataset } = useProgressOverview();

  const dueQueue = study.getDueQueue();
  const upcomingWords = study.getUpcomingReviewWords();
  const againUpcomingWords = upcomingWords.filter((item) => item.progress.lastRating === "again");

  const [queueIds, setQueueIds] = useState<string[] | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [sessionLogs, setSessionLogs] = useState<SessionReviewLog[]>([]);
  const [lastFeedback, setLastFeedback] = useState<string>("");
  const [notice, setNotice] = useState("");

  const activeQueue =
    queueIds !== null
      ? queueIds
          .map((id) => [...dueQueue, ...upcomingWords].find((item) => item.entry.id === id))
          .filter((item): item is NonNullable<typeof item> => Boolean(item))
      : dueQueue;

  const currentItem = activeQueue[0];
  const initialTotal = sessionLogs.length + activeQueue.length;
  const completedCount = sessionLogs.length;
  const progressPercent =
    initialTotal > 0 ? Math.min(100, Math.round((completedCount / initialTotal) * 100)) : 100;
  const accent = overview.preferences.accent;

  function announce(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2800);
  }

  function startCustomUpcomingReview() {
    const ids = upcomingWords.slice(0, 5).map((item) => item.entry.id);
    if (ids.length === 0) return;
    setQueueIds(ids);
    setSessionLogs([]);
    setRevealed(false);
    setLastFeedback("");
  }

  function handleRate(rating: ReviewRating) {
    if (!currentItem) return;
    const result = study.submitReview(currentItem.entry.id, rating);
    if (!result) return;

    const meta = getReviewRatingMeta(rating);
    const nextLabel = formatRelativeScheduleVi(result.progress.nextReviewAt);

    setSessionLogs((prev) => [
      ...prev,
      {
        word: currentItem.entry.word,
        rating,
        nextLabel,
        xpEarned: result.xpEarned,
      },
    ]);
    setLastFeedback(
      `Đã đánh giá "${currentItem.entry.word}" là ${meta.label} · Lịch ôn tiếp theo: ${nextLabel} (+${result.xpEarned} XP).`,
    );
    setRevealed(false);

    if (queueIds !== null) {
      setQueueIds((prev) => (prev ? prev.slice(1) : null));
    }
  }

  function handleToggleSaved(wordId: string) {
    const updated = vocabulary.toggleSaved(wordId);
    if (updated) {
      announce(updated.saved ? "Đã lưu vào sổ tay." : "Đã bỏ khỏi sổ tay.");
    }
  }

  const ratingCounts = RATINGS.reduce<Record<ReviewRating, number>>(
    (acc, rating) => {
      acc[rating] = sessionLogs.filter((log) => log.rating === rating).length;
      return acc;
    },
    { again: 0, hard: 0, good: 0, easy: 0 },
  );

  const totalEarnedXp = sessionLogs.reduce((sum, item) => sum + item.xpEarned, 0);

  return (
    <AppShell notice={notice}>
      <PageHeader
        eyebrow="Lặp lại ngắt quãng"
        title="Ôn tập từ vựng"
        description="Đánh giá mức độ ghi nhớ theo 4 cấp độ Again, Hard, Good, Easy để tự động xếp lịch ôn."
      />

      {lastFeedback ? (
        <div
          role="status"
          className="mb-4 rounded-lg border border-border bg-sage-soft px-4 py-2.5 text-sm font-medium text-primary"
        >
          {lastFeedback}
        </div>
      ) : null}

      {datasetStatus !== "ready" ? (
        <DatasetStatusState
          status={datasetStatus}
          error={datasetError}
          onRetry={retryDataset}
        />
      ) : currentItem ? (
        <div className="mx-auto max-w-2xl space-y-5">
          <div className="dashboard-card p-4 sm:p-5">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-semibold">
                Hàng đợi đến hạn: {activeQueue.length} từ còn lại
              </span>
              <span className="text-muted-foreground">
                Đã ôn {completedCount} / {initialTotal}
              </span>
            </div>
            <Progress value={progressPercent} className="h-2" />
          </div>

          <section className="dashboard-card p-6 text-center sm:p-8" aria-label="Từ đang ôn tập">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Badge variant="outline">{currentItem.entry.level ?? "Chưa phân loại"}</Badge>
                <StatusBadge status={currentItem.progress.status} />
              </div>
              <div className="flex items-center gap-1">
                <SpeakButton
                  entry={currentItem.entry}
                  accent={accent}
                  onFeedback={announce}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={
                    currentItem.progress.saved
                      ? `Bỏ ${currentItem.entry.word} khỏi sổ tay`
                      : `Lưu ${currentItem.entry.word} vào sổ tay`
                  }
                  aria-pressed={currentItem.progress.saved}
                  onClick={() => handleToggleSaved(currentItem.entry.id)}
                >
                  <Star
                    className={`size-4 ${currentItem.progress.saved ? "fill-current text-primary" : ""}`}
                    aria-hidden="true"
                  />
                </Button>
              </div>
            </div>

            <h2 className="font-display text-3xl font-bold sm:text-4xl">
              {currentItem.entry.word}
            </h2>
            <p className="mt-2 break-words text-sm text-muted-foreground">
              {currentItem.entry.pronunciation.ipa ? `${currentItem.entry.pronunciation.ipa} · ` : ""}
              {formatPartOfSpeechList(currentItem.entry.partOfSpeech)}
            </p>

            {revealed ? (
              <div className="mt-6 border-t border-border pt-6 text-left">
                <div className="space-y-3">
                  {currentItem.entry.meanings.map((meaning, idx) => (
                    <div key={meaning.id} className="rounded-lg border border-border bg-muted/30 p-3.5">
                      <p className="text-lg font-semibold text-primary">
                        {currentItem.entry.meanings.length > 1 ? `${idx + 1}. ` : ""}
                        {meaning.meaningVi}
                      </p>
                      {meaning.meaningEn ? (
                        <p className="mt-0.5 text-xs text-muted-foreground">{meaning.meaningEn}</p>
                      ) : null}
                      {meaning.examples[0] ? (
                        <>
                          <p className="mt-2 text-sm italic leading-6">
                            “
                            <HighlightedSentence
                              sentence={meaning.examples[0].sentence}
                              highlight={meaning.examples[0].highlight}
                            />
                            ”
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {meaning.examples[0].translation}
                          </p>
                        </>
                      ) : null}
                    </div>
                  ))}
                </div>

                <div className="mt-7 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {RATINGS.map((rating) => {
                    const meta = getReviewRatingMeta(rating);
                    return (
                      <Button
                        key={rating}
                        type="button"
                        variant={rating === "good" || rating === "easy" ? "default" : "outline"}
                        className="h-auto flex-col items-start gap-0.5 px-3 py-2.5 text-left"
                        onClick={() => handleRate(rating)}
                      >
                        <span className="font-display text-sm font-bold">{meta.label}</span>
                        <span className="text-[11px] font-normal opacity-80">
                          {meta.description}
                        </span>
                      </Button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="mt-8">
                <Button type="button" onClick={() => setRevealed(true)}>
                  <Eye className="size-4" aria-hidden="true" /> Hiện nghĩa & đánh giá
                </Button>
              </div>
            )}
          </section>
        </div>
      ) : sessionLogs.length > 0 ? (
        <section className="dashboard-card mx-auto max-w-2xl p-6 text-center sm:p-8">
          <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-sage-soft text-primary">
            <Trophy className="size-7" aria-hidden="true" />
          </span>
          <h2 className="font-display text-2xl font-bold">Hoàn thành lượt ôn tập!</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Bạn đã đánh giá {sessionLogs.length} từ và nhận +{totalEarnedXp} XP.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3 text-left sm:grid-cols-4">
            {RATINGS.map((rating) => {
              const meta = getReviewRatingMeta(rating);
              return (
                <div key={rating} className="rounded-lg border border-border bg-muted/40 p-3">
                  <p className="text-xs text-muted-foreground">{meta.label}</p>
                  <p className="mt-1 font-display text-xl font-bold">{ratingCounts[rating]}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {upcomingWords.length > 0 ? (
              <Button type="button" variant="outline" onClick={startCustomUpcomingReview}>
                <RotateCcw className="size-4" aria-hidden="true" /> Ôn thêm từ sắp đến hạn
              </Button>
            ) : null}
            <Button asChild>
              <Link to="/dashboard">Về Dashboard</Link>
            </Button>
          </div>
        </section>
      ) : (
        <section className="dashboard-card mx-auto max-w-2xl p-8 text-center">
          <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-sage-soft text-primary">
            <CheckCircle2 className="size-7" aria-hidden="true" />
          </span>
          <h2 className="font-display text-xl font-bold">Không còn từ nào đến hạn!</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {upcomingWords.length > 0
              ? `Bạn đã ôn hết các từ đến lịch. Hiện có ${upcomingWords.length} từ đang theo dõi cho các ngày tiếp theo.`
              : "Hãy học thêm từ mới qua Flashcard hoặc Quiz để hệ thống bắt đầu lên lịch ôn tập ngắt quãng."}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {againUpcomingWords.length > 0 ? (
              <Button
                type="button"
                onClick={() => {
                  setQueueIds(againUpcomingWords.map((item) => item.entry.id));
                  setSessionLogs([]);
                  setRevealed(false);
                  setLastFeedback("");
                }}
              >
                <RotateCcw className="size-4" aria-hidden="true" /> Ôn ngay {againUpcomingWords.length} từ đánh dấu Again
              </Button>
            ) : null}
            {upcomingWords.length > 0 ? (
              <Button type="button" variant={againUpcomingWords.length > 0 ? "outline" : "default"} onClick={startCustomUpcomingReview}>
                <Sparkles className="size-4" aria-hidden="true" /> Ôn trước 5 từ đã học
              </Button>
            ) : (
              <Button asChild>
                <Link to="/flashcards">
                  <Layers className="size-4" aria-hidden="true" /> Bắt đầu học Flashcard
                </Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link to="/quiz">Làm bài Quiz</Link>
            </Button>
            <Button asChild variant="ghost">
              <Link to="/vocabulary">Xem danh sách từ</Link>
            </Button>
          </div>
        </section>
      )}
    </AppShell>
  );
}
