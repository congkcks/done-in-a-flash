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
