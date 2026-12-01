-- Standalone PostgreSQL Schema for VocabUp (NestJS + Prisma Backend)
-- Supabase is used ONLY as PostgreSQL Database (NO Supabase Auth, NO auth.users, NO auth.uid()).
-- Note: Safe & idempotent for fresh PostgreSQL databases or migrating away from Supabase Auth FKs.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Remove legacy Supabase Auth trigger & functions if present
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;
DROP FUNCTION IF EXISTS public.record_learning_review_tx(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, INTEGER, INTEGER, DOUBLE PRECISION, INTEGER, INTEGER, DATE, BOOLEAN, INTEGER, JSONB) CASCADE;
DROP FUNCTION IF EXISTS public.submit_quiz_attempt_tx(TEXT, TEXT, TEXT, BIGINT, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, DATE, JSONB, JSONB) CASCADE;
DROP FUNCTION IF EXISTS public.complete_study_session_tx(TEXT, TEXT, INTEGER, INTEGER, INTEGER, DATE, JSONB) CASCADE;
DROP FUNCTION IF EXISTS public.get_user_dashboard_summary(TIMESTAMPTZ) CASCADE;

-- 2. Shared updated_at trigger function (pure public schema, no auth.* dependency)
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

-- 3. Custom Auth & Session Tables owned by NestJS Backend
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'learner' CHECK (role IN ('learner')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.oauth_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('google')),
  provider_account_id TEXT NOT NULL,
  email TEXT NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (provider, provider_account_id),
  UNIQUE (user_id, provider)
);

CREATE TABLE IF NOT EXISTS public.refresh_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  family_id UUID NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  user_agent TEXT,
  ip_address TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.password_resets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 4. VocabUp Domain Tables (referencing public.users instead of auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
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
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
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
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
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
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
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
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  vocabulary_id TEXT NOT NULL CHECK (char_length(vocabulary_id) > 0),
  note TEXT NOT NULL DEFAULT '',
  saved_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (user_id, vocabulary_id)
);

CREATE TABLE IF NOT EXISTS public.notebook_collections (
  id TEXT PRIMARY KEY CHECK (char_length(id) > 0),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS public.notebook_collection_items (
  collection_id TEXT NOT NULL,
  vocabulary_id TEXT NOT NULL CHECK (char_length(vocabulary_id) > 0),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (collection_id, vocabulary_id),
  FOREIGN KEY (collection_id, user_id)
    REFERENCES public.notebook_collections(id, user_id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.study_sessions (
  id TEXT PRIMARY KEY CHECK (char_length(id) > 0),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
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
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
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
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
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
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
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
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  achievement_id UUID NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (user_id, achievement_id)
);

CREATE TABLE IF NOT EXISTS public.placement_test_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  estimated_level TEXT NOT NULL CHECK (estimated_level IN ('A1', 'A2', 'B1', 'TOEIC')),
  score INTEGER NOT NULL CHECK (score >= 0),
  total_questions INTEGER NOT NULL CHECK (total_questions > 0),
  assessment_details JSONB NOT NULL DEFAULT '{}'::JSONB,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 5. Indexes
CREATE INDEX IF NOT EXISTS idx_oauth_accounts_user_id ON public.oauth_accounts (user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_sessions_user_id ON public.refresh_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_sessions_family_id ON public.refresh_sessions (family_id);
CREATE INDEX IF NOT EXISTS idx_refresh_sessions_expires_at ON public.refresh_sessions (expires_at);
CREATE INDEX IF NOT EXISTS idx_password_resets_user_id ON public.password_resets (user_id);
CREATE INDEX IF NOT EXISTS idx_learning_records_due ON public.learning_records (user_id, next_review_at) WHERE next_review_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_learning_records_status ON public.learning_records (user_id, status);
CREATE INDEX IF NOT EXISTS idx_learning_events_user_created ON public.learning_events (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notebook_entries_user_saved ON public.notebook_entries (user_id, saved_at DESC);
CREATE INDEX IF NOT EXISTS idx_study_sessions_user_status ON public.study_sessions (user_id, status, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_completed ON public.quiz_attempts (user_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_quiz_answers_attempt ON public.quiz_answers (attempt_id);
CREATE INDEX IF NOT EXISTS idx_daily_activity_user_date ON public.daily_activity (user_id, activity_date DESC);
CREATE INDEX IF NOT EXISTS idx_placement_user_completed ON public.placement_test_attempts (user_id, completed_at DESC);

-- 6. If migrating an existing DB that had FK constraints to auth.users, drop old auth.users FKs cleanly
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT tc.table_schema, tc.table_name, tc.constraint_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.referential_constraints rc
      ON tc.constraint_name = rc.constraint_name AND tc.constraint_schema = rc.constraint_schema
    JOIN information_schema.constraint_column_usage ccu
      ON rc.unique_constraint_name = ccu.constraint_name AND rc.unique_constraint_schema = ccu.constraint_schema
    WHERE tc.table_schema = 'public'
      AND ccu.table_schema = 'auth'
      AND ccu.table_name = 'users'
  LOOP
    EXECUTE format('ALTER TABLE %I.%I DROP CONSTRAINT IF EXISTS %I', r.table_schema, r.table_name, r.constraint_name);
  END LOOP;
END $$;

-- 7. Remove auth.uid()-dependent RLS policies and lock down direct PostgREST access from anon/authenticated
DO $$
DECLARE
  tbl TEXT;
  pol RECORD;
  tables TEXT[] := ARRAY[
    'users', 'oauth_accounts', 'refresh_sessions', 'password_resets',
    'profiles', 'user_preferences', 'learning_records', 'learning_events',
    'notebook_entries', 'notebook_collections', 'notebook_collection_items',
    'study_sessions', 'quiz_attempts', 'quiz_answers', 'daily_activity',
    'achievements', 'user_achievements', 'placement_test_attempts'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    FOR pol IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
    END LOOP;
    -- Deny all direct PostgREST anon/authenticated client access; NestJS connects via PostgreSQL DATABASE_URL.
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', tbl);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM authenticated', tbl);
    END IF;
  END LOOP;
END $$;

-- 8. Updated_at triggers
DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_oauth_accounts_updated_at ON public.oauth_accounts;
CREATE TRIGGER trg_oauth_accounts_updated_at BEFORE UPDATE ON public.oauth_accounts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_user_preferences_updated_at ON public.user_preferences;
CREATE TRIGGER trg_user_preferences_updated_at BEFORE UPDATE ON public.user_preferences FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_learning_records_updated_at ON public.learning_records;
CREATE TRIGGER trg_learning_records_updated_at BEFORE UPDATE ON public.learning_records FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_notebook_entries_updated_at ON public.notebook_entries;
CREATE TRIGGER trg_notebook_entries_updated_at BEFORE UPDATE ON public.notebook_entries FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_notebook_collections_updated_at ON public.notebook_collections;
CREATE TRIGGER trg_notebook_collections_updated_at BEFORE UPDATE ON public.notebook_collections FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. Seed Achievements catalog idempotently
INSERT INTO public.achievements (code, name, description, icon, criteria)
VALUES
  ('first_word', 'Khởi đầu mới', 'Học thành công từ vựng đầu tiên trên VocabUp', 'sparkles', '{"learnedCount": 1}'),
  ('words_10', 'Mười bước đầu tiên', 'Đạt mốc 10 từ vựng đã học', 'book-open', '{"learnedCount": 10}'),
  ('words_100', 'Người tích lũy tri thức', 'Đạt mốc 100 từ vựng đã học', 'library', '{"learnedCount": 100}'),
  ('words_500', 'Bậc thầy từ vựng', 'Đạt mốc 500 từ vựng đã học', 'award', '{"learnedCount": 500}'),
  ('first_quiz', 'Thử sức đầu tiên', 'Hoàn thành bài Quiz đầu tiên', 'clipboard-check', '{"quizCount": 1}'),
  ('quiz_sharpshooter', 'Bách phát bách trúng', 'Đạt từ 80% trở lên trong một bài Quiz', 'target', '{"minAccuracy": 80}'),
  ('reviews_100', 'Kỷ luật ôn tập', 'Hoàn thành 100 lượt ôn tập & flashcard', 'rotate-ccw', '{"reviewEvents": 100}'),
  ('notebook_collector', 'Nhà sưu tầm ngôn ngữ', 'Lưu ít nhất 5 từ vào Sổ tay cá nhân', 'bookmark', '{"savedCount": 5}')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  icon = EXCLUDED.icon,
  criteria = EXCLUDED.criteria;
