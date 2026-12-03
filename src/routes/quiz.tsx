import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  Check,
  ClipboardCheck,
  Layers,
  Loader2,
  Play,
  RotateCcw,
  SkipForward,
  Trophy,
  X,
} from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DatasetStatusState, PageHeader, SpeakButton } from "@/components/vocabulary/WordShared";
import type { GeneratedQuiz, QuizSource, SubmitQuizParams } from "@/features/quiz/quiz.repository";
import { useProgressOverview, useRepositories } from "@/features/repositories";
import { formatShortDateVi } from "@/features/shared/date";
import { isSpeechSupported } from "@/features/shared/speech";
import type {
  QuizAnswerRecord,
  QuizAttempt,
  QuizQuestion,
  QuizQuestionKind,
} from "@/features/shared/types";
import { normalizeEnglish } from "@/features/vocabulary/vocabulary.normalizer";

const QUESTION_TYPE_LABELS: Record<QuizQuestion["kind"], string> = {
  "multiple-choice": "Anh → Việt",
  "vi-to-en": "Việt → Anh",
  "en-definition": "Định nghĩa tiếng Anh",
  "fill-blank": "Điền khuyết",
  "context-choice": "Chọn từ theo ngữ cảnh",
  listening: "Nghe phát âm",
  synonym: "Từ đồng nghĩa",
  antonym: "Từ trái nghĩa",
  "word-form": "Biến thể từ (Word form)",
  matching: "Ghép từ - nghĩa",
};

type QuizUiSource = QuizSource | "adaptive";

export const Route = createFileRoute("/quiz")({
  validateSearch: (search: Record<string, unknown>): { source?: QuizUiSource } => {
    const raw = search["source"];
    if (typeof raw === "string") {
      return { source: raw as QuizUiSource };
    }
    return {};
  },
  head: () => ({
    meta: [
      { title: "VocabUp — Kiểm tra Quiz" },
      {
        name: "description",
        content: "Kiểm tra từ vựng với nhiều dạng câu hỏi sinh tự động từ bộ 3.522 từ vựng.",
      },
    ],
  }),
  component: QuizPage,
});

function formatDuration(ms: number): string {
  const totalSec = Math.max(1, Math.round(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return min > 0 ? `${min}p ${sec}s` : `${sec}s`;
}

function QuizPage() {
  const searchParams = Route.useSearch();
  const navigate = useNavigate();
  const { quiz, study, personalization } = useRepositories();
  const { overview, datasetStatus, datasetError, retryDataset } = useProgressOverview();

  const [selectedSource, setSelectedSource] = useState<QuizUiSource>(
    searchParams.source ?? "all",
  );
  const [adaptationNote, setAdaptationNote] = useState<string>("");
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [selectedMode, setSelectedMode] = useState<QuizQuestionKind | "mix">("mix");
  const [seed, setSeed] = useState<number>(20261127);

  const [activeQuiz, setActiveQuiz] = useState<GeneratedQuiz | null>(null);
  const [activeQuizType, setActiveQuizType] = useState<string>("mix");
  const [submissionId, setSubmissionId] = useState<string>("");
  const [startedAtMs, setStartedAtMs] = useState<number>(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswerRecord[]>([]);
  const [completedAttempt, setCompletedAttempt] = useState<QuizAttempt | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pendingSubmission, setPendingSubmission] = useState<SubmitQuizParams | null>(null);
  const submittedGuardRef = useRef(false);

  // Per-question input state
  const [selectedOption, setSelectedOption] = useState<string>("");
  const [fillText, setFillText] = useState<string>("");
  const [activeMatchWord, setActiveMatchWord] = useState<string | null>(null);
  const [matchedPairs, setMatchedPairs] = useState<Record<string, string>>({});
  const [questionFeedback, setQuestionFeedback] = useState<QuizAnswerRecord | null>(null);
  const [notice, setNotice] = useState("");
  const [speechAvailable, setSpeechAvailable] = useState(false);

  useEffect(() => {
    setSpeechAvailable(isSpeechSupported());
  }, []);

  useEffect(() => {
    if (searchParams.source) {
      setSelectedSource(searchParams.source);
    }
  }, [searchParams.source]);

  const pastAttempts = quiz.getAttempts();
  const currentQuestion = activeQuiz?.questions[currentIndex];

  // Rotate right column meanings for matching question so they aren't trivially aligned.
  const matchingMeanings = useMemo(() => {
    if (!currentQuestion || currentQuestion.kind !== "matching") return [];
    const meanings = currentQuestion.pairs.map((p) => p.meaning);
    if (meanings.length <= 1) return meanings;
    return [...meanings.slice(1), meanings[0]!];
  }, [currentQuestion]);

  function resetQuestionInputs() {
    setSelectedOption("");
    setFillText("");
    setActiveMatchWord(null);
    setMatchedPairs({});
    setQuestionFeedback(null);
  }

  function startQuiz(
    customSeed = seed,
    overrides?: { source?: QuizUiSource; wordIds?: string[]; count?: number },
  ) {
    const src = overrides?.source ?? selectedSource;
    const cnt = overrides?.count ?? questionCount;
    const kinds =
      selectedMode === "mix"
        ? undefined
        : [selectedMode];

    let generated: GeneratedQuiz;
    if (src === "adaptive" && !overrides?.wordIds) {
      const adaptive = personalization.generateAdaptiveQuiz({
        count: cnt,
        seed: customSeed,
      });
      generated = {
        ...adaptive.quiz,
        title: `Quiz thích ứng · ${adaptive.plan.targetDifficulty}`,
      };
      setAdaptationNote(adaptive.plan.adaptationReason);
    } else {
      setAdaptationNote("");
      generated = quiz.generateQuiz({
        source: src === "adaptive" ? "all" : src,
        ...(overrides?.wordIds ? { wordIds: overrides.wordIds } : {}),
        ...(kinds ? { kinds } : {}),
        includeListening: speechAvailable,
        count: cnt,
        seed: customSeed,
      });
    }
    submittedGuardRef.current = false;
    setActiveQuizType(src === "adaptive" && !overrides?.wordIds ? "adaptive" : selectedMode);
    setSubmissionId(`quiz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    setStartedAtMs(Date.now());
    setActiveQuiz(generated);
    setCurrentIndex(0);
    setAnswers([]);
    setCompletedAttempt(null);
    setSaveState("idle");
    setSaveError(null);
    setPendingSubmission(null);
    resetQuestionInputs();
  }

  function handlePairMeaning(meaning: string) {
    if (!activeMatchWord || questionFeedback) return;
    setMatchedPairs((prev) => {
      const next = { ...prev };
      for (const [w, m] of Object.entries(next)) {
        if (m === meaning) {
          delete next[w];
        }
      }
      next[activeMatchWord] = meaning;
      return next;
    });
    setActiveMatchWord(null);
  }

  function isChoiceQuestion(
    q: QuizQuestion,
  ): q is Extract<
    QuizQuestion,
    {
      kind:
        | "multiple-choice"
        | "vi-to-en"
        | "en-definition"
        | "context-choice"
        | "listening"
        | "synonym"
        | "antonym"
        | "word-form";
    }
  > {
    return q.kind !== "fill-blank" && q.kind !== "matching";
  }

  function submitCurrentAnswer() {
    if (!currentQuestion || questionFeedback) return;

    let record: QuizAnswerRecord;

    if (isChoiceQuestion(currentQuestion)) {
      if (!selectedOption) return;
      record = {
        questionId: currentQuestion.id,
        wordId: currentQuestion.wordId,
        vocabularyId: currentQuestion.vocabularyId,
        ...(currentQuestion.meaningId ? { meaningId: currentQuestion.meaningId } : {}),
        kind: currentQuestion.kind,
        prompt: currentQuestion.prompt,
        userAnswer: selectedOption,
        correctAnswer: currentQuestion.correctAnswer,
        explanation: currentQuestion.explanation,
        isCorrect: selectedOption === currentQuestion.correctAnswer,
      };
    } else if (currentQuestion.kind === "fill-blank") {
      const normalized = normalizeEnglish(fillText);
      if (!normalized) return;
      record = {
        questionId: currentQuestion.id,
        wordId: currentQuestion.wordId,
        vocabularyId: currentQuestion.vocabularyId,
        ...(currentQuestion.meaningId ? { meaningId: currentQuestion.meaningId } : {}),
        kind: currentQuestion.kind,
        prompt: `${currentQuestion.prompt} (${currentQuestion.sentence})`,
        userAnswer: fillText.trim(),
        correctAnswer: currentQuestion.correctAnswer,
        explanation: currentQuestion.explanation,
        isCorrect: currentQuestion.acceptedAnswers.includes(normalized),
      };
    } else {
      const allMatched = currentQuestion.pairs.every(
        (pair) => matchedPairs[pair.word] === pair.meaning,
      );
      const userAnswer = currentQuestion.pairs
        .map((pair) => `${pair.word} → ${matchedPairs[pair.word] ?? "?"}`)
        .join(" · ");
      record = {
        questionId: currentQuestion.id,
        wordId: currentQuestion.wordId,
        vocabularyId: currentQuestion.vocabularyId,
        kind: currentQuestion.kind,
        prompt: currentQuestion.prompt,
        userAnswer,
        correctAnswer: currentQuestion.correctAnswer,
        explanation: currentQuestion.explanation,
        isCorrect: allMatched,
      };
    }

    setQuestionFeedback(record);
    setAnswers((prev) => [...prev, record]);
  }

  function skipCurrentQuestion() {
    if (!currentQuestion || questionFeedback) return;
    const record: QuizAnswerRecord = {
      questionId: currentQuestion.id,
      wordId: currentQuestion.wordId,
      vocabularyId: currentQuestion.vocabularyId,
      ...(currentQuestion.meaningId ? { meaningId: currentQuestion.meaningId } : {}),
      kind: currentQuestion.kind,
      prompt: currentQuestion.prompt,
      userAnswer: "(Bỏ qua)",
      correctAnswer: currentQuestion.correctAnswer,
      explanation: currentQuestion.explanation,
      isCorrect: false,
      skipped: true,
    };
    setQuestionFeedback(record);
    setAnswers((prev) => [...prev, record]);
  }

  async function persistQuizSubmission(params: SubmitQuizParams) {
    setSaveState("saving");
    setSaveError(null);
    const result = await quiz.submitQuizAttemptWithSync(params);
    setCompletedAttempt(result.attempt);
    if (result.ok) {
      setSaveState("saved");
      setSaveError(null);
      setPendingSubmission(null);
    } else {
      setSaveState("error");
      setSaveError(result.error ?? "Không thể lưu kết quả Quiz lên máy chủ.");
      setPendingSubmission(params);
    }
  }

  async function handleNextQuestion() {
    if (!activeQuiz) return;
    if (currentIndex + 1 < activeQuiz.questions.length) {
      setCurrentIndex((i) => i + 1);
      resetQuestionInputs();
      return;
    }

    if (submittedGuardRef.current) return;
    submittedGuardRef.current = true;

    const params: SubmitQuizParams = {
      submissionId,
      quizType: activeQuizType,
      title: activeQuiz.title,
      seed: activeQuiz.seed,
      durationMs: Math.max(1000, Date.now() - startedAtMs),
      answers,
    };

    setActiveQuiz(null);
    setPendingSubmission(params);
    await persistQuizSubmission(params);
  }

  const canSubmit = (() => {
    if (!currentQuestion || questionFeedback) return false;
    if (isChoiceQuestion(currentQuestion)) {
      return selectedOption.length > 0;
    }
    if (currentQuestion.kind === "fill-blank") {
      return fillText.trim().length > 0;
    }
    return currentQuestion.pairs.every((pair) => Boolean(matchedPairs[pair.word]));
  })();

  const wrongAnswers =
    completedAttempt?.answers.filter((a) => !a.isCorrect) ?? [];
  const incorrectWordIds = [...new Set(wrongAnswers.map((a) => a.vocabularyId))];

  return (
    <AppShell notice={notice}>
      <PageHeader
        eyebrow="Kiểm tra kiến thức"
        title="Quiz luyện từ vựng"
        description="Câu hỏi trắc nghiệm, điền khuyết, ghép cặp, đồng/trái nghĩa và word form từ dữ liệu thật."
      />

      {datasetStatus !== "ready" ? (
        <DatasetStatusState
          status={datasetStatus}
          error={datasetError}
          onRetry={retryDataset}
        />
      ) : saveState === "saving" && !completedAttempt ? (
        <section className="mx-auto max-w-2xl">
          <div className="dashboard-card p-8 text-center" role="status">
            <Loader2 className="mx-auto mb-3 size-8 animate-spin text-primary" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold">Đang lưu kết quả Quiz...</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Hệ thống đang xác nhận lịch sử làm bài và điểm XP với máy chủ.
            </p>
          </div>
        </section>
      ) : completedAttempt ? (
        <section className="mx-auto max-w-2xl space-y-6">
          {saveState === "error" ? (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5 text-destructive">
                <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Chưa thể lưu kết quả Quiz lên máy chủ</p>
                  <p className="mt-0.5 text-xs text-foreground/85">
                    {saveError ?? "Lỗi kết nối máy chủ."} Kết quả bài làm của bạn vẫn được giữ
                    trên màn hình và XP chưa được cộng để tránh sai lệch.
                  </p>
                </div>
              </div>
              {pendingSubmission ? (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="shrink-0"
                  onClick={() => void persistQuizSubmission(pendingSubmission)}
                >
                  <RotateCcw className="size-4" aria-hidden="true" /> Thử lưu lại
                </Button>
              ) : null}
            </div>
          ) : null}

          <div className="dashboard-card p-6 text-center sm:p-8">
            <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-sage-soft text-primary">
              <Trophy className="size-7" aria-hidden="true" />
            </span>
            <h2 className="font-display text-2xl font-bold">Kết quả bài Quiz</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {completedAttempt.title} · Thời gian {formatDuration(completedAttempt.durationMs)}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3 text-left sm:grid-cols-4">
              <div className="rounded-lg border border-border bg-sage-soft/60 p-4">
                <p className="text-xs text-muted-foreground">Số câu đúng</p>
                <p className="mt-1 font-display text-2xl font-bold text-primary">
                  {completedAttempt.score}/{completedAttempt.totalQuestions}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-muted/40 p-4">
                <p className="text-xs text-muted-foreground">Sai / Bỏ qua</p>
                <p className="mt-1 font-display text-2xl font-bold">
                  {completedAttempt.incorrectCount}/{completedAttempt.skippedCount}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-gold-soft/60 p-4">
                <p className="text-xs text-muted-foreground">Độ chính xác</p>
                <p className="mt-1 font-display text-2xl font-bold">
                  {completedAttempt.accuracyPercent}%
                </p>
              </div>
              <div className="rounded-lg border border-border bg-muted/60 p-4">
                <p className="text-xs text-muted-foreground">XP thưởng</p>
                {saveState === "error" ? (
                  <p className="mt-1 font-display text-lg font-bold text-destructive">
                    Chưa lưu (+{completedAttempt.xpEarned})
                  </p>
                ) : saveState === "saving" ? (
                  <p className="mt-1 font-display text-lg font-bold text-muted-foreground">
                    Đang lưu...
                  </p>
                ) : (
                  <p className="mt-1 font-display text-2xl font-bold text-primary">
                    +{completedAttempt.xpEarned}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {incorrectWordIds.length > 0 ? (
                <>
                  <Button
                    type="button"
                    onClick={() =>
                      startQuiz(seed + 10, {
                        source: "custom",
                        wordIds: incorrectWordIds,
                        count: Math.max(4, Math.min(10, incorrectWordIds.length)),
                      })
                    }
                  >
                    <RotateCcw className="size-4" aria-hidden="true" /> Ôn lại {incorrectWordIds.length}{" "}
                    từ chưa đúng
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      study.startCustomFlashcardSession(
                        incorrectWordIds,
                        `Ôn Flashcard từ sai (${incorrectWordIds.length} từ)`,
                      );
                      void navigate({ to: "/flashcards" });
                    }}
                  >
                    <Layers className="size-4" aria-hidden="true" /> Học Flashcard từ sai
                  </Button>
                </>
              ) : null}
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  const nextSeed = seed + 1;
                  setSeed(nextSeed);
                  startQuiz(nextSeed);
                }}
              >
                Tạo bộ câu hỏi mới
              </Button>
              <Button asChild variant="ghost">
                <Link to="/statistics">Xem thống kê</Link>
              </Button>
            </div>
          </div>

          <div className="dashboard-card p-5 sm:p-6">
            <h3 className="font-display text-lg font-bold">
              Chi tiết đáp án & Giải thích ({completedAttempt.answers.length} câu)
            </h3>
            <div className="mt-4 space-y-3">
              {completedAttempt.answers.map((ans) => (
                <div
                  key={ans.questionId}
                  className={`rounded-lg border p-4 ${
                    ans.isCorrect
                      ? "border-border bg-sage-soft/40"
                      : "border-destructive/30 bg-destructive/5"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="outline">{QUESTION_TYPE_LABELS[ans.kind]}</Badge>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-semibold ${
                          ans.isCorrect ? "text-primary" : "text-destructive"
                        }`}
                      >
                        {ans.isCorrect ? "Chính xác" : ans.skipped ? "Đã bỏ qua" : "Chưa đúng"}
                      </span>
                      <Link
                        to="/vocabulary/$wordId"
                        params={{ wordId: ans.vocabularyId }}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Xem từ →
                      </Link>
                    </div>
                  </div>
                  <p className="mt-2 text-sm font-medium">{ans.prompt}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Bạn chọn: <strong className="text-foreground">{ans.userAnswer}</strong>
                  </p>
                  {!ans.isCorrect ? (
                    <p className="mt-1 text-xs text-primary">
                      Đáp án đúng: <strong>{ans.correctAnswer}</strong>
                    </p>
                  ) : null}
                  {ans.explanation ? (
                    <p className="mt-1.5 text-xs text-muted-foreground">{ans.explanation}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : activeQuiz && currentQuestion ? (
        <section className="mx-auto max-w-2xl space-y-5" aria-label="Câu hỏi Quiz">
          <div className="dashboard-card p-4 sm:p-5">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-semibold">{activeQuiz.title}</span>
              <span className="text-muted-foreground">
                Câu {currentIndex + 1} / {activeQuiz.questions.length}
              </span>
            </div>
            {adaptationNote ? (
              <p className="mb-2 text-xs text-primary">{adaptationNote}</p>
            ) : null}
            <Progress
              value={((currentIndex + 1) / activeQuiz.questions.length) * 100}
              className="h-2"
            />
          </div>

          <div className="dashboard-card p-6 sm:p-8">
            <div className="mb-4 flex items-center justify-between">
              <Badge variant="secondary">{QUESTION_TYPE_LABELS[currentQuestion.kind]}</Badge>
              <Badge variant="outline">{currentQuestion.level ?? "Mở rộng"}</Badge>
            </div>

            <h2 className="font-display text-xl font-bold">{currentQuestion.prompt}</h2>

            {currentQuestion.kind === "listening" ? (
              <div className="mt-4 space-y-4">
                <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/40 p-4">
                  <SpeakButton
                    word={currentQuestion.spokenText}
                    accent={overview.preferences.accent}
                    variant="outline"
                    size="default"
                    label="Nghe từ vựng"
                    onFeedback={setNotice}
                  />
                  {currentQuestion.hint ? (
                    <span className="text-xs text-muted-foreground">
                      Gợi ý từ loại: {currentQuestion.hint}
                    </span>
                  ) : null}
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {currentQuestion.options.map((option) => (
                    <Button
                      key={option}
                      type="button"
                      variant={selectedOption === option ? "default" : "outline"}
                      disabled={Boolean(questionFeedback)}
                      className="h-auto justify-start px-4 py-3 text-left whitespace-normal"
                      onClick={() => setSelectedOption(option)}
                    >
                      {option}
                    </Button>
                  ))}
                </div>
              </div>
            ) : currentQuestion.kind === "context-choice" ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-lg border border-border bg-muted/40 p-4">
                  <p className="text-base font-medium">“{currentQuestion.sentenceWithBlank}”</p>
                  {questionFeedback ? (
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      Bản dịch: {currentQuestion.translation}
                    </p>
                  ) : null}
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {currentQuestion.options.map((option) => (
                    <Button
                      key={option}
                      type="button"
                      variant={selectedOption === option ? "default" : "outline"}
                      disabled={Boolean(questionFeedback)}
                      className="h-auto justify-start px-4 py-3 text-left whitespace-normal"
                      onClick={() => setSelectedOption(option)}
                    >
                      {option}
                    </Button>
                  ))}
                </div>
              </div>
            ) : currentQuestion.kind === "fill-blank" ? (
              <div className="mt-5 space-y-3">
                <div className="rounded-lg border border-border bg-muted/40 p-4">
                  <p className="text-base font-medium">“{currentQuestion.sentence}”</p>
                  {questionFeedback ? (
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      Bản dịch: {currentQuestion.translation}
                    </p>
                  ) : null}
                </div>
                <Input
                  value={fillText}
                  disabled={Boolean(questionFeedback)}
                  onChange={(e) => setFillText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && canSubmit) {
                      e.preventDefault();
                      submitCurrentAnswer();
                    }
                  }}
                  placeholder="Nhập từ tiếng Anh còn thiếu..."
                  aria-label="Điền từ còn thiếu"
                />
              </div>
            ) : currentQuestion.kind === "matching" ? (
              <div className="mt-5 space-y-4">
                <p className="text-xs text-muted-foreground">
                  Bước 1: Chọn một từ bên trái · Bước 2: Chọn nghĩa tương ứng bên phải.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    {currentQuestion.pairs.map((pair) => {
                      const pairedMeaning = matchedPairs[pair.word];
                      const isSelected = activeMatchWord === pair.word;
                      return (
                        <Button
                          key={pair.id}
                          type="button"
                          variant={isSelected ? "default" : pairedMeaning ? "secondary" : "outline"}
                          disabled={Boolean(questionFeedback)}
                          className="h-auto w-full justify-between px-3 py-2.5 text-left"
                          onClick={() => setActiveMatchWord(pair.word)}
                        >
                          <span className="font-semibold">{pair.word}</span>
                          {pairedMeaning ? (
                            <span className="ml-2 truncate text-xs opacity-80">
                              → {pairedMeaning}
                            </span>
                          ) : null}
                        </Button>
                      );
                    })}
                  </div>
                  <div className="space-y-2">
                    {matchingMeanings.map((meaning) => {
                      const isPaired = Object.values(matchedPairs).includes(meaning);
                      return (
                        <Button
                          key={meaning}
                          type="button"
                          variant={isPaired ? "secondary" : "outline"}
                          disabled={Boolean(questionFeedback) || !activeMatchWord}
                          className="h-auto w-full justify-start px-3 py-2.5 text-left whitespace-normal"
                          onClick={() => handlePairMeaning(meaning)}
                        >
                          {meaning}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                {"hint" in currentQuestion && currentQuestion.hint ? (
                  <p className="text-sm text-muted-foreground">{currentQuestion.hint}</p>
                ) : null}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {currentQuestion.options.map((option) => (
                    <Button
                      key={option}
                      type="button"
                      variant={selectedOption === option ? "default" : "outline"}
                      disabled={Boolean(questionFeedback)}
                      className="h-auto justify-start px-4 py-3 text-left whitespace-normal"
                      onClick={() => setSelectedOption(option)}
                    >
                      {option}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {questionFeedback ? (
              <div
                role="status"
                className={`mt-5 flex items-start gap-3 rounded-lg border p-4 ${
                  questionFeedback.isCorrect
                    ? "border-primary/30 bg-sage-soft text-primary"
                    : "border-destructive/30 bg-destructive/10 text-destructive"
                }`}
              >
                {questionFeedback.isCorrect ? (
                  <Check className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                ) : (
                  <X className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                )}
                <div className="text-sm">
                  <p className="font-semibold">
                    {questionFeedback.isCorrect
                      ? "Chính xác!"
                      : questionFeedback.skipped
                        ? "Đã bỏ qua câu này."
                        : "Chưa chính xác."}
                  </p>
                  {!questionFeedback.isCorrect ? (
                    <p className="mt-1">
                      Đáp án đúng: <strong>{questionFeedback.correctAnswer}</strong>
                    </p>
                  ) : null}
                  {questionFeedback.explanation ? (
                    <p className="mt-1 text-xs opacity-90">{questionFeedback.explanation}</p>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="mt-6 flex flex-wrap justify-between gap-2">
              {!questionFeedback ? (
                <>
                  <Button type="button" variant="ghost" onClick={skipCurrentQuestion}>
                    <SkipForward className="size-4" aria-hidden="true" /> Bỏ qua
                  </Button>
                  <Button type="button" disabled={!canSubmit} onClick={submitCurrentAnswer}>
                    Kiểm tra đáp án
                  </Button>
                </>
              ) : (
                <Button type="button" className="ml-auto" onClick={() => void handleNextQuestion()}>
                  {currentIndex + 1 < activeQuiz.questions.length ? "Câu tiếp theo" : "Xem kết quả"}
                </Button>
              )}
            </div>
          </div>
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          <section className="dashboard-card p-6" aria-label="Thiết lập bài Quiz">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-lg bg-sage-soft text-primary">
                <ClipboardCheck className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-lg font-bold">Bắt đầu lượt kiểm tra</h2>
                <p className="text-xs text-muted-foreground">
                  Sinh câu hỏi tự động từ 3.522 từ vựng thật và lưu lịch sử điểm số.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium">Nguồn từ vựng</label>
                <Select
                  value={selectedSource}
                  onValueChange={(value) => setSelectedSource(value as QuizUiSource)}
                >
                  <SelectTrigger aria-label="Chọn cấp độ Quiz">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="adaptive">Quiz thích ứng cá nhân hóa</SelectItem>
                    <SelectItem value="all">Tổng hợp toàn bộ (3.522 từ)</SelectItem>
                    <SelectItem value="A1">Cấp độ A1</SelectItem>
                    <SelectItem value="A2">Cấp độ A2</SelectItem>
                    <SelectItem value="B1">Cấp độ B1</SelectItem>
                    <SelectItem value="TOEIC">Bộ sưu tập TOEIC (981 từ)</SelectItem>
                    <SelectItem value="saved">
                      Từ đã lưu trong sổ tay ({overview.wordCounts.saved})
                    </SelectItem>
                    <SelectItem value="incorrect">Từ thường trả lời sai</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">Dạng câu hỏi</label>
                <Select
                  value={selectedMode}
                  onValueChange={(value) => setSelectedMode(value as QuizQuestionKind | "mix")}
                >
                  <SelectTrigger aria-label="Chọn dạng câu hỏi Quiz">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mix">Tổng hợp đa dạng câu hỏi</SelectItem>
                    <SelectItem value="multiple-choice">Anh → Việt</SelectItem>
                    <SelectItem value="vi-to-en">Việt → Anh</SelectItem>
                    <SelectItem value="en-definition">Định nghĩa tiếng Anh</SelectItem>
                    <SelectItem value="fill-blank">Điền khuyết theo ví dụ</SelectItem>
                    <SelectItem value="context-choice">Chọn từ theo ngữ cảnh</SelectItem>
                    <SelectItem value="synonym">Từ đồng nghĩa</SelectItem>
                    <SelectItem value="antonym">Từ trái nghĩa</SelectItem>
                    <SelectItem value="word-form">Biến thể từ (Word form)</SelectItem>
                    <SelectItem value="matching">Ghép từ - nghĩa</SelectItem>
                    <SelectItem value="listening" disabled={!speechAvailable}>
                      Nghe phát âm {speechAvailable ? "" : "(Trình duyệt không hỗ trợ)"}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">Số lượng câu hỏi</label>
                <Select
                  value={String(questionCount)}
                  onValueChange={(value) => setQuestionCount(Number(value))}
                >
                  <SelectTrigger aria-label="Số câu hỏi">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="5">5 câu hỏi (Nhanh)</SelectItem>
                    <SelectItem value="8">8 câu hỏi (Tiêu chuẩn)</SelectItem>
                    <SelectItem value="10">10 câu hỏi (Đầy đủ)</SelectItem>
                    <SelectItem value="15">15 câu hỏi (Chuyên sâu)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <Button type="button" className="w-full" onClick={() => startQuiz(seed)}>
                <Play className="size-4 fill-current" aria-hidden="true" /> Bắt đầu làm Quiz
              </Button>
            </div>
          </section>

          <section className="dashboard-card p-6" aria-label="Lịch sử Quiz gần đây">
            <h2 className="font-display text-lg font-bold">Lịch sử làm Quiz</h2>
            {pastAttempts.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Bạn chưa hoàn thành bài Quiz nào. Hãy bắt đầu bài kiểm tra đầu tiên!
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {pastAttempts.slice(0, 6).map((attempt) => (
                  <div
                    key={attempt.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border p-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{attempt.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatShortDateVi(attempt.completedAt)} · {attempt.accuracyPercent}% · +
                        {attempt.xpEarned} XP
                      </p>
                    </div>
                    <Badge variant="secondary">
                      {attempt.score}/{attempt.totalQuestions}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
