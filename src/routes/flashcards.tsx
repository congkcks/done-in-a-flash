import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  Flag,
  Layers,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Star,
  Trophy,
} from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DatasetStatusState,
  HighlightedSentence,
  PageHeader,
  SpeakButton,
} from "@/components/vocabulary/WordShared";
import { useProgressOverview, useRepositories } from "@/features/repositories";
import { getReviewRatingMeta } from "@/features/shared/learning-rules";
import type { ReviewRating } from "@/features/shared/types";
import type { FlashcardCompletionResult } from "@/features/study/study.repository";
import {
  formatPartOfSpeechList,
  formatWordFormType,
} from "@/features/vocabulary/vocabulary.normalizer";

const RATINGS: ReviewRating[] = ["again", "hard", "good", "easy"];

export const Route = createFileRoute("/flashcards")({
  head: () => ({
    meta: [
      { title: "VocabUp — Học Flashcard" },
      {
        name: "description",
        content: "Lật thẻ flashcard hai mặt từ bộ dữ liệu 3.522 từ vựng và đánh giá SRS.",
      },
    ],
  }),
  component: FlashcardsPage,
});

function FlashcardsPage() {
  const { study, vocabulary } = useRepositories();
  const { overview, hydrated, datasetStatus, datasetError, retryDataset } = useProgressOverview();

  const [flipped, setFlipped] = useState(false);
  const [showMoreDetails, setShowMoreDetails] = useState(false);
  const [sessionSize, setSessionSize] = useState<number>(10);
  const [shuffleOnStart, setShuffleOnStart] = useState<boolean>(false);
  const [completion, setCompletion] = useState<FlashcardCompletionResult | null>(null);
  const [notice, setNotice] = useState("");

  const decks = study.getDecks();
  const activeSession = study.getActiveSession();

  useEffect(() => {
    setFlipped(false);
    setShowMoreDetails(false);
  }, [activeSession?.id, activeSession?.currentIndex]);

  function announce(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2800);
  }

  function handleStartDeck(deckId: string) {
    setCompletion(null);
    setFlipped(false);
    study.startFlashcardSession(deckId, {
      size: sessionSize,
      shuffle: shuffleOnStart,
    });
  }

  function handleRateCard(rating: ReviewRating) {
    if (!flipped || !activeSession) return;
    const currentId = activeSession.itemIds[activeSession.currentIndex];
    if (!currentId) return;

    const isLastCard = activeSession.currentIndex >= activeSession.itemIds.length - 1;
    const updated = study.recordCardRating(activeSession.id, currentId, rating);
    setFlipped(false);

    if (updated && isLastCard) {
      const result = study.completeFlashcardSession(updated.id);
      if (result) {
        setCompletion(result);
      }
    }
  }

  function handleCompleteEarly() {
    if (!activeSession) return;
    const result = study.completeFlashcardSession(activeSession.id);
    if (result) {
      setCompletion(result);
    }
  }

  function handleShuffleSession() {
    if (!activeSession) return;
    study.shuffleSessionCards(activeSession.id);
    setFlipped(false);
    announce("Đã xáo trộn thứ tự thẻ trong phiên học.");
  }

  function handleStep(delta: number) {
    if (!activeSession) return;
    study.moveSessionIndex(activeSession.id, activeSession.currentIndex + delta);
    setFlipped(false);
  }

  function handleToggleSaved(wordId: string) {
    const updated = vocabulary.toggleSaved(wordId);
    if (updated) {
      announce(updated.saved ? "Đã lưu vào sổ tay." : "Đã bỏ khỏi sổ tay.");
    }
  }

  function handleRetryUnremembered() {
    if (!completion) return;
    const retryIds = completion.session.reviewAgainIds;
    if (retryIds.length === 0) return;
    setCompletion(null);
    setFlipped(false);
    study.startCustomFlashcardSession(retryIds, `Ôn lại thẻ chưa nhớ (${retryIds.length} từ)`);
  }

  function handleFinishExit() {
    setCompletion(null);
    study.clearActiveSession();
  }

  const currentWordId = activeSession?.itemIds[activeSession.currentIndex];
  const currentItem = currentWordId ? vocabulary.getById(currentWordId) : null;
  const totalCards = activeSession?.itemIds.length ?? 0;
  const completedCards = Math.min(totalCards, activeSession?.completedItemIds.length ?? 0);
  const progressPercent = totalCards > 0 ? Math.round((completedCards / totalCards) * 100) : 0;
  const accent = overview.preferences.accent;

  return (
    <AppShell notice={notice}>
      <PageHeader
        eyebrow="Học chủ động"
        title="Buổi học Flashcard"
        description="Xem mặt trước để tự nhớ nghĩa, sau đó lật thẻ để kiểm tra toàn bộ nghĩa, ví dụ và đánh giá mức độ nhớ."
        actions={
          activeSession && !completion ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={handleShuffleSession}>
                <Shuffle className="size-4" aria-hidden="true" /> Xáo trộn
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={handleCompleteEarly}>
                <Flag className="size-4" aria-hidden="true" /> Kết thúc phiên
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={handleFinishExit}>
                Đổi bộ thẻ
              </Button>
            </div>
          ) : null
        }
      />

      {notice ? (
        <div
          role="status"
          className="mb-4 rounded-lg border border-border bg-sage-soft px-4 py-2.5 text-sm font-medium text-primary"
        >
          {notice}
        </div>
      ) : null}

      {datasetStatus !== "ready" ? (
        <DatasetStatusState
          status={datasetStatus}
          error={datasetError}
          onRetry={retryDataset}
        />
      ) : completion ? (
        <section className="dashboard-card mx-auto max-w-2xl p-6 text-center sm:p-8">
          <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-sage-soft text-primary">
            <Trophy className="size-7" aria-hidden="true" />
          </span>
          <h2 className="font-display text-2xl font-bold">Tổng kết phiên Flashcard</h2>
          <p className="mt-2 text-sm text-muted-foreground">{completion.session.title}</p>

          <div className="mt-6 grid grid-cols-3 gap-3 text-left">
            <div className="rounded-lg border border-border bg-sage-soft/60 p-4">
              <p className="text-xs text-muted-foreground">Đã ghi nhớ</p>
              <p className="mt-1 font-display text-2xl font-bold text-primary">
                {completion.session.rememberedIds.length}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-gold-soft/60 p-4">
              <p className="text-xs text-muted-foreground">Cần ôn lại</p>
              <p className="mt-1 font-display text-2xl font-bold">
                {completion.session.reviewAgainIds.length}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-muted/60 p-4">
              <p className="text-xs text-muted-foreground">XP nhận được</p>
              <p className="mt-1 font-display text-2xl font-bold text-primary">
                +{completion.xpAwarded}
              </p>
            </div>
          </div>

          <p className="mt-4 text-sm text-muted-foreground">
            {completion.session.rememberedIds.length === 0
              ? "Chưa có thẻ nào được đánh giá Hard/Good/Easy trong phiên này nên chưa cộng XP."
              : completion.alreadyClaimed
                ? "Phần thưởng của phiên này đã được cộng trước đó (không cộng trùng)."
                : "Tiến độ SRS và điểm XP đã được lưu vào hồ sơ học tập."}
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {completion.session.reviewAgainIds.length > 0 ? (
              <Button type="button" onClick={handleRetryUnremembered}>
                <RotateCcw className="size-4" aria-hidden="true" /> Học lại{" "}
                {completion.session.reviewAgainIds.length} từ chưa nhớ
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={handleFinishExit}>
              Chọn bộ thẻ khác
            </Button>
            <Button asChild variant="ghost">
              <Link to="/dashboard">Về Dashboard</Link>
            </Button>
          </div>
        </section>
      ) : hydrated && activeSession && currentItem ? (
        <section className="mx-auto max-w-2xl space-y-5" aria-label="Thẻ học hiện tại">
          <div className="dashboard-card p-4 sm:p-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-semibold">{activeSession.title}</span>
              <span className="text-muted-foreground">
                Thẻ {activeSession.currentIndex + 1} / {totalCards} · Đã đánh giá {completedCards}/
                {totalCards}
              </span>
            </div>
            <Progress value={progressPercent} className="h-2" />
          </div>

          <div
            role="button"
            tabIndex={0}
            aria-label={flipped ? "Lật lại mặt trước" : "Lật thẻ để xem nghĩa và ví dụ"}
            onClick={() => setFlipped((prev) => !prev)}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                setFlipped((prev) => !prev);
              }
            }}
            className="dashboard-card cursor-pointer p-6 text-center transition-colors hover:border-primary/50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring sm:p-10"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <Badge variant="outline">{currentItem.entry.level ?? "Chưa phân loại"}</Badge>
              <span className="text-xs font-medium text-muted-foreground">
                {flipped ? "Mặt sau · Nghĩa & Ví dụ" : "Mặt trước · Nhấn để lật"}
              </span>
              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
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

            {flipped ? (
              <div
                className="mt-6 space-y-4 border-t border-border pt-6 text-left"
                onClick={(e) => e.stopPropagation()}
              >
                {currentItem.entry.meanings.map((meaning, idx) => (
                  <div key={meaning.id} className="rounded-lg border border-border bg-muted/30 p-3.5">
                    <p className="text-base font-semibold text-primary">
                      {currentItem.entry.meanings.length > 1 ? `${idx + 1}. ` : ""}
                      {meaning.meaningVi}
                    </p>
                    {meaning.meaningEn ? (
                      <p className="mt-1 text-xs text-muted-foreground">{meaning.meaningEn}</p>
                    ) : null}
                    {meaning.examples.map((ex, exIdx) => (
                      <div key={`${meaning.id}-ex-${exIdx}`} className="mt-2 flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm italic leading-6">
                            “
                            <HighlightedSentence
                              sentence={ex.sentence}
                              highlight={ex.highlight}
                            />
                            ”
                          </p>
                          <p className="text-xs text-muted-foreground">{ex.translation}</p>
                        </div>
                        <SpeakButton sentence={ex.sentence} accent={accent} onFeedback={announce} />
                      </div>
                    ))}
                  </div>
                ))}

                {currentItem.entry.wordForms.length > 0 ||
                currentItem.entry.collocations.length > 0 ? (
                  <div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="px-2 text-xs"
                      onClick={() => setShowMoreDetails((prev) => !prev)}
                    >
                      {showMoreDetails ? (
                        <>
                          <ChevronUp className="size-3.5" aria-hidden="true" /> Ẩn biến thể & cụm từ
                        </>
                      ) : (
                        <>
                          <ChevronDown className="size-3.5" aria-hidden="true" /> Xem biến thể từ &
                          collocations
                        </>
                      )}
                    </Button>
                    {showMoreDetails ? (
                      <div className="mt-2 space-y-2 rounded-lg border border-border p-3 text-xs">
                        {currentItem.entry.wordForms.length > 0 ? (
                          <p>
                            <strong>Word forms:</strong>{" "}
                            {currentItem.entry.wordForms
                              .map((wf) => `${wf.form} (${formatWordFormType(wf.type)})`)
                              .join(" · ")}
                          </p>
                        ) : null}
                        {currentItem.entry.collocations.length > 0 ? (
                          <p>
                            <strong>Collocations:</strong>{" "}
                            {currentItem.entry.collocations.join(" · ")}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="mt-8 inline-flex items-center gap-2 rounded-full bg-muted px-4 py-2 text-xs font-medium text-muted-foreground">
                <Eye className="size-3.5" aria-hidden="true" />
                Nhấn vào thẻ hoặc phím Space để lật xem nghĩa
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={activeSession.currentIndex === 0}
                onClick={() => handleStep(-1)}
              >
                <ChevronLeft className="size-4" aria-hidden="true" /> Thẻ trước
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={activeSession.currentIndex >= totalCards - 1}
                onClick={() => handleStep(1)}
              >
                Thẻ sau <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="flex flex-col items-end gap-1.5 flex-1 sm:flex-none">
              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
                {RATINGS.map((rating) => {
                  const meta = getReviewRatingMeta(rating);
                  return (
                    <Button
                      key={rating}
                      type="button"
                      size="sm"
                      disabled={!flipped}
                      title={!flipped ? "Lật thẻ để xem đáp án trước khi đánh giá" : undefined}
                      variant={rating === "good" || rating === "easy" ? "default" : "outline"}
                      onClick={() => handleRateCard(rating)}
                    >
                      {meta.label}
                    </Button>
                  );
                })}
              </div>
              {!flipped ? (
                <span className="text-[11px] text-muted-foreground">
                  Lật thẻ để mở khóa đánh giá Again / Hard / Good / Easy
                </span>
              ) : null}
            </div>
          </div>
        </section>
      ) : (
        <div className="space-y-5">
          <section
            className="dashboard-card flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5"
            aria-label="Tùy chọn phiên Flashcard"
          >
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="fc-session-size" className="text-sm font-medium">
                Số thẻ mỗi phiên:
              </label>
              <Select
                value={String(sessionSize)}
                onValueChange={(val) => setSessionSize(Number(val))}
              >
                <SelectTrigger id="fc-session-size" className="w-[130px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10 thẻ</SelectItem>
                  <SelectItem value="15">15 thẻ</SelectItem>
                  <SelectItem value="20">20 thẻ</SelectItem>
                  <SelectItem value="30">30 thẻ</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button
              type="button"
              size="sm"
              variant={shuffleOnStart ? "default" : "outline"}
              aria-pressed={shuffleOnStart}
              onClick={() => setShuffleOnStart((prev) => !prev)}
            >
              <Shuffle className="size-4" aria-hidden="true" />
              {shuffleOnStart ? "Đang bật chọn ngẫu nhiên" : "Chọn theo thứ tự"}
            </Button>
          </section>

          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Chọn bộ thẻ flashcard">
            {decks.map((deck) => (
              <div key={deck.id} className="dashboard-card flex flex-col justify-between p-5 sm:p-6">
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <Badge variant="outline">{deck.level === "all" ? "Tổng hợp" : deck.level}</Badge>
                    <span className="flex size-9 items-center justify-center rounded-lg bg-sage-soft text-primary">
                      <Layers className="size-4" aria-hidden="true" />
                    </span>
                  </div>
                  <h2 className="font-display text-lg font-bold">{deck.title}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{deck.subtitle}</p>
                </div>
                <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
                    {deck.totalAvailable.toLocaleString("vi-VN")} từ khả dụng
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    disabled={deck.totalAvailable === 0}
                    onClick={() => handleStartDeck(deck.id)}
                  >
                    <Play className="size-4 fill-current" aria-hidden="true" /> Bắt đầu học
                  </Button>
                </div>
              </div>
            ))}
          </section>
        </div>
      )}
    </AppShell>
  );
}
