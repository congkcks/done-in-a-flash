# VocabUp — Done in a Flash

Ứng dụng học từ vựng tiếng Anh tương tác (A1–TOEIC) xây dựng trên TanStack Start, React 19, Tailwind CSS v4, bộ dữ liệu chuẩn **VocabUp** (`vocabup-vocabulary.json` — 3.522 mục từ, 4.408 nghĩa & ví dụ song ngữ) và tích hợp sẵn **Supabase** (Auth, PostgreSQL + RLS + RPC, Storage, Edge Functions).

---

## 1. Chế độ hoạt động (Mock Mode vs Supabase Mode)

Ứng dụng tự động chọn chế độ dựa trên biến môi trường trong `.env.local` (không cần sửa source code):

- **Mock Mode (mặc định khi chưa cấu hình `VITE_SUPABASE_*`)**: Toàn bộ dữ liệu học tập, sổ tay, SRS, kế hoạch hằng ngày và Quiz chạy cục bộ trên `localStorage`.
- **Supabase Mode (khi đã điền `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_ANON_KEY`)**: Tự động kích hoạt xác thực Supabase thật, đồng bộ dữ liệu đa thiết bị và cho phép di chuyển tiến độ cục bộ lên Cloud.
- **Lỗi cấu hình / mất kết nối**: Hiển thị thông báo rõ ràng kèm nút thử lại, không âm thầm fallback về xác thực giả lập.

---

## 2. Hướng dẫn cài đặt Plug-and-Play với Supabase

### Bước 1: Tạo dự án Supabase
Truy cập [Supabase Dashboard](https://supabase.com/dashboard) và tạo một project mới.

### Bước 2: Khởi tạo Database Schema, RLS, Functions & Achievements
Bạn có thể chọn 1 trong 2 cách:

- **Cách A — Chạy 1 lần trong SQL Editor (Khuyến nghị):**
  1. Mở **SQL Editor** trên Supabase Dashboard.
  2. Dán toàn bộ nội dung file `supabase/setup.sql` và bấm **Run**.
  3. Lệnh này tự động tạo toàn bộ 14 bảng (`profiles`, `user_preferences`, `learning_records`, `learning_events`, `notebook_entries`, `notebook_collections`, `notebook_collection_items`, `study_sessions`, `quiz_attempts`, `quiz_answers`, `daily_activity`, `achievements`, `user_achievements`, `placement_test_attempts`), RLS policies, trigger khởi tạo người dùng `on_auth_user_created`, các RPC transaction chống trùng XP (`record_learning_review_tx`, `submit_quiz_attempt_tx`, `complete_study_session_tx`, `get_user_dashboard_summary`), bucket Storage `avatars` và danh mục thành tựu.

- **Cách B — Dùng Supabase CLI:**
  ```sh
  supabase link --project-ref YOUR_PROJECT_REF
  supabase db push
  ```

### Bước 3: Cấu hình biến môi trường
Sao chép `.env.example` thành `.env.local` và điền thông tin từ **Project Settings → API**:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
```

*(Tuyệt đối không đặt `service_role` key vào biến `VITE_*`).*

### Bước 4: Cấu hình Auth Site URL & Redirect URLs
Trong **Authentication → URL Configuration** trên Supabase Dashboard:
- **Site URL (Local):** `http://localhost:8080`
- **Additional Redirect URLs (Local):**
  - `http://localhost:8080/auth/callback`
  - `http://localhost:8080/reset-password`
- **Production:** thay bằng domain thật của bạn (ví dụ `https://your-domain.com/auth/callback` và `https://your-domain.com/reset-password`).

### Bước 5: (Tùy chọn) Deploy Edge Function xóa tài khoản
Nếu muốn kích hoạt luồng xóa tài khoản vĩnh viễn ở trang `/profile`:
```sh
supabase functions deploy delete-account
```

### Bước 6: Chạy ứng dụng
```sh
npm install
npm run dev
```

---

## 3. Kiến trúc Dữ liệu & Cá nhân hóa

- **Static Vocabulary Loader** (`src/features/vocabulary/vocabulary.loader.ts`): Tải lazy `/data/vocabup-vocabulary.json` (bản sao y nguyên của `vocabup-vocabulary.json`), xác thực schema, dựng chỉ mục O(1). Không đẩy 3.522 từ vựng lên Postgres; dữ liệu người dùng chỉ tham chiếu `vocabulary_id` và `meaning_id`.
- **Personalization Engine** (`src/features/personalization/`):
  - `recommendation.engine.ts`: Xếp hạng đề xuất có giải thích theo trọng số (Quá hạn ôn → Hay trả lời sai → Đang học → Phù hợp trình độ/chủ đề/TOEIC).
  - `daily-plan.engine.ts`: Sinh kế hoạch học hằng ngày theo quỹ thời gian và mục tiêu từ mới, luôn giữ nguyên toàn bộ từ quá hạn ôn.
  - `placement-test.engine.ts`: Kiểm tra đầu vào thích ứng trên tập từ A1–B1 (kèm ghi chú không phải chứng chỉ CEFR chính thức).
  - `adaptive-quiz.engine.ts`: Điều chỉnh độ khó và ưu tiên dạng câu hỏi có độ chính xác thấp.
- **Cloud Sync & Migration** (`src/features/supabase/sync.service.ts`): Đồng bộ lạc quan (optimistic updates), hàng đợi thử lại khi lỗi mạng, giải quyết xung đột theo timestamp mới nhất và hỗ trợ nhập tiến độ `localStorage` lên Supabase an toàn sau khi đăng nhập.

---

## 4. Lệnh kiểm tra

```sh
npm run test      # Chạy toàn bộ unit & integration tests (Vitest)
npm run build     # Build client & SSR Nitro
```
