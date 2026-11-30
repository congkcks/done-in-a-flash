import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Award, Check, Flame, Layers, RotateCcw, Settings2, Target, Trophy } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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
import { PageHeader } from "@/components/vocabulary/WordShared";
import { useProgressOverview, useRepositories } from "@/features/repositories";
import { formatShortDateVi } from "@/features/shared/date";
import type { PronunciationAccent } from "@/features/shared/types";
import { getPrimaryMeaningVi } from "@/features/vocabulary/vocabulary.normalizer";

export const Route = createFileRoute("/statistics")({
  head: () => ({
    meta: [
      { title: "VocabUp — Thống kê & Thành tựu" },
      {
        name: "description",
        content:
          "Theo dõi tiến độ từ vựng theo cấp độ, biểu đồ hoạt động, kết quả Quiz, từ hay sai và lịch sử ôn tập.",
      },
    ],
  }),
  component: StatisticsPage,
});

function StatisticsPage() {
  const { progress, quiz, study } = useRepositories();
  const navigate = useNavigate();
  const { overview } = useProgressOverview();
  const [range, setRange] = useState<"7d" | "14d">("7d");
  const [notice, setNotice] = useState("");

  const chartSeries = range === "7d" ? overview.weeklyActivity : overview.recentActivities;
  const maxWords = Math.max(10, ...chartSeries.map((item) => item.words));
  const quizAttempts = quiz.getAttempts();

  function announce(msg: string) {
    setNotice(msg);
    window.setTimeout(() => setNotice(""), 3000);
  }

  function handleResetDemo() {
    progress.resetDemoData();
    announce("Đã đặt lại toàn bộ tiến độ học tập về trạng thái ban đầu.");
  }

  function handlePracticeWeakWords() {
    if (overview.frequentlyIncorrectWords.length === 0) return;
    study.startCustomFlashcardSession(
      overview.frequentlyIncorrectWords.map((w) => w.item.entry.id),
      `Ôn tập từ hay sai (${overview.frequentlyIncorrectWords.length} từ)`,
    );
    void navigate({ to: "/flashcards" });
  }

  return (
    <AppShell notice={notice}>
      <PageHeader
        eyebrow="Tiến độ & Phân tích"
        title="Thống kê & Thành tựu"
        description="Toàn bộ XP, cấp độ, tiến độ từng cấp, từ hay sai và huy hiệu được tính trực tiếp từ lịch sử học tập thực tế."
        actions={
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="outline" size="sm">
                <RotateCcw className="size-4" aria-hidden="true" /> Đặt lại tiến độ
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Đặt lại toàn bộ dữ liệu học tập?</AlertDialogTitle>
                <AlertDialogDescription>
                  Thao tác này sẽ xóa các thay đổi đã lưu trên trình duyệt cho tài khoản hiện tại và
                  đưa sổ tay, điểm XP, lịch sử ôn tập và Quiz về 0.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Hủy</AlertDialogCancel>
                <AlertDialogAction onClick={handleResetDemo}>Xác nhận đặt lại</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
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

      <section
        className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        aria-label="Chỉ số tổng hợp"
      >
        <div className="dashboard-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Cấp độ & XP</span>
            <Trophy className="size-4 text-primary" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold">Cấp {overview.levelInfo.level}</p>
          <Progress value={overview.levelInfo.progressPercent} className="mt-3 h-2" />
          <p className="mt-2 text-xs text-muted-foreground">
            {overview.levelInfo.totalXp.toLocaleString("vi-VN")} XP · còn{" "}
            {overview.levelInfo.xpToNextLevel} XP lên cấp
          </p>
        </div>

        <div className="dashboard-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Chuỗi ngày học</span>
            <Flame className="size-4 text-primary" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold">{overview.streakDays} ngày</p>
          <p className="mt-2 text-xs text-muted-foreground">
            Hôm nay: {overview.dailyGoal.completedWords}/{overview.dailyGoal.targetWords} từ (
            {overview.dailyGoal.percent}%)
          </p>
        </div>

        <div className="dashboard-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Phân bố trạng thái</span>
            <Target className="size-4 text-primary" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold">
            {overview.wordCounts.learned.toLocaleString("vi-VN")}{" "}
            <span className="text-sm font-normal text-muted-foreground">
              / {overview.wordCounts.total.toLocaleString("vi-VN")} đã học
            </span>
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {overview.wordCounts.mastered} thành thạo · {overview.wordCounts.reviewing} ôn tập ·{" "}
            {overview.wordCounts.learning} đang học
          </p>
        </div>

        <div className="dashboard-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Kết quả Quiz</span>
            <Award className="size-4 text-primary" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold">
            {overview.quizStats.averageAccuracy}%
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {overview.quizStats.totalAttempts} lượt làm · Cao nhất {overview.quizStats.bestAccuracy}
            %
          </p>
        </div>
      </section>

      <section className="mb-6 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="dashboard-card p-5 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold">Biểu đồ luyện tập</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Tổng {chartSeries.reduce((sum, item) => sum + item.words, 0)} từ ·{" "}
                {chartSeries.reduce((sum, item) => sum + item.xp, 0)} XP trong{" "}
                {range === "7d" ? "7 ngày" : "14 ngày"}
              </p>
            </div>
            <div
              className="flex gap-1 rounded-lg border border-border p-1"
              role="group"
              aria-label="Khoảng thời gian"
            >
              <Button
                type="button"
                size="sm"
                variant={range === "7d" ? "default" : "ghost"}
                onClick={() => setRange("7d")}
              >
                7 ngày
              </Button>
              <Button
                type="button"
                size="sm"
                variant={range === "14d" ? "default" : "ghost"}
                onClick={() => setRange("14d")}
              >
                14 ngày
              </Button>
            </div>
          </div>

          <div className="flex h-[170px] items-end justify-between gap-2 px-1">
            {chartSeries.map((point, index) => {
              const isToday = index === chartSeries.length - 1;
              return (
                <div
                  key={point.dateKey}
                  className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
                >
                  <span className="text-[11px] text-muted-foreground">{point.words}</span>
                  <div className="flex h-[112px] w-full items-end justify-center rounded-t-md bg-muted">
                    <div
                      className={`activity-bar w-full max-w-7 ${isToday ? "is-current" : ""}`}
                      style={{
                        height: `${point.words === 0 ? 0 : Math.min(100, (point.words / maxWords) * 100)}%`,
                      }}
                      title={`${formatShortDateVi(point.dateKey)}: ${point.words} từ (${point.xp} XP)`}
                    />
                  </div>
                  <span
                    className={`truncate text-[11px] ${
                      isToday ? "font-semibold text-primary" : "text-muted-foreground"
                    }`}
                  >
                    {range === "7d" ? point.day : point.dateKey.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="dashboard-card p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <Settings2 className="size-4 text-primary" aria-hidden="true" />
            <h2 className="font-display text-base font-bold">Tùy chỉnh học tập</h2>
          </div>
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Mục tiêu từ mỗi ngày
              </label>
              <Select
                value={String(overview.preferences.dailyGoalWords)}
                onValueChange={(val) => {
                  progress.updatePreferences({ dailyGoalWords: Number(val) });
                  announce(`Đã cập nhật mục tiêu mỗi ngày: ${val} từ.`);
                }}
              >
                <SelectTrigger aria-label="Mục tiêu mỗi ngày">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="5">5 từ / ngày</SelectItem>
                  <SelectItem value="10">10 từ / ngày</SelectItem>
                  <SelectItem value="20">20 từ / ngày</SelectItem>
                  <SelectItem value="30">30 từ / ngày</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Giọng phát âm mặc định (TTS)
              </label>
              <Select
                value={overview.preferences.accent}
                onValueChange={(val) => {
                  progress.updatePreferences({ accent: val as PronunciationAccent });
                  announce(`Đã chuyển giọng phát âm mặc định sang ${val}.`);
                }}
              >
                <SelectTrigger aria-label="Giọng phát âm mặc định">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="en-US">Anh - Mỹ (en-US)</SelectItem>
                  <SelectItem value="en-GB">Anh - Anh (en-GB)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
              <p>
                <strong>Chưa học:</strong>{" "}
                {overview.wordCounts.newWords.toLocaleString("vi-VN")} từ
              </p>
              <p className="mt-1">
                <strong>Đến hạn ôn:</strong> {overview.wordCounts.due} từ ·{" "}
                <strong>Sổ tay:</strong> {overview.wordCounts.saved} từ
              </p>
            </div>
          </div>
        </div>
      </section>

      {overview.levelProgress.length > 0 ? (
        <section className="mb-6 dashboard-card p-5 sm:p-6" aria-label="Tiến độ theo cấp độ">
          <h2 className="mb-4 font-display text-lg font-bold">Tiến độ theo cấp độ từ vựng</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {overview.levelProgress.map((lvl) => (
              <div key={lvl.level} className="rounded-lg border border-border p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold">{lvl.label}</span>
                  <Badge variant="outline">{lvl.percent}%</Badge>
                </div>
                <Progress value={lvl.percent} className="mt-2.5 h-1.5" />
                <p className="mt-2 text-xs text-muted-foreground">
                  {lvl.studied.toLocaleString("vi-VN")} / {lvl.total.toLocaleString("vi-VN")} từ đã
                  học ({lvl.mastered} thành thạo)
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="mb-6 grid gap-4 lg:grid-cols-2">
        <div className="dashboard-card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold">Từ thường trả lời sai</h2>
            {overview.frequentlyIncorrectWords.length > 0 ? (
              <Button type="button" size="sm" variant="outline" onClick={handlePracticeWeakWords}>
                <Layers className="size-3.5" aria-hidden="true" /> Ôn ngay
              </Button>
            ) : null}
          </div>
          {overview.frequentlyIncorrectWords.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Chưa ghi nhận từ nào bị trả lời sai. Khi làm Quiz hoặc chọn Again ở Flashcard, các từ
              cần củng cố sẽ hiện ở đây.
            </p>
          ) : (
            <div className="space-y-2.5">
              {overview.frequentlyIncorrectWords.map((w) => (
                <div
                  key={w.item.entry.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border p-3"
                >
                  <div className="min-w-0">
                    <Link
                      to="/vocabulary/$wordId"
                      params={{ wordId: w.item.entry.id }}
                      className="font-display text-sm font-bold text-foreground no-underline hover:text-primary hover:underline"
                    >
                      {w.item.entry.word}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">
                      {getPrimaryMeaningVi(w.item.entry)}
                    </p>
                  </div>
                  <Badge variant="outline" className="border-destructive/30 text-destructive">
                    Sai {w.incorrectCount} lần
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="dashboard-card p-5 sm:p-6">
          <h2 className="mb-4 font-display text-base font-bold">Lịch sử Quiz gần đây</h2>
          {quizAttempts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Bạn chưa hoàn thành bài Quiz nào.
            </p>
          ) : (
            <div className="space-y-2.5">
              {quizAttempts.slice(0, 5).map((attempt) => (
                <div
                  key={attempt.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{attempt.title}</p>
                    <p className="text-xs text-muted-foreground">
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
        </div>
      </section>

      <section className="mb-6 dashboard-card p-5 sm:p-6" aria-labelledby="badges-title">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 id="badges-title" className="font-display text-lg font-bold">
              Huy hiệu thành tựu
            </h2>
            <p className="text-sm text-muted-foreground">
              Đã mở khóa {overview.achievements.filter((a) => a.unlocked).length} /{" "}
              {overview.achievements.length} huy hiệu
            </p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {overview.achievements.map((badge) => (
            <div
              key={badge.id}
              className={`rounded-lg border p-4 ${
                badge.unlocked ? "border-primary/40 bg-sage-soft/40" : "border-border bg-card"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-sm font-bold">{badge.title}</h3>
                {badge.unlocked ? (
                  <Badge className="gap-1">
                    <Check className="size-3" aria-hidden="true" /> Đã đạt
                  </Badge>
                ) : (
                  <Badge variant="outline">
                    {badge.current}/{badge.target}
                  </Badge>
                )}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">{badge.description}</p>
              <Progress
                value={Math.min(100, Math.round((badge.current / Math.max(1, badge.target)) * 100))}
                className="mt-3 h-1.5"
              />
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="dashboard-card p-5 sm:p-6" aria-labelledby="activity-log-title">
          <h2 id="activity-log-title" className="mb-4 font-display text-lg font-bold">
            Nhật ký hoạt động gần đây
          </h2>
          {overview.activityLogs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Chưa có hoạt động học tập nào được ghi nhận.
            </p>
          ) : (
            <div className="space-y-2.5">
              {overview.activityLogs.slice(0, 8).map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5 last:border-b-0 last:pb-0"
                >
                  <div>
                    <p className="text-sm font-medium">{log.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatShortDateVi(log.createdAt)}
                    </p>
                  </div>
                  <Badge variant="outline">+{log.xpEarned} XP</Badge>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="dashboard-card p-5 sm:p-6" aria-labelledby="session-history-title">
          <h2 id="session-history-title" className="mb-4 font-display text-lg font-bold">
            Lịch sử phiên học Flashcard
          </h2>
          {overview.sessionHistory.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Chưa có phiên Flashcard nào hoàn thành.
            </p>
          ) : (
            <div className="space-y-2.5">
              {overview.sessionHistory.slice(0, 6).map((sess) => (
                <div
                  key={sess.id}
                  className="flex items-center justify-between gap-2 border-b border-border pb-2.5 last:border-b-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{sess.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatShortDateVi(sess.completedAt ?? sess.startedAt)} ·{" "}
                      {sess.rememberedIds.length} nhớ / {sess.reviewAgainIds.length} ôn lại
                    </p>
                  </div>
                  <Badge variant="secondary">{sess.itemIds.length} thẻ</Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </AppShell>
  );
}
