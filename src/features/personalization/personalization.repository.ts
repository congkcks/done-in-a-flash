import type {
  AdaptiveQuizPlan,
  DailyLearningPlan,
  OnboardingInput,
  PersonalizationPreferences,
  PlacementTestResult,
  UserProfile,
  VocabularyRecommendation,
} from "@/features/personalization/personalization.types";
import type { GeneratedQuiz } from "@/features/quiz/quiz.repository";

export interface PersonalizationRepository {
  getProfile(): UserProfile;
  updateProfile(partial: Partial<UserProfile>): Promise<UserProfile>;
  getPreferences(): PersonalizationPreferences;
  updatePreferences(partial: Partial<PersonalizationPreferences>): Promise<PersonalizationPreferences>;
  completeOnboarding(input: OnboardingInput): Promise<{
    profile: UserProfile;
    preferences: PersonalizationPreferences;
  }>;
  getRecommendations(limit?: number): VocabularyRecommendation[];
  getDailyPlan(): DailyLearningPlan;
  getPlacementHistory(): PlacementTestResult[];
  savePlacementResult(result: PlacementTestResult): Promise<PlacementTestResult>;
  generateAdaptiveQuiz(options?: { count?: number; seed?: number }): {
    plan: AdaptiveQuizPlan;
    quiz: GeneratedQuiz;
  };
  exportUserData(): Promise<string>;
}
