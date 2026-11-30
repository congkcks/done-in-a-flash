import type {
  PersonalizationPreferences,
  UserProfile,
} from "@/features/personalization/personalization.types";
import type { TypedSupabaseClient } from "@/features/supabase/client";
import { enqueueCloudMutation, getCloudSnapshot, updateCloudSnapshot } from "@/features/supabase/sync.service";

export async function updateSupabaseProfile(
  client: TypedSupabaseClient,
  partial: Partial<UserProfile>,
): Promise<UserProfile> {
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

  await enqueueCloudMutation(client, {
    id: `profile-${Date.now()}`,
    kind: "upsert",
    description: "Cập nhật hồ sơ",
    run: async (c, userId) => {
      const { error } = await c.from("profiles").upsert({
        id: userId,
        display_name: next.displayName,
        avatar_url: next.avatarUrl,
        english_level: next.englishLevel,
        target_level: next.targetLevel,
        learning_purpose: next.learningPurpose,
        timezone: next.timezone,
        onboarding_completed: next.onboardingCompleted,
      });
      if (error) throw error;
    },
  });

  return next;
}

export async function updateSupabasePreferences(
  client: TypedSupabaseClient,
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

  await enqueueCloudMutation(client, {
    id: `prefs-${Date.now()}`,
    kind: "upsert",
    description: "Cập nhật tùy chọn học tập",
    run: async (c, userId) => {
      const { error } = await c.from("user_preferences").upsert({
        user_id: userId,
        daily_new_words_goal: next.dailyNewWordsGoal,
        daily_review_goal: next.dailyReviewGoal,
        daily_study_minutes: next.dailyStudyMinutes,
        preferred_learning_modes: next.preferredLearningModes,
        pronunciation_accent: next.pronunciationAccent,
        preferred_topics: next.preferredTopics,
        target_exam: next.targetExam,
        notification_preferences: next.notificationPreferences,
      });
      if (error) throw error;
    },
  });

  return next;
}

export async function uploadAvatarToSupabase(
  client: TypedSupabaseClient,
  userId: string,
  file: File,
): Promise<{ publicUrl: string | null; error: string | null }> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "png";
  const path = `${userId}/avatar-${Date.now()}.${ext}`;

  const { error: uploadError } = await client.storage
    .from("avatars")
    .upload(path, file, { upsert: true });

  if (uploadError) {
    return { publicUrl: null, error: uploadError.message };
  }

  const { data } = client.storage.from("avatars").getPublicUrl(path);
  await updateSupabaseProfile(client, { avatarUrl: data.publicUrl });
  return { publicUrl: data.publicUrl, error: null };
}

export async function requestSupabaseAccountDeletion(
  client: TypedSupabaseClient,
): Promise<{ ok: boolean; error: string | null }> {
  const { data, error } = await client.functions.invoke("delete-account", {
    method: "POST",
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  const result = data as { deleted?: boolean; error?: string } | null;
  if (result?.error) {
    return { ok: false, error: result.error };
  }
  return { ok: true, error: null };
}
