-- VocabUp Consolidated Supabase Setup Script
-- Synchronized with supabase/migrations/0001..0004.
-- Execute this entire script once in the Supabase SQL Editor on a new project.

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

-- 0002_security_policies.sql
-- Row Level Security (RLS) policies for all VocabUp user-owned tables and avatar storage.

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notebook_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notebook_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notebook_collection_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.placement_test_attempts ENABLE ROW LEVEL SECURITY;

-- profiles
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
CREATE POLICY profiles_insert_own ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- user_preferences
DROP POLICY IF EXISTS preferences_select_own ON public.user_preferences;
CREATE POLICY preferences_select_own ON public.user_preferences
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS preferences_insert_own ON public.user_preferences;
CREATE POLICY preferences_insert_own ON public.user_preferences
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS preferences_update_own ON public.user_preferences;
CREATE POLICY preferences_update_own ON public.user_preferences
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- learning_records
DROP POLICY IF EXISTS learning_records_all_own ON public.learning_records;
CREATE POLICY learning_records_all_own ON public.learning_records
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- learning_events (append & read & delete on reset)
DROP POLICY IF EXISTS learning_events_select_own ON public.learning_events;
CREATE POLICY learning_events_select_own ON public.learning_events
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS learning_events_insert_own ON public.learning_events;
CREATE POLICY learning_events_insert_own ON public.learning_events
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS learning_events_delete_own ON public.learning_events;
CREATE POLICY learning_events_delete_own ON public.learning_events
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- notebook_entries
DROP POLICY IF EXISTS notebook_entries_all_own ON public.notebook_entries;
CREATE POLICY notebook_entries_all_own ON public.notebook_entries
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- notebook_collections
DROP POLICY IF EXISTS notebook_collections_all_own ON public.notebook_collections;
CREATE POLICY notebook_collections_all_own ON public.notebook_collections
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- notebook_collection_items (must own item AND target collection)
DROP POLICY IF EXISTS notebook_collection_items_select_own ON public.notebook_collection_items;
CREATE POLICY notebook_collection_items_select_own ON public.notebook_collection_items
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS notebook_collection_items_insert_own ON public.notebook_collection_items;
CREATE POLICY notebook_collection_items_insert_own ON public.notebook_collection_items
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.notebook_collections c
      WHERE c.id = collection_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS notebook_collection_items_delete_own ON public.notebook_collection_items;
CREATE POLICY notebook_collection_items_delete_own ON public.notebook_collection_items
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- study_sessions
DROP POLICY IF EXISTS study_sessions_all_own ON public.study_sessions;
CREATE POLICY study_sessions_all_own ON public.study_sessions
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- quiz_attempts
DROP POLICY IF EXISTS quiz_attempts_select_own ON public.quiz_attempts;
CREATE POLICY quiz_attempts_select_own ON public.quiz_attempts
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS quiz_attempts_insert_own ON public.quiz_attempts;
CREATE POLICY quiz_attempts_insert_own ON public.quiz_attempts
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS quiz_attempts_delete_own ON public.quiz_attempts;
CREATE POLICY quiz_attempts_delete_own ON public.quiz_attempts
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- quiz_answers (must belong to user AND user's own attempt)
DROP POLICY IF EXISTS quiz_answers_select_own ON public.quiz_answers;
CREATE POLICY quiz_answers_select_own ON public.quiz_answers
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS quiz_answers_insert_own ON public.quiz_answers;
CREATE POLICY quiz_answers_insert_own ON public.quiz_answers
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.quiz_attempts a
      WHERE a.id = attempt_id AND a.user_id = auth.uid()
    )
  );

-- daily_activity
DROP POLICY IF EXISTS daily_activity_all_own ON public.daily_activity;
CREATE POLICY daily_activity_all_own ON public.daily_activity
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- achievements (shared catalog: read-only for authenticated users)
DROP POLICY IF EXISTS achievements_read_authenticated ON public.achievements;
CREATE POLICY achievements_read_authenticated ON public.achievements
  FOR SELECT TO authenticated USING (true);

-- user_achievements
DROP POLICY IF EXISTS user_achievements_select_own ON public.user_achievements;
CREATE POLICY user_achievements_select_own ON public.user_achievements
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS user_achievements_insert_own ON public.user_achievements;
CREATE POLICY user_achievements_insert_own ON public.user_achievements
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS user_achievements_delete_own ON public.user_achievements;
CREATE POLICY user_achievements_delete_own ON public.user_achievements
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- placement_test_attempts
DROP POLICY IF EXISTS placement_select_own ON public.placement_test_attempts;
CREATE POLICY placement_select_own ON public.placement_test_attempts
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS placement_insert_own ON public.placement_test_attempts;
CREATE POLICY placement_insert_own ON public.placement_test_attempts
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS placement_delete_own ON public.placement_test_attempts;
CREATE POLICY placement_delete_own ON public.placement_test_attempts
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Avatar Storage Policies
DROP POLICY IF EXISTS avatar_public_read ON storage.objects;
CREATE POLICY avatar_public_read ON storage.objects
  FOR SELECT USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS avatar_owner_insert ON storage.objects;
CREATE POLICY avatar_owner_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS avatar_owner_update ON storage.objects;
CREATE POLICY avatar_owner_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS avatar_owner_delete ON storage.objects;
CREATE POLICY avatar_owner_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 0003_database_functions.sql
-- Profile initialization trigger and transactional, idempotent RPC functions.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_display_name TEXT;
  v_level TEXT;
BEGIN
  v_display_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'Học viên VocabUp'
  );

  v_level := COALESCE(NEW.raw_user_meta_data ->> 'english_level', 'A1');
  IF v_level NOT IN ('A1', 'A2', 'B1', 'TOEIC') THEN
    v_level := 'A1';
  END IF;

  INSERT INTO public.profiles (id, display_name, english_level, target_level, onboarding_completed)
  VALUES (NEW.id, v_display_name, v_level, CASE WHEN v_level = 'B1' THEN 'TOEIC' ELSE 'B1' END, FALSE)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.notebook_collections (id, user_id, name, description)
  VALUES
    (NEW.id::TEXT || ':col-important', NEW.id, 'Từ vựng trọng tâm', 'Các từ cần ghi nhớ ưu tiên'),
    (NEW.id::TEXT || ':col-toeic', NEW.id, 'Ôn thi TOEIC', 'Từ vựng công sở & thương mại')
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.evaluate_user_achievements(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_learned_count INTEGER := 0;
  v_review_count INTEGER := 0;
  v_quiz_count INTEGER := 0;
  v_high_quiz_count INTEGER := 0;
  v_saved_count INTEGER := 0;
BEGIN
  SELECT COUNT(*) INTO v_learned_count
  FROM public.learning_records
  WHERE user_id = p_user_id AND (review_count > 0 OR correct_count > 0);

  SELECT COUNT(*) INTO v_review_count
  FROM public.learning_events
  WHERE user_id = p_user_id AND event_type IN ('review', 'flashcard');

  SELECT COUNT(*), COUNT(*) FILTER (WHERE total_questions > 0 AND (correct_answers::DOUBLE PRECISION / total_questions) >= 0.8)
  INTO v_quiz_count, v_high_quiz_count
  FROM public.quiz_attempts
  WHERE user_id = p_user_id;

  SELECT COUNT(*) INTO v_saved_count
  FROM public.notebook_entries
  WHERE user_id = p_user_id;

  INSERT INTO public.user_achievements (user_id, achievement_id)
  SELECT p_user_id, a.id
  FROM public.achievements a
  WHERE
    (a.code = 'first_word' AND v_learned_count >= 1) OR
    (a.code = 'words_10' AND v_learned_count >= 10) OR
    (a.code = 'words_100' AND v_learned_count >= 100) OR
    (a.code = 'words_500' AND v_learned_count >= 500) OR
    (a.code = 'first_quiz' AND v_quiz_count >= 1) OR
    (a.code = 'quiz_sharpshooter' AND v_high_quiz_count >= 1) OR
    (a.code = 'reviews_100' AND v_review_count >= 100) OR
    (a.code = 'notebook_collector' AND v_saved_count >= 5)
  ON CONFLICT (user_id, achievement_id) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_learning_review_tx(
  p_event_id TEXT,
  p_vocabulary_id TEXT,
  p_meaning_id TEXT,
  p_event_type TEXT,
  p_rating TEXT,
  p_status TEXT,
  p_first_studied_at TIMESTAMPTZ,
  p_last_reviewed_at TIMESTAMPTZ,
  p_next_review_at TIMESTAMPTZ,
  p_review_count INTEGER,
  p_correct_count INTEGER,
  p_incorrect_count INTEGER,
  p_interval_days DOUBLE PRECISION,
  p_consecutive_successes INTEGER,
  p_xp_earned INTEGER,
  p_activity_date DATE,
  p_is_new_word BOOLEAN,
  p_duration_ms INTEGER DEFAULT 0,
  p_metadata JSONB DEFAULT '{}'::JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_inserted_event_id TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  INSERT INTO public.learning_events (
    id, user_id, vocabulary_id, meaning_id, event_type, rating, is_correct, duration_ms, xp_earned, metadata
  )
  VALUES (
    p_event_id,
    v_user_id,
    p_vocabulary_id,
    p_meaning_id,
    p_event_type,
    p_rating,
    CASE WHEN p_rating IS NULL THEN NULL ELSE (p_rating <> 'again') END,
    GREATEST(0, COALESCE(p_duration_ms, 0)),
    GREATEST(0, COALESCE(p_xp_earned, 0)),
    COALESCE(p_metadata, '{}'::JSONB)
  )
  ON CONFLICT (id) DO NOTHING
  RETURNING id INTO v_inserted_event_id;

  IF v_inserted_event_id IS NULL THEN
    RETURN jsonb_build_object('duplicate', true, 'event_id', p_event_id);
  END IF;

  INSERT INTO public.learning_records (
    user_id, vocabulary_id, status, first_studied_at, last_reviewed_at, next_review_at,
    review_count, correct_count, incorrect_count, interval_days, consecutive_successes, last_rating
  )
  VALUES (
    v_user_id, p_vocabulary_id, p_status, p_first_studied_at, p_last_reviewed_at, p_next_review_at,
    p_review_count, p_correct_count, p_incorrect_count, p_interval_days, p_consecutive_successes, p_rating
  )
  ON CONFLICT (user_id, vocabulary_id) DO UPDATE SET
    status = CASE
      WHEN learning_records.last_reviewed_at IS NULL OR EXCLUDED.last_reviewed_at >= learning_records.last_reviewed_at
      THEN EXCLUDED.status ELSE learning_records.status END,
    first_studied_at = COALESCE(learning_records.first_studied_at, EXCLUDED.first_studied_at),
    last_reviewed_at = GREATEST(learning_records.last_reviewed_at, EXCLUDED.last_reviewed_at),
    next_review_at = CASE
      WHEN learning_records.last_reviewed_at IS NULL OR EXCLUDED.last_reviewed_at >= learning_records.last_reviewed_at
      THEN EXCLUDED.next_review_at ELSE learning_records.next_review_at END,
    review_count = GREATEST(learning_records.review_count, EXCLUDED.review_count),
    correct_count = GREATEST(learning_records.correct_count, EXCLUDED.correct_count),
    incorrect_count = GREATEST(learning_records.incorrect_count, EXCLUDED.incorrect_count),
    interval_days = CASE
      WHEN learning_records.last_reviewed_at IS NULL OR EXCLUDED.last_reviewed_at >= learning_records.last_reviewed_at
      THEN EXCLUDED.interval_days ELSE learning_records.interval_days END,
    consecutive_successes = CASE
      WHEN learning_records.last_reviewed_at IS NULL OR EXCLUDED.last_reviewed_at >= learning_records.last_reviewed_at
      THEN EXCLUDED.consecutive_successes ELSE learning_records.consecutive_successes END,
    last_rating = CASE
      WHEN learning_records.last_reviewed_at IS NULL OR EXCLUDED.last_reviewed_at >= learning_records.last_reviewed_at
      THEN EXCLUDED.last_rating ELSE learning_records.last_rating END;

  INSERT INTO public.daily_activity (
    user_id, activity_date, new_words_studied, words_reviewed, xp_earned, study_seconds
  )
  VALUES (
    v_user_id,
    p_activity_date,
    CASE WHEN p_is_new_word THEN 1 ELSE 0 END,
    CASE WHEN p_is_new_word THEN 0 ELSE 1 END,
    GREATEST(0, COALESCE(p_xp_earned, 0)),
    GREATEST(0, ROUND(COALESCE(p_duration_ms, 0) / 1000.0)::INTEGER)
  )
  ON CONFLICT (user_id, activity_date) DO UPDATE SET
    new_words_studied = daily_activity.new_words_studied + EXCLUDED.new_words_studied,
    words_reviewed = daily_activity.words_reviewed + EXCLUDED.words_reviewed,
    xp_earned = daily_activity.xp_earned + EXCLUDED.xp_earned,
    study_seconds = daily_activity.study_seconds + EXCLUDED.study_seconds;

  PERFORM public.evaluate_user_achievements(v_user_id);

  RETURN jsonb_build_object('duplicate', false, 'event_id', p_event_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_quiz_attempt_tx(
  p_attempt_id TEXT,
  p_quiz_type TEXT,
  p_title TEXT,
  p_seed BIGINT,
  p_total_questions INTEGER,
  p_correct_answers INTEGER,
  p_incorrect_answers INTEGER,
  p_skipped_answers INTEGER,
  p_duration_seconds INTEGER,
  p_xp_earned INTEGER,
  p_activity_date DATE,
  p_answers JSONB,
  p_record_updates JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_inserted_attempt TEXT;
  v_ans JSONB;
  v_rec JSONB;
  v_answer_count INTEGER := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  INSERT INTO public.quiz_attempts (
    id, user_id, quiz_type, title, seed, total_questions,
    correct_answers, incorrect_answers, skipped_answers, duration_seconds, xp_earned
  )
  VALUES (
    p_attempt_id, v_user_id, p_quiz_type, p_title, p_seed, p_total_questions,
    p_correct_answers, p_incorrect_answers, p_skipped_answers, p_duration_seconds, p_xp_earned
  )
  ON CONFLICT (id) DO NOTHING
  RETURNING id INTO v_inserted_attempt;

  IF v_inserted_attempt IS NULL THEN
    RETURN jsonb_build_object('duplicate', true, 'attempt_id', p_attempt_id);
  END IF;

  FOR v_ans IN SELECT * FROM jsonb_array_elements(COALESCE(p_answers, '[]'::JSONB))
  LOOP
    v_answer_count := v_answer_count + 1;
    INSERT INTO public.quiz_answers (
      attempt_id, user_id, question_id, vocabulary_id, meaning_id, question_type,
      prompt, selected_answer, correct_answer, explanation, is_correct, is_skipped
    )
    VALUES (
      p_attempt_id,
      v_user_id,
      v_ans ->> 'questionId',
      v_ans ->> 'vocabularyId',
      NULLIF(v_ans ->> 'meaningId', ''),
      v_ans ->> 'kind',
      v_ans ->> 'prompt',
      COALESCE(v_ans ->> 'userAnswer', ''),
      COALESCE(v_ans ->> 'correctAnswer', ''),
      NULLIF(v_ans ->> 'explanation', ''),
      COALESCE((v_ans ->> 'isCorrect')::BOOLEAN, FALSE),
      COALESCE((v_ans ->> 'skipped')::BOOLEAN, FALSE)
    );
  END LOOP;

  FOR v_rec IN SELECT * FROM jsonb_array_elements(COALESCE(p_record_updates, '[]'::JSONB))
  LOOP
    INSERT INTO public.learning_records (
      user_id, vocabulary_id, status, first_studied_at, last_reviewed_at, next_review_at,
      review_count, correct_count, incorrect_count, interval_days, consecutive_successes, last_rating
    )
    VALUES (
      v_user_id,
      v_rec ->> 'vocabularyId',
      v_rec ->> 'status',
      NULLIF(v_rec ->> 'firstStudiedAt', '')::TIMESTAMPTZ,
      NULLIF(v_rec ->> 'lastReviewedAt', '')::TIMESTAMPTZ,
      NULLIF(v_rec ->> 'nextReviewAt', '')::TIMESTAMPTZ,
      COALESCE((v_rec ->> 'reviewCount')::INTEGER, 0),
      COALESCE((v_rec ->> 'correctCount')::INTEGER, 0),
      COALESCE((v_rec ->> 'incorrectCount')::INTEGER, 0),
      COALESCE((v_rec ->> 'intervalDays')::DOUBLE PRECISION, 0),
      COALESCE((v_rec ->> 'consecutiveSuccesses')::INTEGER, 0),
      NULLIF(v_rec ->> 'lastRating', '')
    )
    ON CONFLICT (user_id, vocabulary_id) DO UPDATE SET
      status = EXCLUDED.status,
      first_studied_at = COALESCE(learning_records.first_studied_at, EXCLUDED.first_studied_at),
      last_reviewed_at = GREATEST(learning_records.last_reviewed_at, EXCLUDED.last_reviewed_at),
      next_review_at = EXCLUDED.next_review_at,
      review_count = GREATEST(learning_records.review_count, EXCLUDED.review_count),
      correct_count = GREATEST(learning_records.correct_count, EXCLUDED.correct_count),
      incorrect_count = GREATEST(learning_records.incorrect_count, EXCLUDED.incorrect_count),
      interval_days = EXCLUDED.interval_days,
      consecutive_successes = EXCLUDED.consecutive_successes;
  END LOOP;

  INSERT INTO public.daily_activity (
    user_id, activity_date, quiz_questions_answered, correct_answers, study_seconds, xp_earned, sessions_count
  )
  VALUES (
    v_user_id,
    p_activity_date,
    v_answer_count,
    GREATEST(0, p_correct_answers),
    GREATEST(0, p_duration_seconds),
    GREATEST(0, p_xp_earned),
    1
  )
  ON CONFLICT (user_id, activity_date) DO UPDATE SET
    quiz_questions_answered = daily_activity.quiz_questions_answered + EXCLUDED.quiz_questions_answered,
    correct_answers = daily_activity.correct_answers + EXCLUDED.correct_answers,
    study_seconds = daily_activity.study_seconds + EXCLUDED.study_seconds,
    xp_earned = daily_activity.xp_earned + EXCLUDED.xp_earned,
    sessions_count = daily_activity.sessions_count + 1;

  PERFORM public.evaluate_user_achievements(v_user_id);

  RETURN jsonb_build_object('duplicate', false, 'attempt_id', p_attempt_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_study_session_tx(
  p_session_id TEXT,
  p_event_id TEXT,
  p_xp_earned INTEGER,
  p_words_count INTEGER,
  p_duration_seconds INTEGER,
  p_activity_date DATE,
  p_session_state JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_existing_status TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT status INTO v_existing_status
  FROM public.study_sessions
  WHERE id = p_session_id AND user_id = v_user_id;

  IF v_existing_status = 'completed' THEN
    RETURN jsonb_build_object('already_completed', true, 'xp_awarded', 0);
  END IF;

  UPDATE public.study_sessions
  SET
    status = 'completed',
    completed_at = timezone('utc', now()),
    duration_seconds = GREATEST(0, p_duration_seconds),
    session_state = COALESCE(p_session_state, session_state)
  WHERE id = p_session_id AND user_id = v_user_id;

  IF p_xp_earned > 0 THEN
    INSERT INTO public.learning_events (
      id, user_id, vocabulary_id, event_type, xp_earned, duration_ms, metadata
    )
    VALUES (
      p_event_id, v_user_id, 'session:' || p_session_id, 'flashcard', p_xp_earned,
      GREATEST(0, p_duration_seconds) * 1000, p_session_state
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.daily_activity (
      user_id, activity_date, words_reviewed, xp_earned, study_seconds, sessions_count
    )
    VALUES (
      v_user_id, p_activity_date, GREATEST(0, p_words_count), p_xp_earned,
      GREATEST(0, p_duration_seconds), 1
    )
    ON CONFLICT (user_id, activity_date) DO UPDATE SET
      words_reviewed = daily_activity.words_reviewed + EXCLUDED.words_reviewed,
      xp_earned = daily_activity.xp_earned + EXCLUDED.xp_earned,
      study_seconds = daily_activity.study_seconds + EXCLUDED.study_seconds,
      sessions_count = daily_activity.sessions_count + 1;
  END IF;

  PERFORM public.evaluate_user_achievements(v_user_id);

  RETURN jsonb_build_object('already_completed', false, 'xp_awarded', GREATEST(0, p_xp_earned));
END;
$$;

CREATE OR REPLACE FUNCTION public.get_user_dashboard_summary(
  p_now TIMESTAMPTZ DEFAULT timezone('utc', now())
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_studied INTEGER := 0;
  v_learning INTEGER := 0;
  v_reviewing INTEGER := 0;
  v_mastered INTEGER := 0;
  v_due INTEGER := 0;
  v_saved INTEGER := 0;
  v_total_xp INTEGER := 0;
  v_quiz_count INTEGER := 0;
  v_avg_accuracy INTEGER := 0;
  v_best_accuracy INTEGER := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT
    COUNT(*) FILTER (WHERE review_count > 0 OR correct_count > 0 OR incorrect_count > 0),
    COUNT(*) FILTER (WHERE status = 'learning'),
    COUNT(*) FILTER (WHERE status = 'reviewing'),
    COUNT(*) FILTER (WHERE status = 'mastered'),
    COUNT(*) FILTER (WHERE next_review_at IS NOT NULL AND next_review_at <= p_now)
  INTO v_studied, v_learning, v_reviewing, v_mastered, v_due
  FROM public.learning_records
  WHERE user_id = v_user_id;

  SELECT COUNT(*) INTO v_saved FROM public.notebook_entries WHERE user_id = v_user_id;

  SELECT COALESCE(SUM(xp_earned), 0) INTO v_total_xp
  FROM public.daily_activity WHERE user_id = v_user_id;

  SELECT
    COUNT(*),
    COALESCE(ROUND(AVG(CASE WHEN total_questions > 0 THEN (correct_answers::DOUBLE PRECISION / total_questions) * 100 ELSE 0 END)), 0),
    COALESCE(MAX(CASE WHEN total_questions > 0 THEN ROUND((correct_answers::DOUBLE PRECISION / total_questions) * 100) ELSE 0 END), 0)
  INTO v_quiz_count, v_avg_accuracy, v_best_accuracy
  FROM public.quiz_attempts
  WHERE user_id = v_user_id;

  RETURN jsonb_build_object(
    'studied', v_studied,
    'learning', v_learning,
    'reviewing', v_reviewing,
    'mastered', v_mastered,
    'due', v_due,
    'saved', v_saved,
    'totalXp', v_total_xp,
    'quizCount', v_quiz_count,
    'averageAccuracy', v_avg_accuracy,
    'bestAccuracy', v_best_accuracy
  );
END;
$$;

-- 0004_achievements.sql
-- Seeds canonical personalized achievements catalog (idempotent).

INSERT INTO public.achievements (code, name, description, icon, criteria)
VALUES
  ('first_word', 'Bước khởi đầu', 'Học thành công từ vựng đầu tiên trên VocabUp.', 'sparkles', '{"type": "words_learned", "target": 1}'::JSONB),
  ('words_10', 'Khởi động vững vàng', 'Học ít nhất 10 từ vựng trong hệ thống.', 'book-open', '{"type": "words_learned", "target": 10}'::JSONB),
  ('words_100', 'Vốn từ 100+', 'Chạm mốc 100 từ vựng đã học.', 'layers', '{"type": "words_learned", "target": 100}'::JSONB),
  ('words_500', 'Bứt phá 500 từ', 'Học 500 từ vựng trong bộ VocabUp.', 'trophy', '{"type": "words_learned", "target": 500}'::JSONB),
  ('streak_7', 'Chuỗi 7 ngày liên tiếp', 'Duy trì thói quen học từ vựng suốt 7 ngày.', 'flame', '{"type": "streak_days", "target": 7}'::JSONB),
  ('streak_30', 'Kỷ luật 30 ngày', 'Duy trì chuỗi học liên tục 30 ngày.', 'flame', '{"type": "streak_days", "target": 30}'::JSONB),
  ('first_quiz', 'Bài kiểm tra đầu tiên', 'Hoàn thành bài kiểm tra Quiz đầu tiên.', 'clipboard-check', '{"type": "quiz_count", "target": 1}'::JSONB),
  ('quiz_sharpshooter', 'Chinh phục Quiz', 'Đạt từ 80% trở lên trong một bài kiểm tra Quiz.', 'award', '{"type": "quiz_accuracy", "target": 80}'::JSONB),
  ('reviews_100', 'Chuyên gia ôn tập', 'Hoàn thành 100 lượt ôn tập ngắt quãng.', 'rotate-ccw', '{"type": "review_count", "target": 100}'::JSONB),
  ('notebook_collector', 'Sổ tay chăm chỉ', 'Lưu ít nhất 5 từ vựng quan trọng vào sổ tay.', 'bookmark', '{"type": "saved_count", "target": 5}'::JSONB),
  ('daily_goal', 'Hoàn thành mục tiêu ngày', 'Đạt 100% mục tiêu từ vựng trong ngày.', 'target', '{"type": "daily_goal", "target": 1}'::JSONB)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  icon = EXCLUDED.icon,
  criteria = EXCLUDED.criteria;
