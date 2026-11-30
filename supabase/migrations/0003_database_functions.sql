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
