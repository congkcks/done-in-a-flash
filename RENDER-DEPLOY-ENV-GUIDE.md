# Hướng dẫn Deploy Production lên Render & Điền Biến Môi Trường (NestJS + Prisma + PostgreSQL + Google OAuth)

Sau khi refactor kiến trúc Authentication, VocabUp chạy theo mô hình:
- **Frontend**: TanStack Start + React + Nitro SSR (lắng nghe `PORT=10000`, proxy `/api/*` và `/auth/google*` nội bộ sang NestJS).
- **Backend**: NestJS API + Passport (`passport-google-oauth20` + `passport-jwt`) + `bcryptjs` + Prisma ORM (lắng nghe `BACKEND_PORT=4000`).
- **Database**: **Supabase chỉ dùng làm PostgreSQL Database** qua `DATABASE_URL` (không dùng Supabase Auth, không dùng `VITE_SUPABASE_*`).

> [!CAUTION]
> **Nguyên tắc bảo mật bắt buộc:**
> - **KHÔNG** đưa `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, hoặc `GOOGLE_CLIENT_SECRET` vào các biến `VITE_*` hay mã nguồn frontend.
> - **KHÔNG** commit file `.env`, `.env.local` hoặc `client_secret_*.json` lên GitHub.

---

## 1. Bảng biến môi trường cần điền vào Render (`Environment`)

Vào **Render Dashboard → Web Service của bạn → Environment**, điền đầy đủ các biến sau (hoặc dùng Blueprint từ [render.yaml](render.yaml)):

| Key trên Render | Giá trị cần điền | Bắt buộc? | Giải thích |
|---|---|---|---|
| `NODE_ENV` | `production` | Bắt buộc | Bật chế độ production (bật `Secure` cookie, tắt fallback dev secret) |
| `HOST` | `0.0.0.0` | Bắt buộc | Cho phép Render router kết nối vào Nitro container |
| `PORT` | `10000` | Bắt buộc | Cổng HTTP công khai của container (Render tự inject hoặc set `10000`) |
| `BACKEND_PORT` | `4000` | Bắt buộc | Cổng nội bộ cho NestJS API chạy song song trong container |
| `BACKEND_INTERNAL_URL` | `http://127.0.0.1:4000` | Bắt buộc | Địa chỉ nội bộ để Nitro proxy `/api/*` và `/auth/google*` sang NestJS |
| `APP_URL` | `https://vocabup.io.vn` *(hoặc `https://<ten-service>.onrender.com` nếu chưa gắn custom domain)* | Bắt buộc | Origin chính của ứng dụng sau khi Google OAuth hoàn tất |
| `CORS_ORIGIN` | `https://vocabup.io.vn,https://www.vocabup.io.vn` *(thêm `https://<ten-service>.onrender.com` nếu truy cập qua domain Render)* | Bắt buộc | Danh sách origin được phép gọi API kèm `HttpOnly` cookie (`credentials: true`) |
| `DATABASE_URL` | `postgresql://postgres.<REF>:<PASSWORD>@aws-0-<REGION>.pooler.supabase.com:6543/postgres?pgbouncer=true` *(hoặc Direct URI `:5432`)* | Bắt buộc | Lấy tại **Supabase Dashboard → Connect / Project Settings → Database** |
| `JWT_ACCESS_SECRET` | Chuỗi ngẫu nhiên tối thiểu 32 ký tự *(trên Render Blueprint đã có `generateValue: true`)* | Bắt buộc | Secret ký JWT Access Token (15 phút) |
| `JWT_REFRESH_SECRET` | Chuỗi ngẫu nhiên tối thiểu 32 ký tự khác với Access Secret | Bắt buộc | Secret riêng cho luồng Refresh Token |
| `GOOGLE_CLIENT_ID` | `885979671137-rhrg4tu7i60iljqkg2mv9pcstjua3smo.apps.googleusercontent.com` | Bắt buộc | Lấy từ trường `"client_id"` trong file `client_secret_*.json` |
| `GOOGLE_CLIENT_SECRET` | *(Copy giá trị `"client_secret"` từ file `client_secret_*.json` trên máy bạn)* | Bắt buộc | **Chỉ điền trên Render Environment**, tuyệt đối không đưa vào code hay Git |
| `GOOGLE_CALLBACK_URL` | `https://vocabup.io.vn/auth/google/callback` *(nếu test bằng domain `.onrender.com` trước khi trỏ domain, sửa tạm sang `https://<ten-service>.onrender.com/auth/google/callback` và khai báo khớp trên Google Console)* | Bắt buộc | Callback URL trực tiếp của Passport Google Strategy trên NestJS |

> [!NOTE]
> Các biến `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_ANON_KEY` **không còn sử dụng**. Bạn có thể xóa khỏi Render Environment nếu còn tồn tại từ phiên bản cũ.

### Cách tạo `JWT_ACCESS_SECRET` và `JWT_REFRESH_SECRET` an toàn
Nếu bạn tự tạo service trên Render (không qua Blueprint `generateValue: true`), hãy chạy lệnh sau trên máy cá nhân để sinh 2 chuỗi ngẫu nhiên 64 ký tự hex:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## 2. Khởi tạo PostgreSQL Schema trên Supabase (chỉ dùng Database)

Dự án không còn phụ thuộc `auth.users` hay `auth.uid()` của Supabase Auth. Để khởi tạo bảng trên PostgreSQL:

1. Mở **Supabase Dashboard → SQL Editor** (của project bạn chọn làm PostgreSQL).
2. Dán toàn bộ nội dung file [backend/sql/standalone_postgres_setup.sql](backend/sql/standalone_postgres_setup.sql) và bấm **Run**.
   *(Hoặc chạy từ thư mục `backend/`: `npx prisma db push` với `DATABASE_URL` trỏ vào Postgres).*
3. Script này sẽ:
   - Tạo các bảng Auth riêng của NestJS: `users`, `oauth_accounts`, `refresh_sessions`, `password_resets`.
   - Tạo 14 bảng nghiệp vụ VocabUp (`profiles`, `user_preferences`, `learning_records`, `learning_events`, `notebook_entries`, `notebook_collections`, `notebook_collection_items`, `study_sessions`, `quiz_attempts`, `quiz_answers`, `daily_activity`, `achievements`, `user_achievements`, `placement_test_attempts`) tham chiếu `public.users(id)`.
   - Xóa trigger/function cũ phụ thuộc `auth.users` / `auth.uid()` và khóa quyền truy cập trực tiếp từ `anon` / `authenticated` PostgREST (chỉ NestJS Backend kết nối qua `DATABASE_URL`).

> [!TIP]
> **Lưu ý khi dùng Supabase Transaction Pooler (`:6543`) với Prisma:**
> Nếu `DATABASE_URL` dùng port `6543` (PgBouncer Transaction mode), hãy thêm `?pgbouncer=true&sslmode=require` ở cuối chuỗi kết nối. Nếu dùng Direct Connection (`:5432` trên Render có IPv6 hoặc Session Pooler `:5432`), dùng `?sslmode=require`.

---

## 3. Kiểm tra Google Cloud Console

Theo file `client_secret_*.json` (project `project-48882678-99ea-48a5-9de`), hãy vào **Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client ID `885979671137-...`** và đảm bảo:

1. **Authorized JavaScript origins**:
   - `https://vocabup.io.vn`
   - `https://www.vocabup.io.vn`
   - `http://localhost:8080` *(nếu muốn test Google Login ở local)*
   - `https://<ten-service>.onrender.com` *(nếu muốn test trước khi gắn custom domain)*
2. **Authorized redirect URIs**:
   - `https://vocabup.io.vn/auth/google/callback` *(đã có sẵn trong JSON)*
   - `http://localhost:8080/auth/google/callback` *(thêm nếu test local)*
   - `https://<ten-service>.onrender.com/auth/google/callback` *(thêm nếu test trực tiếp trên URL `.onrender.com`)*
3. **OAuth consent screen**:
   - Nếu app ở chế độ **Testing**, thêm email Google của bạn vào **Test users** (hoặc bấm **Publish App** để mở cho mọi người dùng; không cần kích hoạt Google Cloud Billing).

---

## 4. Kiểm tra sau khi Deploy lên Render

1. Truy cập `https://vocabup.io.vn/api/health` (hoặc `https://<ten-service>.onrender.com/api/health`):
   - Kiểm tra trả về:
     ```json
     {
       "ok": true,
       "databaseConfigured": true,
       "databaseConnected": true,
       "googleOAuthConfigured": true
     }
     ```
2. Thử **Đăng ký bằng Email**, **Đăng nhập bằng Email**, **Đăng xuất**, **Refresh trang** tại `/dashboard`.
3. Thử **Tiếp tục với Google** tại `/login` và `/register` → Google Consent → `/auth/google/callback` → `/auth/callback` → `/dashboard`.
