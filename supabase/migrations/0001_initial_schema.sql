-- 0001_initial_schema.sql
-- VocabUp personalized learning schema.
-- Note: Static vocabulary entries live in public/data/vocabup-vocabulary.json and are referenced by vocabulary_id/meaning_id.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT 'Học viên VocabUp',
  avatar_url TEXT,
  english_level TEXT NOT NULL DEFAULT 'A1' CHECK (english_level IN ('A1', 'A2', 'B1', 'TOEIC')),
  target_level TEXT NOT NULL DEFAULT 'B1' CHECK (target_level IN ('A1', 'A2', 'B1', 'TOEIC')),
  learning_purpose TEXT DEFAULT 'general',
  timezone TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  daily_new_words_goal INTEGER NOT NULL DEFAULT 10 CHECK (daily_new_words_goal BETWEEN 1 AND 200),
  daily_review_goal INTEGER NOT NULL DEFAULT 20 CHECK (daily_review_goal BETWEEN 1 AND 500),
  daily_study_minutes INTEGER NOT NULL DEFAULT 15 CHECK (daily_study_minutes BETWEEN 5 AND 240),
  preferred_learning_modes TEXT[] NOT NULL DEFAULT ARRAY['flashcard', 'quiz', 'review']::TEXT[],
  pronunciation_accent TEXT NOT NULL DEFAULT 'en-US' CHECK (pronunciation_accent IN ('en-US', 'en-GB')),
  preferred_topics TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  target_exam TEXT DEFAULT 'none',
  notification_preferences JSONB NOT NULL DEFAULT '{"dailyReminder": true, "reviewAlerts": true}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.learning_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vocabulary_id TEXT NOT NULL CHECK (char_length(vocabulary_id) > 0),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'learning', 'reviewing', 'mastered')),
  first_studied_at TIMESTAMPTZ,
  last_reviewed_at TIMESTAMPTZ,
  next_review_at TIMESTAMPTZ,
  review_count INTEGER NOT NULL DEFAULT 0 CHECK (review_count >= 0),
  correct_count INTEGER NOT NULL DEFAULT 0 CHECK (correct_count >= 0),
  incorrect_count INTEGER NOT NULL DEFAULT 0 CHECK (incorrect_count >= 0),
  interval_days DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (interval_days >= 0),
  consecutive_successes INTEGER NOT NULL DEFAULT 0 CHECK (consecutive_successes >= 0),
  last_rating TEXT CHECK (last_rating IN ('again', 'hard', 'good', 'easy') OR last_rating IS NULL),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (user_id, vocabulary_id)
);

CREATE TABLE IF NOT EXISTS public.learning_events (
  id TEXT PRIMARY KEY CHECK (char_length(id) > 0),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vocabulary_id TEXT NOT NULL CHECK (char_length(vocabulary_id) > 0),
  meaning_id TEXT,
  event_type TEXT NOT NULL CHECK (event_type IN ('flashcard', 'review', 'quiz', 'lesson')),
  rating TEXT CHECK (rating IN ('again', 'hard', 'good', 'easy') OR rating IS NULL),
  is_correct BOOLEAN,
  duration_ms INTEGER NOT NULL DEFAULT 0 CHECK (duration_ms >= 0),
  xp_earned INTEGER NOT NULL DEFAULT 0 CHECK (xp_earned >= 0),
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.notebook_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vocabulary_id TEXT NOT NULL CHECK (char_length(vocabulary_id) > 0),
  note TEXT NOT NULL DEFAULT '',
  saved_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (user_id, vocabulary_id)
);

CREATE TABLE IF NOT EXISTS public.notebook_collections (
  id TEXT PRIMARY KEY CHECK (char_length(id) > 0),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS public.notebook_collection_items (
  collection_id TEXT NOT NULL,
  vocabulary_id TEXT NOT NULL CHECK (char_length(vocabulary_id) > 0),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (collection_id, vocabulary_id),
  FOREIGN KEY (collection_id, user_id)
    REFERENCES public.notebook_collections(id, user_id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.study_sessions (
  id TEXT PRIMARY KEY CHECK (char_length(id) > 0),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_type TEXT NOT NULL CHECK (session_type IN ('flashcard', 'review', 'quiz', 'lesson')),
  source TEXT NOT NULL DEFAULT 'all',
  vocabulary_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  current_position INTEGER NOT NULL DEFAULT 0 CHECK (current_position >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'abandoned')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  completed_at TIMESTAMPTZ,
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  session_state JSONB NOT NULL DEFAULT '{}'::JSONB
);

CREATE TABLE IF NOT EXISTS public.quiz_attempts (
  id TEXT PRIMARY KEY CHECK (char_length(id) > 0),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  quiz_type TEXT NOT NULL DEFAULT 'mix',
  title TEXT NOT NULL DEFAULT 'Quiz VocabUp',
  seed BIGINT NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL CHECK (total_questions >= 0),
  correct_answers INTEGER NOT NULL CHECK (correct_answers >= 0),
  incorrect_answers INTEGER NOT NULL CHECK (incorrect_answers >= 0),
  skipped_answers INTEGER NOT NULL DEFAULT 0 CHECK (skipped_answers >= 0),
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  xp_earned INTEGER NOT NULL DEFAULT 0 CHECK (xp_earned >= 0),
  started_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  completed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS public.quiz_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  vocabulary_id TEXT NOT NULL CHECK (char_length(vocabulary_id) > 0),
  meaning_id TEXT,
  question_type TEXT NOT NULL,
  prompt TEXT NOT NULL,
  selected_answer TEXT NOT NULL,
  correct_answer TEXT NOT NULL,
  explanation TEXT,
  is_correct BOOLEAN NOT NULL,
  is_skipped BOOLEAN NOT NULL DEFAULT FALSE,
  response_time_ms INTEGER NOT NULL DEFAULT 0 CHECK (response_time_ms >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  FOREIGN KEY (attempt_id, user_id)
    REFERENCES public.quiz_attempts(id, user_id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.daily_activity (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_date DATE NOT NULL,
  new_words_studied INTEGER NOT NULL DEFAULT 0 CHECK (new_words_studied >= 0),
  words_reviewed INTEGER NOT NULL DEFAULT 0 CHECK (words_reviewed >= 0),
  quiz_questions_answered INTEGER NOT NULL DEFAULT 0 CHECK (quiz_questions_answered >= 0),
  correct_answers INTEGER NOT NULL DEFAULT 0 CHECK (correct_answers >= 0),
  study_seconds INTEGER NOT NULL DEFAULT 0 CHECK (study_seconds >= 0),
  xp_earned INTEGER NOT NULL DEFAULT 0 CHECK (xp_earned >= 0),
  sessions_count INTEGER NOT NULL DEFAULT 0 CHECK (sessions_count >= 0),
  PRIMARY KEY (user_id, activity_date)
);

CREATE TABLE IF NOT EXISTS public.achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'trophy',
  criteria JSONB NOT NULL DEFAULT '{}'::JSONB
);

CREATE TABLE IF NOT EXISTS public.user_achievements (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  achievement_id UUID NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (user_id, achievement_id)
);

CREATE TABLE IF NOT EXISTS public.placement_test_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  estimated_level TEXT NOT NULL CHECK (estimated_level IN ('A1', 'A2', 'B1', 'TOEIC')),
  score INTEGER NOT NULL CHECK (score >= 0),
  total_questions INTEGER NOT NULL CHECK (total_questions > 0),
  assessment_details JSONB NOT NULL DEFAULT '{}'::JSONB,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Performance indexes
CREATE INDEX IF NOT EXISTS idx_learning_records_due
  ON public.learning_records (user_id, next_review_at)
  WHERE next_review_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_learning_records_status
  ON public.learning_records (user_id, status);

CREATE INDEX IF NOT EXISTS idx_learning_records_incorrect
  ON public.learning_records (user_id, incorrect_count DESC)
  WHERE incorrect_count > 0;

CREATE INDEX IF NOT EXISTS idx_learning_events_user_created
  ON public.learning_events (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notebook_entries_user_saved
  ON public.notebook_entries (user_id, saved_at DESC);

CREATE INDEX IF NOT EXISTS idx_study_sessions_user_status
  ON public.study_sessions (user_id, status, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_completed
  ON public.quiz_attempts (user_id, completed_at DESC);

CREATE INDEX IF NOT EXISTS idx_quiz_answers_attempt
  ON public.quiz_answers (attempt_id);

CREATE INDEX IF NOT EXISTS idx_daily_activity_user_date
  ON public.daily_activity (user_id, activity_date DESC);

CREATE INDEX IF NOT EXISTS idx_placement_user_completed
  ON public.placement_test_attempts (user_id, completed_at DESC);

-- Updated_at triggers
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_user_preferences_updated_at ON public.user_preferences;
CREATE TRIGGER trg_user_preferences_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_learning_records_updated_at ON public.learning_records;
CREATE TRIGGER trg_learning_records_updated_at
  BEFORE UPDATE ON public.learning_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_notebook_entries_updated_at ON public.notebook_entries;
CREATE TRIGGER trg_notebook_entries_updated_at
  BEFORE UPDATE ON public.notebook_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_notebook_collections_updated_at ON public.notebook_collections;
CREATE TRIGGER trg_notebook_collections_updated_at
  BEFORE UPDATE ON public.notebook_collections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Storage bucket for user avatars
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;
