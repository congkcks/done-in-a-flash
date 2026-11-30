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
