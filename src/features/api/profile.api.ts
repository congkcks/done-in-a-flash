import { apiRequest } from "@/features/api/http-client";
import {
  enqueueCloudMutation,
  getCloudSnapshot,
  updateCloudSnapshot,
} from "@/features/api/sync.service";
import type {
  PersonalizationPreferences,
  UserProfile,
} from "@/features/personalization/personalization.types";

export async function updateApiProfile(partial: Partial<UserProfile>): Promise<UserProfile> {
  const current = getCloudSnapshot().profile;
  const next: UserProfile = {
    ...current,
    ...partial,
    updatedAt: new Date().toISOString(),
  };

  updateCloudSnapshot((prev) => ({
    ...prev,
    profile: next,
  }));

  await enqueueCloudMutation({
    id: `profile-${Date.now()}`,
    kind: "upsert",
    description: "Cập nhật hồ sơ",
    run: async () => {
      await apiRequest("/api/profile", {
        method: "PATCH",
        body: JSON.stringify({
          displayName: next.displayName,
          avatarUrl: next.avatarUrl,
          englishLevel: next.englishLevel,
          targetLevel: next.targetLevel,
          learningPurpose: next.learningPurpose,
          timezone: next.timezone,
          onboardingCompleted: next.onboardingCompleted,
        }),
      });
    },
  });

  return next;
}

export async function updateApiPreferences(
  partial: Partial<PersonalizationPreferences>,
): Promise<PersonalizationPreferences> {
  const current = getCloudSnapshot().preferences;
  const next: PersonalizationPreferences = {
    ...current,
    ...partial,
  };

  updateCloudSnapshot((prev) => ({
    ...prev,
    preferences: next,
  }));

  await enqueueCloudMutation({
    id: `prefs-${Date.now()}`,
    kind: "upsert",
    description: "Cập nhật tùy chọn học tập",
    run: async () => {
      await apiRequest("/api/preferences", {
        method: "PATCH",
        body: JSON.stringify({
          dailyNewWordsGoal: next.dailyNewWordsGoal,
          dailyReviewGoal: next.dailyReviewGoal,
          dailyStudyMinutes: next.dailyStudyMinutes,
          preferredLearningModes: next.preferredLearningModes,
          pronunciationAccent: next.pronunciationAccent,
          preferredTopics: next.preferredTopics,
          targetExam: next.targetExam,
          notificationPreferences: next.notificationPreferences,
        }),
      });
    },
  });

  return next;
}

export async function uploadAvatarViaApi(
  file: File,
): Promise<{ publicUrl: string | null; error: string | null }> {
  if (!file.type.startsWith("image/")) {
    return { publicUrl: null, error: "Vui lòng chọn tệp hình ảnh hợp lệ." };
  }
  if (file.size > 250 * 1024) {
    return { publicUrl: null, error: "Ảnh đại diện tối đa 250 KB." };
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(new Error("Không thể đọc tệp ảnh."));
    reader.readAsDataURL(file);
  });

  if (!dataUrl) {
    return { publicUrl: null, error: "Không thể xử lý tệp ảnh." };
  }

  await updateApiProfile({ avatarUrl: dataUrl });
  return { publicUrl: dataUrl, error: null };
}
