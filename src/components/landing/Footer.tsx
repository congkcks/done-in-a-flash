import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Coffee, Leaf } from "lucide-react";

import { VocabUpLogo } from "@/components/brand/VocabUpBrand";

export function Footer() {
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);

  function handleSubscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim()) return;
    setSubscribed(true);
    setEmail("");
  }

  return (
    <footer className="w-full bg-ed-primary pt-space-2xl pb-space-xl text-ed-on-primary">
      <div className="ed-container">
        <div className="mb-space-2xl grid grid-cols-1 gap-8 md:grid-cols-12 md:gap-space-gutter">
          <div className="flex flex-col gap-space-md md:col-span-5">
            <Link to="/" className="inline-flex w-fit items-center no-underline" aria-label="VocabUp — Trang chủ">
              <VocabUpLogo size="md" tone="dark" />
            </Link>
            <p className="max-w-lg ed-body-md leading-relaxed text-ed-primary-fixed">
              Hệ sinh thái học từ vựng kiến tạo từ chủ nghĩa hiện đại hữu cơ và phong vị xuất bản
              hàn lâm. Trau dồi tư duy ngôn ngữ sâu sắc thông qua nhịp điệu đọc bình thản, bền bỉ
              và thanh lịch.
            </p>
            <div className="flex items-center gap-space-sm ed-label-md text-ed-tertiary-fixed">
              <Leaf className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
              <span>Học sâu · Ghi nhớ tự nhiên · Vẻ đẹp ngôn từ</span>
            </div>
          </div>

          <div className="flex flex-col gap-space-md md:col-span-2">
            <div className="ed-label-lg uppercase tracking-wider text-ed-secondary-fixed">
              Khám phá
            </div>
            <div className="flex flex-col gap-space-sm">
              <Link
                to="/vocabulary"
                className="ed-body-sm text-ed-primary-fixed-dim no-underline transition-colors hover:text-ed-on-primary"
              >
                Vũ trụ từ vựng
              </Link>
              <Link
                to="/"
                hash="chapter-06"
                className="ed-body-sm text-ed-primary-fixed-dim no-underline transition-colors hover:text-ed-on-primary"
              >
                Cây tri thức
              </Link>
              <Link
                to="/"
                hash="chapter-05"
                className="ed-body-sm text-ed-primary-fixed-dim no-underline transition-colors hover:text-ed-on-primary"
              >
                Lộ trình học tập
              </Link>
              <Link
                to="/flashcards"
                className="ed-body-sm text-ed-primary-fixed-dim no-underline transition-colors hover:text-ed-on-primary"
              >
                Thẻ từ vựng Studio
              </Link>
              <Link
                to="/donate"
                className="inline-flex w-fit items-center gap-1.5 ed-body-sm text-ed-secondary-fixed no-underline transition-colors hover:text-ed-on-primary"
              >
                <Coffee className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Ủng hộ VocabUp</span>
              </Link>
            </div>
          </div>

          <div className="flex flex-col gap-space-md md:col-span-2">
            <div className="ed-label-lg uppercase tracking-wider text-ed-secondary-fixed">
              Phương pháp
            </div>
            <div className="flex flex-col gap-space-sm">
              <Link
                to="/review"
                className="ed-body-sm text-ed-primary-fixed-dim no-underline transition-colors hover:text-ed-on-primary"
              >
                Lặp lại ngắt quãng (SRS)
              </Link>
              <Link
                to="/"
                hash="chapter-03"
                className="ed-body-sm text-ed-primary-fixed-dim no-underline transition-colors hover:text-ed-on-primary"
              >
                Ngữ cảnh văn chương
              </Link>
              <Link
                to="/quiz"
                className="ed-body-sm text-ed-primary-fixed-dim no-underline transition-colors hover:text-ed-on-primary"
              >
                Quiz 4 dạng phản xạ
              </Link>
              <Link
                to="/statistics"
                className="ed-body-sm text-ed-primary-fixed-dim no-underline transition-colors hover:text-ed-on-primary"
              >
                Nghiên cứu nhận thức
              </Link>
            </div>
          </div>

          <div className="flex flex-col gap-space-md md:col-span-3">
            <div className="ed-label-lg uppercase tracking-wider text-ed-secondary-fixed">
              Bản tin học thuật
            </div>
            <p className="ed-body-sm text-ed-primary-fixed-dim">
              Nhận tuyển tập tiểu luận từ ngữ và các phương pháp ghi nhớ chọn lọc mỗi tuần.
            </p>
            <form
              onSubmit={handleSubscribe}
              className="flex items-center gap-1.5 rounded-lg bg-ed-primary-container p-1.5"
            >
              <input
                type="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (subscribed) setSubscribed(false);
                }}
                placeholder="nhập email của bạn..."
                aria-label="Email nhận bản tin học thuật"
                className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 ed-body-sm text-ed-on-primary placeholder:text-ed-on-primary-container focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 rounded bg-ed-secondary-container px-4 py-1.5 ed-label-md text-ed-on-secondary-container transition-opacity hover:opacity-90"
              >
                Đăng ký
              </button>
            </form>
            {subscribed && (
              <p role="status" className="ed-label-sm text-ed-secondary-fixed">
                ✓ Đã ghi nhận đăng ký bản tin tuần mới.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col items-start justify-between gap-4 border-t border-ed-primary-fixed/15 pt-space-lg ed-label-sm text-ed-primary-fixed-dim sm:flex-row sm:items-center">
          <p>
            © 2025 VocabUp Vietnam. Mọi quyền được bảo lưu. Thiết kế theo tiêu chuẩn xuất bản thẩm
            mỹ.
          </p>
          <div className="flex flex-wrap items-center gap-space-lg">
            <Link
              to="/"
              hash="chapter-01"
              className="text-ed-primary-fixed-dim no-underline transition-colors hover:text-ed-on-primary"
            >
              Chính sách bảo mật
            </Link>
            <Link
              to="/"
              hash="chapter-04"
              className="text-ed-primary-fixed-dim no-underline transition-colors hover:text-ed-on-primary"
            >
              Điều khoản sử dụng
            </Link>
            <Link
              to="/donate"
              className="text-ed-secondary-fixed no-underline transition-colors hover:text-ed-on-primary"
            >
              Ủng hộ dự án
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
