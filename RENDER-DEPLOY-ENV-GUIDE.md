# Hướng dẫn điền biến môi trường lên Render, Supabase & Google Cloud (VocabUp)

Tài liệu này hướng dẫn chính xác **biến nào điền vào Render**, **key nào điền vào Supabase Dashboard**, và **URL nào khai báo trong Google Cloud Console** để tính năng **Đăng nhập / Đăng ký bằng Google** và **Supabase Cloud** hoạt động trên production.

> [!CAUTION]
> **Nguyên tắc bảo mật bắt buộc:**
> - **KHÔNG** điền `client_secret` của Google vào Render hay bất kỳ biến `VITE_*` nào.
> - **KHÔNG** điền `SUPABASE_SERVICE_ROLE_KEY` vào Render frontend (`VITE_*`).
> - **KHÔNG** commit file `.env.local` hoặc file `client_secret_*.json` lên GitHub (đã được chặn trong `.gitignore` và `.dockerignore`).

---

## 1. Các biến cần điền vào Render (`Environment`)

Khi tạo Web Service Docker trên Render (từ [render.yaml](render.yaml) và [Dockerfile](Dockerfile)), vào **Render Dashboard → Service của bạn → Environment** và điền các biến sau:

| Key trên Render | Giá trị cần điền | Bắt buộc? | Ghi chú |
|---|---|---|---|
| `NODE_ENV` | `production` | Bắt buộc | Đã khai báo sẵn trong `render.yaml` / `Dockerfile` |
| `HOST` | `0.0.0.0` | Bắt buộc | Để Nitro Node server lắng nghe kết nối ngoài container |
| `VITE_SUPABASE_URL` | `https://<PROJECT_REF>.supabase.co` | Bắt buộc (để bật Supabase & Google Login) | Lấy tại **Supabase Dashboard → Project Settings → Data API / API** (`Project URL`) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` | Bắt buộc (để bật Supabase & Google Login) | Lấy tại **Supabase Dashboard → Project Settings → API Keys** (`Publishable key`). *(Nếu dự án Supabase cũ chỉ có `anon public` JWT key, có thể điền key `anon` đó vào `VITE_SUPABASE_PUBLISHABLE_KEY` hoặc dùng biến `VITE_SUPABASE_ANON_KEY`)* |
| `VITE_APP_URL` | `https://<ten-service>.onrender.com` (hoặc `https://vocabup.io.vn`) | Tùy chọn | Nếu để trống, frontend tự lấy `window.location.origin`. Có thể điền domain chính thức khi gắn custom domain |

> [!IMPORTANT]
> **Lưu ý quan trọng với Docker + Vite trên Render:**
> `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` và `VITE_APP_URL` được nhúng vào bundle lúc chạy `npm run build` trong [Dockerfile](Dockerfile) thông qua `ARG` / `ENV`.
> - Nếu bạn **bỏ trống** `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY`, app sẽ chạy ở **Mock Mode** (`localStorage`) và nút Google sẽ báo yêu cầu bật Supabase Mode.
> - Sau khi **thêm mới hoặc thay đổi** bất kỳ biến `VITE_*` nào trên Render, hãy bấm **Manual Deploy → Clear build cache & deploy** để Docker build lại bundle mới.

---

## 2. Cấu hình Google OAuth trong Supabase Dashboard

Google Client ID và Client Secret **chỉ điền ở Supabase**, không điền ở Render:

1. Mở **Supabase Dashboard → Authentication → Sign In / Providers → Google**.
2. Bật **Enable Sign in with Google**.
3. Điền thông tin từ file `client_secret_885979671137-rhrg4tu7i60iljqkg2mv9pcstjua3smo.apps.googleusercontent.com.json` trên máy của bạn:
   - **Client ID (for OAuth):**
     ```text
     885979671137-rhrg4tu7i60iljqkg2mv9pcstjua3smo.apps.googleusercontent.com
     ```
   - **Client Secret (for OAuth):** Mở file `client_secret_*.json` trên máy bạn và copy giá trị của trường `"client_secret"` dán vào ô này rồi bấm **Save**.
4. Sao chép **Callback URL (for OAuth)** hiển thị ngay trong mục Google Provider của Supabase — URL có dạng:
   ```text
   https://<PROJECT_REF>.supabase.co/auth/v1/callback
   ```
5. Vào **Supabase Dashboard → Authentication → URL Configuration**:
   - **Site URL:** `https://<ten-service>.onrender.com` *(hoặc `https://vocabup.io.vn` nếu bạn trỏ domain chính thức)*
   - **Additional Redirect URLs** (thêm đầy đủ các môi trường bạn dùng):
     - `http://localhost:8080/auth/callback`
     - `http://localhost:8080/reset-password`
     - `https://<ten-service>.onrender.com/auth/callback`
     - `https://<ten-service>.onrender.com/reset-password`
     - `https://vocabup.io.vn/auth/callback`
     - `https://vocabup.io.vn/reset-password`
     - `https://vocabup.com/auth/callback` *(nếu dùng domain này)*
     - `https://vocabup.com/reset-password` *(nếu dùng domain này)*

---

## 3. Cấu hình lại Google Cloud Console (Bắt buộc)

Theo file `client_secret_*.json` hiện tại (Google Cloud project `project-48882678-99ea-48a5-9de`), hiện chỉ mới khai báo `https://vocabup.io.vn/auth/google/callback` — **URL này sẽ bị Google báo lỗi `redirect_uri_mismatch`** khi dùng qua Supabase Auth.

Bạn cần vào **Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client IDs → chọn Client ID `885979671137-...`**:

1. **Authorized JavaScript origins** — thêm các origin thực tế của ứng dụng:
   - `http://localhost:8080`
   - `https://<ten-service>.onrender.com`
   - `https://vocabup.io.vn`
   - `https://www.vocabup.io.vn`
   - `https://vocabup.com` *(nếu dùng domain này)*
2. **Authorized redirect URIs** — **bắt buộc** thêm Callback URL của **Supabase Auth**:
   - `https://<PROJECT_REF>.supabase.co/auth/v1/callback`
   *(Thay `<PROJECT_REF>` bằng Project Reference ID trong `VITE_SUPABASE_URL` của bạn).*
3. Kiểm tra **OAuth consent screen**:
   - Nếu đang ở trạng thái **Testing**, hãy thêm email Google của bạn vào **Test users**, hoặc bấm **Publish App** khi sẵn sàng cho mọi người dùng đăng nhập.

---

## 4. Database Schema trên Supabase (nếu chưa khởi tạo)

Nếu dự án Supabase mới tạo và chưa có bảng:
1. Mở **Supabase Dashboard → SQL Editor**.
2. Dán toàn bộ nội dung file [supabase/setup.sql](supabase/setup.sql) và bấm **Run**.
3. File này tự động tạo 14 bảng (bao gồm `profiles`, `user_preferences`), các RLS policies (`auth.uid() = id`), trigger `on_auth_user_created` và các RPC functions.

*(Nếu muốn tính năng xóa tài khoản vĩnh viễn ở `/profile`, deploy thêm Edge Function `supabase functions deploy delete-account` và đặt `SUPABASE_SERVICE_ROLE_KEY` ở Supabase Secrets — không đặt trên Render).*
