import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Award, CheckCircle2, Play, RotateCcw } from "lucide-react";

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
import { DatasetStatusState, PageHeader } from "@/components/vocabulary/WordShared";
import type {
  PlacementAnswerEntry,
  PlacementQuestionItem,
  PlacementTestResult,
} from "@/features/personalization/personalization.types";
import {
  evaluatePlacementTest,
  generatePlacementQuestionBank,
  PLACEMENT_DISCLAIMER,
  selectNextPlacementQuestion,
  suggestTargetLevel,
} from "@/features/personalization/placement-test.engine";
import { useProgressOverview, useRepositories } from "@/features/repositories";
import { formatShortDateVi } from "@/features/shared/date";
import type { LearningLevel } from "@/features/shared/types";

const TOTAL_PLACEMENT_QUESTIONS = 9;

export const Route = createFileRoute("/placement-test")({
  head: () => ({
    meta: [
      { title: "VocabUp — Kiểm tra trình độ đầu vào" },
      { name: "description", content: "Đánh giá nhanh vốn từ vựng A1–B1 để đề xuất lộ trình phù hợp." },
    ],
  }),
  component: PlacementTestPage,
});

function PlacementTestPage() {
  const navigate = useNavigate();
  const { quiz, vocabulary, personalization } = useRepositories();
  const { datasetStatus, datasetError, retryDataset } = useProgressOverview();

  const [seed, setSeed] = useState(20261130);
  const [started, setStarted] = useState(false);
  const [answered, setAnswered] = useState<PlacementAnswerEntry[]>([]);
  const [selectedOption, setSelectedOption] = useState("");
  const [result, setResult] = useState<PlacementTestResult | null>(null);
  const [chosenTargetLevel, setChosenTargetLevel] = useState<LearningLevel>("B1");

  const history = personalization.getPlacementHistory();

  const bank = useMemo(() => {
    if (datasetStatus !== "ready") return null;
    const entries = vocabulary.getAll().map((item) => item.entry);
    return generatePlacementQuestionBank(quiz, entries, seed);
  }, [datasetStatus, vocabulary, quiz, seed]);

  const currentItem: PlacementQuestionItem | null = useMemo(() => {
    if (!started || !bank || result) return null;
    return selectNextPlacementQuestion(bank, answered, TOTAL_PLACEMENT_QUESTIONS);
  }, [started, bank, answered, result]);

  function startTest(nextSeed = seed) {
    setSeed(nextSeed);
    setAnswered([]);
    setSelectedOption("");
    setResult(null);
    setStarted(true);
  }

  async function submitAnswer() {
    if (!currentItem || !selectedOption || !bank) return;
    const q = currentItem.question;
    const isCorrect = selectedOption === q.correctAnswer;
    const nextAnswered: PlacementAnswerEntry[] = [
      ...answered,
      {
        questionId: q.id,
        vocabularyId: q.vocabularyId,
        targetLevel: currentItem.targetLevel,
        kind: q.kind,
        isCorrect,
      },
    ];

    setAnswered(nextAnswered);
    setSelectedOption("");

    const hasNext = selectNextPlacementQuestion(bank, nextAnswered, TOTAL_PLACEMENT_QUESTIONS);
    if (!hasNext || nextAnswered.length >= TOTAL_PLACEMENT_QUESTIONS) {
      const evaluated = evaluatePlacementTest(nextAnswered);
      const saved = await personalization.savePlacementResult(evaluated);
      const currentProfile = personalization.getProfile();
      const prefs = personalization.getPreferences();
      setChosenTargetLevel(
        saved.recommendedTargetLevel ??
          suggestTargetLevel(saved.estimatedLevel, {
            learningPurpose: currentProfile.learningPurpose,
            targetExam: prefs.targetExam,
          }),
      );
      setResult(saved);
      setStarted(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="Đánh giá đầu vào"
        title="Kiểm tra vốn từ vựng A1 – B1"
        description="Bài kiểm tra thích ứng gồm 9 câu hỏi nhận diện nghĩa Anh-Việt, Việt-Anh, định nghĩa và ngữ cảnh."
      />

      {datasetStatus !== "ready" ? (
        <DatasetStatusState status={datasetStatus} error={datasetError} onRetry={retryDataset} />
      ) : result ? (
        <section className="mx-auto max-w-2xl space-y-6">
          <div className="dashboard-card p-6 text-center sm:p-8">
            <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-sage-soft text-primary">
              <Award className="size-7" aria-hidden="true" />
            </span>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Trình độ từ vựng ước lượng
            </p>
            <h2 className="mt-1 font-display text-4xl font-bold text-primary">
              {result.estimatedLevel}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Đúng {result.score}/{result.totalQuestions} câu ({result.accuracyPercent}%)
            </p>

            <div className="mt-6 grid grid-cols-3 gap-3 text-left">
              {(["A1", "A2", "B1"] as const).map((lvl) => {
                const stat = result.breakdownByLevel[lvl];
                return (
                  <div key={lvl} className="rounded-lg border border-border bg-muted/40 p-3.5">
                    <p className="text-xs font-semibold">{lvl}</p>
                    <p className="mt-1 font-display text-lg font-bold">
                      {stat.correct}/{stat.total}
                    </p>
                    <p className="text-xs text-muted-foreground">{stat.accuracyPercent}%</p>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 rounded-lg border border-border bg-muted/30 p-4 text-left">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Mục tiêu tiếp theo đề xuất
                  </p>
                  <p className="mt-0.5 text-sm font-medium">
                    Lộ trình {result.estimatedLevel} → {chosenTargetLevel} (bạn có thể tùy chỉnh)
                  </p>
                </div>
                <Select
                  value={chosenTargetLevel}
                  onValueChange={(v) => setChosenTargetLevel(v as LearningLevel)}
                >
                  <SelectTrigger className="w-full sm:w-[190px]" aria-label="Chọn trình độ mục tiêu">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="A1">A1 · Cơ bản</SelectItem>
                    <SelectItem value="A2">A2 · Sơ cấp</SelectItem>
                    <SelectItem value="B1">B1 · Trung cấp</SelectItem>
                    <SelectItem value="TOEIC">TOEIC · Công sở</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {chosenTargetLevel === result.estimatedLevel ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Trình độ mục tiêu đang trùng với trình độ hiện tại ({result.estimatedLevel}). Bạn có thể chọn cấp cao hơn để mở rộng vốn từ.
                </p>
              ) : null}
            </div>

            <div
              role="note"
              className="mt-4 rounded-lg border border-border bg-gold-soft/50 p-3 text-left text-xs text-foreground"
            >
              {result.disclaimer}
            </div>

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button
                type="button"
                onClick={async () => {
                  await personalization.updateProfile({
                    englishLevel: result.estimatedLevel,
                    targetLevel: chosenTargetLevel,
                  });
                  void navigate({ to: "/dashboard" });
                }}
              >
                <CheckCircle2 className="size-4" aria-hidden="true" /> Áp dụng & Về Dashboard
              </Button>
              <Button type="button" variant="outline" onClick={() => startTest(seed + 11)}>
                <RotateCcw className="size-4" aria-hidden="true" /> Làm lại bài đánh giá
              </Button>
            </div>
          </div>
        </section>
      ) : started && currentItem ? (
        <section className="mx-auto max-w-2xl space-y-5">
          <div className="dashboard-card p-4 sm:p-5">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-semibold">Đang đánh giá thích ứng</span>
              <span className="text-muted-foreground">
                Câu {answered.length + 1} / {TOTAL_PLACEMENT_QUESTIONS}
              </span>
            </div>
            <Progress
              value={((answered.length + 1) / TOTAL_PLACEMENT_QUESTIONS) * 100}
              className="h-2"
            />
          </div>

          <div className="dashboard-card p-6 sm:p-8">
            <div className="mb-4 flex items-center justify-between">
              <Badge variant="secondary">Cấp thử thách: {currentItem.targetLevel}</Badge>
              <Badge variant="outline">{currentItem.question.kind}</Badge>
            </div>
            <h2 className="font-display text-xl font-bold">{currentItem.question.prompt}</h2>
            {currentItem.question.kind === "context-choice" ? (
              <div className="mt-4 rounded-lg border border-border bg-muted/40 p-4">
                <p className="text-base font-medium">“{currentItem.question.sentenceWithBlank}”</p>
              </div>
            ) : null}

            {"options" in currentItem.question ? (
              <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                {currentItem.question.options.map((opt) => (
                  <Button
                    key={opt}
                    type="button"
                    variant={selectedOption === opt ? "default" : "outline"}
                    className="h-auto justify-start px-4 py-3 text-left whitespace-normal"
                    onClick={() => setSelectedOption(opt)}
                  >
                    {opt}
                  </Button>
                ))}
              </div>
            ) : null}

            <div className="mt-6 flex justify-end">
              <Button
                type="button"
                disabled={!selectedOption}
                onClick={() => void submitAnswer()}
              >
                {answered.length + 1 >= TOTAL_PLACEMENT_QUESTIONS ? "Xem kết quả" : "Câu tiếp theo"}
              </Button>
            </div>
          </div>
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          <section className="dashboard-card p-6">
            <h2 className="font-display text-lg font-bold">Bắt đầu kiểm tra đầu vào</h2>
            <p className="mt-2 text-sm text-muted-foreground">{PLACEMENT_DISCLAIMER}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button type="button" onClick={() => startTest(seed)}>
                <Play className="size-4 fill-current" aria-hidden="true" /> Bắt đầu đánh giá
              </Button>
              <Button asChild variant="outline">
                <Link to="/onboarding">Chọn trình độ thủ công</Link>
              </Button>
            </div>
          </section>

          <section className="dashboard-card p-6">
            <h2 className="font-display text-lg font-bold">Lịch sử đánh giá</h2>
            {history.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Bạn chưa thực hiện bài kiểm tra đầu vào nào.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-lg border border-border p-3"
                  >
                    <div>
                      <p className="text-sm font-semibold">Ước lượng: {item.estimatedLevel}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatShortDateVi(item.completedAt)} · {item.score}/{item.totalQuestions} câu
                      </p>
                    </div>
                    <Badge variant="secondary">{item.accuracyPercent}%</Badge>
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
