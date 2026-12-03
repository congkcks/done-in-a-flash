import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Coffee, Download, KeyRound, Save, Trash2, Upload, UserCog } from "lucide-react";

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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageHeader } from "@/components/vocabulary/WordShared";
import { deleteAccountApi } from "@/features/api/auth.api";
import { uploadAvatarViaApi } from "@/features/api/profile.api";
import { useAuth } from "@/features/auth/auth-context";
import type { LearningPurpose } from "@/features/personalization/personalization.types";
import {
  compareLearningLevels,
  suggestTargetLevel,
} from "@/features/personalization/placement-test.engine";
import { useProgressOverview, useRepositories } from "@/features/repositories";
import type { LearningLevel, PronunciationAccent } from "@/features/shared/types";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "VocabUp — Hồ sơ & Cài đặt" },
      { name: "description", content: "Quản lý thông tin cá nhân, mục tiêu học tập và dữ liệu tài khoản." },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { mode, user, updatePassword, signOut } = useAuth();
  const { personalization } = useRepositories();
  const { overview, version } = useProgressOverview();

  const profile = personalization.getProfile();
  const prefs = personalization.getPreferences();

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [englishLevel, setEnglishLevel] = useState<LearningLevel>(profile.englishLevel);
  const [targetLevel, setTargetLevel] = useState<LearningLevel>(profile.targetLevel);
  const [learningPurpose, setLearningPurpose] = useState<LearningPurpose>(profile.learningPurpose);
  const [timezone, setTimezone] = useState(profile.timezone);
  const [dailyNewGoal, setDailyNewGoal] = useState(prefs.dailyNewWordsGoal);
  const [dailyMinutes, setDailyMinutes] = useState(prefs.dailyStudyMinutes);
  const [accent, setAccent] = useState<PronunciationAccent>(prefs.pronunciationAccent);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void version;
    const p = personalization.getProfile();
    const pr = personalization.getPreferences();
    setDisplayName(p.displayName);
    setEnglishLevel(p.englishLevel);
    setTargetLevel(p.targetLevel);
    setLearningPurpose(p.learningPurpose);
    setTimezone(p.timezone);
    setDailyNewGoal(pr.dailyNewWordsGoal);
    setDailyMinutes(pr.dailyStudyMinutes);
    setAccent(pr.pronunciationAccent);
  }, [personalization, version]);

  function announce(msg: string) {
    setNotice(msg);
    window.setTimeout(() => setNotice(""), 3200);
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    await personalization.updateProfile({
      displayName: displayName.trim() || "Học viên VocabUp",
      englishLevel,
      targetLevel,
      learningPurpose,
      timezone: timezone.trim() || "Asia/Ho_Chi_Minh",
    });
    await personalization.updatePreferences({
      dailyNewWordsGoal: dailyNewGoal,
      dailyStudyMinutes: dailyMinutes,
      pronunciationAccent: accent,
    });
    setSaving(false);
    announce("Đã lưu hồ sơ và cài đặt cá nhân.");
  }

  async function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (mode !== "api" || !user) {
      announce("Tải ảnh đại diện chỉ khả dụng khi kết nối máy chủ API.");
      return;
    }
    const res = await uploadAvatarViaApi(file);
    announce(res.error ? `Lỗi tải ảnh: ${res.error}` : "Đã cập nhật ảnh đại diện.");
  }

  async function handlePasswordChange(e: FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) {
      announce("Mật khẩu mới cần ít nhất 6 ký tự.");
      return;
    }
    const res = await updatePassword(
      newPassword,
      currentPassword ? { currentPassword } : undefined,
    );
    if (res.ok) {
      setCurrentPassword("");
      setNewPassword("");
      announce("Đã cập nhật mật khẩu thành công.");
    } else {
      announce(res.error ?? "Không thể đổi mật khẩu.");
    }
  }

  async function handleExportData() {
    const jsonText = await personalization.exportUserData();
    const blob = new Blob([jsonText], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vocabup-export-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    announce("Đã xuất dữ liệu học tập cá nhân (.json).");
  }

  async function handleDeleteAccount() {
    if (mode !== "api") {
      announce("Xóa tài khoản Cloud chỉ áp dụng khi kết nối máy chủ API.");
      return;
    }
    const res = await deleteAccountApi();
    if (res.ok) {
      await signOut();
    } else {
      announce(res.error ?? "Không thể xóa tài khoản lúc này.");
    }
  }

  return (
    <AppShell notice={notice}>
      <PageHeader
        eyebrow="Tài khoản & Cá nhân hóa"
        title="Hồ sơ & Cài đặt"
        description="Cập nhật mục tiêu học tập, múi giờ, giọng phát âm, xuất dữ liệu hoặc quản lý bảo mật tài khoản."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/placement-test">Kiểm tra lại trình độ</Link>
          </Button>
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

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <form onSubmit={(e) => void handleSaveSettings(e)} className="dashboard-card space-y-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
            <div className="flex items-center gap-3">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.displayName}
                  className="size-12 rounded-full object-cover"
                />
              ) : (
                <span className="flex size-12 items-center justify-center rounded-full bg-sage-soft font-display text-lg font-bold text-primary">
                  {overview.learnerInitials}
                </span>
              )}
              <div>
                <p className="font-display text-base font-bold">{profile.displayName}</p>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <span>{user?.email ?? overview.learnerEmail}</span>
                  <span>·</span>
                  <Badge variant="outline">
                    {mode === "api" ? "Cloud API" : "Mock Mode"}
                  </Badge>
                </div>
              </div>
            </div>

            {mode === "api" ? (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted">
                <Upload className="size-3.5" aria-hidden="true" /> Đổi ảnh đại diện
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => void handleAvatarUpload(e)} />
              </label>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="prof-name" className="mb-1.5 block text-sm font-medium">
                Tên hiển thị
              </label>
              <Input
                id="prof-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">Trình độ hiện tại</label>
              <Select
                value={englishLevel}
                onValueChange={(v) => {
                  const next = v as LearningLevel;
                  setEnglishLevel(next);
                  if (compareLearningLevels(targetLevel, next) <= 0 && next !== "TOEIC") {
                    setTargetLevel(suggestTargetLevel(next, { learningPurpose }));
                  }
                }}
              >
                <SelectTrigger aria-label="Trình độ hiện tại">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="A1">A1</SelectItem>
                  <SelectItem value="A2">A2</SelectItem>
                  <SelectItem value="B1">B1</SelectItem>
                  <SelectItem value="TOEIC">TOEIC</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">Trình độ mục tiêu</label>
              <Select value={targetLevel} onValueChange={(v) => setTargetLevel(v as LearningLevel)}>
                <SelectTrigger aria-label="Trình độ mục tiêu">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="A1">A1</SelectItem>
                  <SelectItem value="A2">A2</SelectItem>
                  <SelectItem value="B1">B1</SelectItem>
                  <SelectItem value="TOEIC">TOEIC</SelectItem>
                </SelectContent>
              </Select>
              {targetLevel === englishLevel && englishLevel !== "TOEIC" ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Gợi ý mục tiêu cao hơn: {suggestTargetLevel(englishLevel, { learningPurpose })}.
                </p>
              ) : null}
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">Mục đích học</label>
              <Select
                value={learningPurpose}
                onValueChange={(v) => setLearningPurpose(v as LearningPurpose)}
              >
                <SelectTrigger aria-label="Mục đích học">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="everyday">Tiếng Anh hằng ngày</SelectItem>
                  <SelectItem value="communication">Giao tiếp</SelectItem>
                  <SelectItem value="work">Công việc</SelectItem>
                  <SelectItem value="toeic">Luyện thi TOEIC</SelectItem>
                  <SelectItem value="general">Tổng quát</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">Giọng phát âm</label>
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

            <div>
              <label className="mb-1.5 block text-sm font-medium">Mục tiêu từ mới / ngày</label>
              <Select
                value={String(dailyNewGoal)}
                onValueChange={(v) => setDailyNewGoal(Number(v))}
              >
                <SelectTrigger aria-label="Mục tiêu từ mới">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="5">5 từ</SelectItem>
                  <SelectItem value="10">10 từ</SelectItem>
                  <SelectItem value="15">15 từ</SelectItem>
                  <SelectItem value="20">20 từ</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">Thời gian học / ngày</label>
              <Select
                value={String(dailyMinutes)}
                onValueChange={(v) => setDailyMinutes(Number(v))}
              >
                <SelectTrigger aria-label="Thời gian học">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10 phút</SelectItem>
                  <SelectItem value="15">15 phút</SelectItem>
                  <SelectItem value="25">25 phút</SelectItem>
                  <SelectItem value="40">40 phút</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="prof-tz" className="mb-1.5 block text-sm font-medium">
                Múi giờ (tính chuỗi ngày)
              </label>
              <Input
                id="prof-tz"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              />
            </div>
          </div>

          <Button type="submit" disabled={saving}>
            <Save className="size-4" aria-hidden="true" />
            {saving ? "Đang lưu..." : "Lưu thay đổi"}
          </Button>
        </form>

        <div className="space-y-6">
          {mode === "api" ? (
            <form onSubmit={(e) => void handlePasswordChange(e)} className="dashboard-card space-y-4 p-6">
              <div className="flex items-center gap-2">
                <KeyRound className="size-4 text-primary" aria-hidden="true" />
                <h2 className="font-display text-base font-bold">
                  {user?.hasPassword ? "Đổi mật khẩu" : "Thiết lập mật khẩu đăng nhập"}
                </h2>
              </div>
              {user?.hasPassword ? (
                <Input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Mật khẩu hiện tại"
                  aria-label="Mật khẩu hiện tại"
                />
              ) : null}
              <Input
                type="password"
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mật khẩu mới (tối thiểu 6 ký tự)"
                aria-label="Mật khẩu mới"
              />
              <Button type="submit" variant="outline" size="sm">
                Cập nhật mật khẩu
              </Button>
            </form>
          ) : null}

          <section className="dashboard-card space-y-4 p-6">
            <div className="flex items-center gap-2">
              <UserCog className="size-4 text-primary" aria-hidden="true" />
              <h2 className="font-display text-base font-bold">Dữ liệu cá nhân</h2>
            </div>
            <p className="text-xs leading-5 text-muted-foreground">
              Tải xuống toàn bộ hồ sơ, lịch sử học SRS, sổ tay và kết quả Quiz dưới dạng JSON.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => void handleExportData()}>
                <Download className="size-4" aria-hidden="true" /> Xuất dữ liệu JSON
              </Button>

              {mode === "api" ? (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button type="button" variant="destructive" size="sm">
                      <Trash2 className="size-4" aria-hidden="true" /> Xóa tài khoản
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Xác nhận xóa vĩnh viễn tài khoản?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Thao tác này sẽ xóa vĩnh viễn tài khoản và toàn bộ dữ liệu học tập của
                        bạn khỏi cơ sở dữ liệu PostgreSQL. Không thể hoàn tác.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Hủy</AlertDialogCancel>
                      <AlertDialogAction onClick={() => void handleDeleteAccount()}>
                        Xác nhận xóa
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              ) : null}
            </div>
          </section>

          <section className="dashboard-card space-y-3 p-6">
            <div className="flex items-center gap-2">
              <Coffee className="size-4 text-primary" aria-hidden="true" />
              <h2 className="font-display text-base font-bold">Đồng hành cùng VocabUp</h2>
            </div>
            <p className="text-xs leading-5 text-muted-foreground">
              VocabUp luôn miễn phí cho mọi người học. Nếu thấy hữu ích, bạn có thể mời tác giả một
              ly cà phê nhỏ hoàn toàn tự nguyện.
            </p>
            <Button asChild variant="outline" size="sm">
              <Link to="/donate">
                <Coffee className="size-4" aria-hidden="true" /> Ủng hộ VocabUp
              </Link>
            </Button>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
