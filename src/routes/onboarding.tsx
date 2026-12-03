import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Check, ClipboardCheck, Sparkles } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageHeader } from "@/components/vocabulary/WordShared";
import type {
  LearningPurpose,
  TargetExam,
} from "@/features/personalization/personalization.types";
import {
  compareLearningLevels,
  suggestTargetLevel,
} from "@/features/personalization/placement-test.engine";
import { useProgressOverview, useRepositories } from "@/features/repositories";
import type { LearningLevel, PronunciationAccent } from "@/features/shared/types";

const PURPOSES: Array<{ value: LearningPurpose; label: string }> = [
  { value: "everyday", label: "Tiếng Anh hằng ngày" },
  { value: "communication", label: "Giao tiếp tự tin" },
  { value: "work", label: "Công việc & Văn phòng" },
  { value: "toeic", label: "Luyện thi TOEIC" },
  { value: "general", label: "Mở rộng vốn từ tổng quát" },
];

const TOPIC_OPTIONS = [
  { id: "toeic", label: "TOEIC & Công sở" },
  { id: "phrasal_verb", label: "Cụm động từ" },
  { id: "idiom", label: "Thành ngữ" },
  { id: "business", label: "Kinh doanh" },
  { id: "british_english", label: "Anh - Anh" },
  { id: "american_english", label: "Anh - Mỹ" },
];

export const Route = createFileRoute("/onboarding")({
  head: () => ({
    meta: [
      { title: "VocabUp — Cá nhân hóa lộ trình học" },
      { name: "description", content: "Thiết lập trình độ, mục tiêu và kế hoạch học từ vựng riêng của bạn." },
    ],
  }),
  component: OnboardingPage,
});

function OnboardingPage() {
  const navigate = useNavigate();
  const { personalization } = useRepositories();
  const { version } = useProgressOverview();

  const initialProfile = personalization.getProfile();
  const initialPrefs = personalization.getPreferences();

  const [displayName, setDisplayName] = useState(initialProfile.displayName);
  const [englishLevel, setEnglishLevel] = useState<LearningLevel>(initialProfile.englishLevel);
  const [targetLevel, setTargetLevel] = useState<LearningLevel>(initialProfile.targetLevel);
  const [purpose, setPurpose] = useState<LearningPurpose>(initialProfile.learningPurpose);
  const [targetExam, setTargetExam] = useState<TargetExam>(initialPrefs.targetExam);
  const [preferredTopics, setPreferredTopics] = useState<string[]>(initialPrefs.preferredTopics);
  const [dailyStudyMinutes, setDailyStudyMinutes] = useState<number>(initialPrefs.dailyStudyMinutes);
  const [dailyNewWordsGoal, setDailyNewWordsGoal] = useState<number>(initialPrefs.dailyNewWordsGoal);
  const [accent, setAccent] = useState<PronunciationAccent>(initialPrefs.pronunciationAccent);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void version;
    const prof = personalization.getProfile();
    const prefs = personalization.getPreferences();
    setDisplayName(prof.displayName);
    setEnglishLevel(prof.englishLevel);
    setTargetLevel(prof.targetLevel);
    setPurpose(prof.learningPurpose);
    setTargetExam(prefs.targetExam);
    setPreferredTopics(prefs.preferredTopics);
    setDailyStudyMinutes(prefs.dailyStudyMinutes);
    setDailyNewWordsGoal(prefs.dailyNewWordsGoal);
    setAccent(prefs.pronunciationAccent);
  }, [personalization, version]);

  function toggleTopic(topicId: string) {
    setPreferredTopics((prev) =>
      prev.includes(topicId) ? prev.filter((t) => t !== topicId) : [...prev, topicId],
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    await personalization.completeOnboarding({
      displayName: displayName.trim() || "Học viên VocabUp",
      englishLevel,
      targetLevel,
      learningPurpose: purpose,
      targetExam,
      preferredTopics,
      dailyStudyMinutes,
      dailyNewWordsGoal,
      accent,
    });
    setSaving(false);
    void navigate({ to: "/dashboard" });
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="Khởi tạo cá nhân hóa"
        title="Thiết lập lộ trình học của bạn"
        description="VocabUp sẽ điều chỉnh kế hoạch hằng ngày, đề xuất từ vựng và độ khó Quiz theo mục tiêu bạn chọn."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/placement-test">
              <ClipboardCheck className="size-4" aria-hidden="true" /> Làm bài kiểm tra đầu vào
            </Link>
          </Button>
        }
      />

      <form onSubmit={(e) => void handleSubmit(e)} className="mx-auto max-w-3xl space-y-6">
        <section className="dashboard-card space-y-4 p-6">
          <h2 className="font-display text-lg font-bold">1. Hồ sơ & Trình độ hiện tại</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="onb-name" className="mb-1.5 block text-sm font-medium">
                Tên hiển thị
              </label>
              <Input
                id="onb-name"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Nhập tên của bạn..."
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">Trình độ hiện tại (hoặc bỏ qua test)</label>
              <Select
                value={englishLevel}
                onValueChange={(v) => {
                  const next = v as LearningLevel;
                  setEnglishLevel(next);
                  if (compareLearningLevels(targetLevel, next) <= 0 && next !== "TOEIC") {
                    setTargetLevel(
                      suggestTargetLevel(next, { learningPurpose: purpose, targetExam }),
                    );
                  }
                }}
              >
                <SelectTrigger aria-label="Trình độ hiện tại">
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

            <div>
              <label className="mb-1.5 block text-sm font-medium">Mục tiêu hướng tới</label>
              <Select
                value={targetLevel}
                onValueChange={(v) => setTargetLevel(v as LearningLevel)}
              >
                <SelectTrigger aria-label="Mục tiêu hướng tới">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="A1">A1 · Cơ bản</SelectItem>
                  <SelectItem value="A2">A2 · Sơ cấp</SelectItem>
                  <SelectItem value="B1">B1 · Trung cấp</SelectItem>
                  <SelectItem value="TOEIC">TOEIC · Công sở</SelectItem>
                </SelectContent>
              </Select>
              {targetLevel === englishLevel && englishLevel !== "TOEIC" ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Gợi ý: bạn nên chọn mục tiêu cao hơn trình độ hiện tại (ví dụ{" "}
                  {suggestTargetLevel(englishLevel, { learningPurpose: purpose, targetExam })}).
                </p>
              ) : null}
            </div>
          </div>
        </section>

        <section className="dashboard-card space-y-4 p-6">
          <h2 className="font-display text-lg font-bold">2. Mục đích & Chủ đề ưu tiên</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium">Mục đích học tập</label>
              <Select
                value={purpose}
                onValueChange={(v) => {
                  const next = v as LearningPurpose;
                  setPurpose(next);
                  if (next === "toeic") setTargetExam("toeic");
                }}
              >
                <SelectTrigger aria-label="Mục đích học tập">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PURPOSES.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">Kỳ thi / Chứng chỉ mục tiêu</label>
              <Select value={targetExam} onValueChange={(v) => setTargetExam(v as TargetExam)}>
                <SelectTrigger aria-label="Kỳ thi mục tiêu">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Không thi chứng chỉ</SelectItem>
                  <SelectItem value="toeic">TOEIC</SelectItem>
                  <SelectItem value="ielts">Chứng chỉ tiếng Anh (nền tảng A1–B1)</SelectItem>
                  <SelectItem value="communication">Giao tiếp thực tế</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium">Chủ đề từ vựng yêu thích</p>
            <div className="flex flex-wrap gap-2">
              {TOPIC_OPTIONS.map((topic) => {
                const active = preferredTopics.includes(topic.id);
                return (
                  <Button
                    key={topic.id}
                    type="button"
                    size="sm"
                    variant={active ? "default" : "outline"}
                    aria-pressed={active}
                    onClick={() => toggleTopic(topic.id)}
                  >
                    {active ? <Check className="size-3.5" aria-hidden="true" /> : null}
                    {topic.label}
                  </Button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="dashboard-card space-y-4 p-6">
          <h2 className="font-display text-lg font-bold">3. Nhịp độ học mỗi ngày</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-sm font-medium">Thời gian học mỗi ngày</label>
              <Select
                value={String(dailyStudyMinutes)}
                onValueChange={(v) => setDailyStudyMinutes(Number(v))}
              >
                <SelectTrigger aria-label="Thời gian học mỗi ngày">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10 phút / ngày</SelectItem>
                  <SelectItem value="15">15 phút / ngày</SelectItem>
                  <SelectItem value="25">25 phút / ngày</SelectItem>
                  <SelectItem value="40">40 phút / ngày</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">Từ mới mỗi ngày</label>
              <Select
                value={String(dailyNewWordsGoal)}
                onValueChange={(v) => setDailyNewWordsGoal(Number(v))}
              >
                <SelectTrigger aria-label="Mục tiêu từ mới mỗi ngày">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="5">5 từ mới / ngày</SelectItem>
                  <SelectItem value="10">10 từ mới / ngày</SelectItem>
                  <SelectItem value="15">15 từ mới / ngày</SelectItem>
                  <SelectItem value="20">20 từ mới / ngày</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">Giọng phát âm ưa thích</label>
              <Select value={accent} onValueChange={(v) => setAccent(v as PronunciationAccent)}>
                <SelectTrigger aria-label="Giọng phát âm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="en-US">Anh - Mỹ (en-US)</SelectItem>
                  <SelectItem value="en-GB">Anh - Anh (en-GB)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button asChild variant="ghost">
            <Link to="/dashboard">Để sau</Link>
          </Button>
          <Button type="submit" disabled={saving}>
            <Sparkles className="size-4" aria-hidden="true" />
            {saving ? "Đang lưu lộ trình..." : "Hoàn tất & Vào Dashboard"}
          </Button>
        </div>
      </form>
    </AppShell>
  );
}
