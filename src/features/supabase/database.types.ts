export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string;
          avatar_url: string | null;
          english_level: "A1" | "A2" | "B1" | "TOEIC";
          target_level: "A1" | "A2" | "B1" | "TOEIC";
          learning_purpose: string | null;
          timezone: string;
          onboarding_completed: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string;
          avatar_url?: string | null;
          english_level?: "A1" | "A2" | "B1" | "TOEIC";
          target_level?: "A1" | "A2" | "B1" | "TOEIC";
          learning_purpose?: string | null;
          timezone?: string;
          onboarding_completed?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          display_name?: string;
          avatar_url?: string | null;
          english_level?: "A1" | "A2" | "B1" | "TOEIC";
          target_level?: "A1" | "A2" | "B1" | "TOEIC";
          learning_purpose?: string | null;
          timezone?: string;
          onboarding_completed?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_preferences: {
        Row: {
          user_id: string;
          daily_new_words_goal: number;
          daily_review_goal: number;
          daily_study_minutes: number;
          preferred_learning_modes: string[];
          pronunciation_accent: "en-US" | "en-GB";
          preferred_topics: string[];
          target_exam: string | null;
          notification_preferences: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          daily_new_words_goal?: number;
          daily_review_goal?: number;
          daily_study_minutes?: number;
          preferred_learning_modes?: string[];
          pronunciation_accent?: "en-US" | "en-GB";
          preferred_topics?: string[];
          target_exam?: string | null;
          notification_preferences?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          daily_new_words_goal?: number;
          daily_review_goal?: number;
          daily_study_minutes?: number;
          preferred_learning_modes?: string[];
          pronunciation_accent?: "en-US" | "en-GB";
          preferred_topics?: string[];
          target_exam?: string | null;
          notification_preferences?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      learning_records: {
        Row: {
          id: string;
          user_id: string;
          vocabulary_id: string;
          status: "new" | "learning" | "reviewing" | "mastered";
          first_studied_at: string | null;
          last_reviewed_at: string | null;
          next_review_at: string | null;
          review_count: number;
          correct_count: number;
          incorrect_count: number;
          interval_days: number;
          consecutive_successes: number;
          last_rating: "again" | "hard" | "good" | "easy" | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          vocabulary_id: string;
          status?: "new" | "learning" | "reviewing" | "mastered";
          first_studied_at?: string | null;
          last_reviewed_at?: string | null;
          next_review_at?: string | null;
          review_count?: number;
          correct_count?: number;
          incorrect_count?: number;
          interval_days?: number;
          consecutive_successes?: number;
          last_rating?: "again" | "hard" | "good" | "easy" | null;
          updated_at?: string;
        };
        Update: {
          status?: "new" | "learning" | "reviewing" | "mastered";
          first_studied_at?: string | null;
          last_reviewed_at?: string | null;
          next_review_at?: string | null;
          review_count?: number;
          correct_count?: number;
          incorrect_count?: number;
          interval_days?: number;
          consecutive_successes?: number;
          last_rating?: "again" | "hard" | "good" | "easy" | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      learning_events: {
        Row: {
          id: string;
          user_id: string;
          vocabulary_id: string;
          meaning_id: string | null;
          event_type: "flashcard" | "review" | "quiz" | "lesson";
          rating: "again" | "hard" | "good" | "easy" | null;
          is_correct: boolean | null;
          duration_ms: number;
          xp_earned: number;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id: string;
          user_id: string;
          vocabulary_id: string;
          meaning_id?: string | null;
          event_type: "flashcard" | "review" | "quiz" | "lesson";
          rating?: "again" | "hard" | "good" | "easy" | null;
          is_correct?: boolean | null;
          duration_ms?: number;
          xp_earned?: number;
          metadata?: Json;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      notebook_entries: {
        Row: {
          id: string;
          user_id: string;
          vocabulary_id: string;
          note: string;
          saved_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          vocabulary_id: string;
          note?: string;
          saved_at?: string;
          updated_at?: string;
        };
        Update: {
          note?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      notebook_collections: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          description: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          description?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          description?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      notebook_collection_items: {
        Row: {
          collection_id: string;
          vocabulary_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          collection_id: string;
          vocabulary_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      study_sessions: {
        Row: {
          id: string;
          user_id: string;
          session_type: "flashcard" | "review" | "quiz" | "lesson";
          source: string;
          vocabulary_ids: string[];
          current_position: number;
          status: "active" | "completed" | "abandoned";
          started_at: string;
          completed_at: string | null;
          duration_seconds: number;
          session_state: Json;
        };
        Insert: {
          id: string;
          user_id: string;
          session_type: "flashcard" | "review" | "quiz" | "lesson";
          source: string;
          vocabulary_ids: string[];
          current_position?: number;
          status?: "active" | "completed" | "abandoned";
          started_at?: string;
          completed_at?: string | null;
          duration_seconds?: number;
          session_state?: Json;
        };
        Update: {
          vocabulary_ids?: string[];
          current_position?: number;
          status?: "active" | "completed" | "abandoned";
          completed_at?: string | null;
          duration_seconds?: number;
          session_state?: Json;
        };
        Relationships: [];
      };
      quiz_attempts: {
        Row: {
          id: string;
          user_id: string;
          quiz_type: string;
          total_questions: number;
          correct_answers: number;
          incorrect_answers: number;
          skipped_answers: number;
          duration_seconds: number;
          xp_earned: number;
          title: string;
          seed: number;
          started_at: string;
          completed_at: string;
        };
        Insert: {
          id: string;
          user_id: string;
          quiz_type: string;
          total_questions: number;
          correct_answers: number;
          incorrect_answers: number;
          skipped_answers?: number;
          duration_seconds?: number;
          xp_earned?: number;
          title: string;
          seed: number;
          started_at?: string;
          completed_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      quiz_answers: {
        Row: {
          id: string;
          attempt_id: string;
          user_id: string;
          question_id: string;
          vocabulary_id: string;
          meaning_id: string | null;
          question_type: string;
          prompt: string;
          selected_answer: string;
          correct_answer: string;
          explanation: string | null;
          is_correct: boolean;
          is_skipped: boolean;
          response_time_ms: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          attempt_id: string;
          user_id: string;
          question_id: string;
          vocabulary_id: string;
          meaning_id?: string | null;
          question_type: string;
          prompt: string;
          selected_answer: string;
          correct_answer: string;
          explanation?: string | null;
          is_correct: boolean;
          is_skipped?: boolean;
          response_time_ms?: number;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      daily_activity: {
        Row: {
          user_id: string;
          activity_date: string;
          new_words_studied: number;
          words_reviewed: number;
          quiz_questions_answered: number;
          correct_answers: number;
          study_seconds: number;
          xp_earned: number;
          sessions_count: number;
        };
        Insert: {
          user_id: string;
          activity_date: string;
          new_words_studied?: number;
          words_reviewed?: number;
          quiz_questions_answered?: number;
          correct_answers?: number;
          study_seconds?: number;
          xp_earned?: number;
          sessions_count?: number;
        };
        Update: {
          new_words_studied?: number;
          words_reviewed?: number;
          quiz_questions_answered?: number;
          correct_answers?: number;
          study_seconds?: number;
          xp_earned?: number;
          sessions_count?: number;
        };
        Relationships: [];
      };
      achievements: {
        Row: {
          id: string;
          code: string;
          name: string;
          description: string;
          icon: string;
          criteria: Json;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          description: string;
          icon: string;
          criteria: Json;
        };
        Update: never;
        Relationships: [];
      };
      user_achievements: {
        Row: {
          user_id: string;
          achievement_id: string;
          unlocked_at: string;
        };
        Insert: {
          user_id: string;
          achievement_id: string;
          unlocked_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      placement_test_attempts: {
        Row: {
          id: string;
          user_id: string;
          estimated_level: "A1" | "A2" | "B1" | "TOEIC";
          score: number;
          total_questions: number;
          assessment_details: Json;
          completed_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          estimated_level: "A1" | "A2" | "B1" | "TOEIC";
          score: number;
          total_questions: number;
          assessment_details?: Json;
          completed_at?: string;
        };
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      record_learning_review_tx: {
        Args: {
          p_event_id: string;
          p_vocabulary_id: string;
          p_meaning_id: string | null;
          p_event_type: string;
          p_rating: string;
          p_status: string;
          p_first_studied_at: string;
          p_last_reviewed_at: string;
          p_next_review_at: string;
          p_review_count: number;
          p_correct_count: number;
          p_incorrect_count: number;
          p_interval_days: number;
          p_consecutive_successes: number;
          p_xp_earned: number;
          p_activity_date: string;
          p_is_new_word: boolean;
          p_duration_ms?: number;
          p_metadata?: Json;
        };
        Returns: Json;
      };
      submit_quiz_attempt_tx: {
        Args: {
          p_attempt_id: string;
          p_quiz_type: string;
          p_title: string;
          p_seed: number;
          p_total_questions: number;
          p_correct_answers: number;
          p_incorrect_answers: number;
          p_skipped_answers: number;
          p_duration_seconds: number;
          p_xp_earned: number;
          p_activity_date: string;
          p_answers: Json;
          p_record_updates: Json;
        };
        Returns: Json;
      };
      complete_study_session_tx: {
        Args: {
          p_session_id: string;
          p_event_id: string;
          p_xp_earned: number;
          p_words_count: number;
          p_duration_seconds: number;
          p_activity_date: string;
          p_session_state: Json;
        };
        Returns: Json;
      };
      get_user_dashboard_summary: {
        Args: {
          p_now?: string;
        };
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
