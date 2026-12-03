import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, FileText, ShieldCheck } from "lucide-react";

import { VocabUpLogo } from "@/components/brand/VocabUpBrand";
import { Footer } from "@/components/landing/Footer";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "VocabUp — Chính sách bảo mật" },
      {
        name: "description",
        content:
          "Chính sách bảo mật dữ liệu người dùng trên nền tảng học từ vựng tiếng Anh VocabUp (A1–B1 & TOEIC).",
      },
    ],
  }),
  component: PrivacyPolicyPage,
});

function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-ed-surface text-ed-on-surface antialiased">
      <header className="sticky top-0 z-40 border-b border-ed-outline-variant/40 bg-ed-surface/90 backdrop-blur-xl">
        <div className="ed-container flex h-16 items-center justify-between gap-4">
          <Link to="/" className="flex items-center no-underline" aria-label="VocabUp — Trang chủ">
            <VocabUpLogo size="sm" tone="light" />
          </Link>
          <div className="flex items-center gap-3">
            <Link
              to="/terms"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 ed-label-md text-ed-on-surface-variant no-underline hover:bg-ed-surface-container hover:text-ed-primary"
            >
              <FileText className="size-4" aria-hidden="true" />
              <span>Điều khoản sử dụng</span>
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg bg-ed-surface-container px-3.5 py-1.5 ed-label-md font-semibold text-ed-primary no-underline hover:bg-ed-surface-high"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span>Về trang chủ</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="ed-container py-12 sm:py-16">
        <article className="mx-auto max-w-3xl space-y-8 rounded-2xl bg-ed-surface-lowest p-6 shadow-sm sm:p-10">
          <div className="space-y-3 border-b border-ed-outline-variant/40 pb-6">
            <span className="inline-flex items-center gap-2 rounded-full bg-ed-surface-container px-3.5 py-1 ed-label-sm font-bold uppercase tracking-wider text-ed-primary">
              <ShieldCheck className="size-4" aria-hidden="true" />
              Chính sách bảo mật · Bản nháp rà soát
            </span>
            <h1 className="ed-headline-lg font-bold text-ed-primary">
              Chính sách bảo mật VocabUp
            </h1>
            <p className="ed-body-sm text-ed-on-surface-variant">
              Tài liệu này mô tả cách VocabUp thu thập, lưu trữ và bảo vệ dữ liệu học tập tương ứng
              với các tính năng hiện đang vận hành. (Bản nháp dành cho chủ dự án rà soát trước khi
              công bố chính thức.)
            </p>
          </div>

          <section className="space-y-2.5">
            <h2 className="font-display text-lg font-bold text-ed-primary">
              1. Dữ liệu chúng tôi thu thập
            </h2>
            <p className="ed-body-md leading-relaxed text-ed-on-surface-variant">
              Khi bạn tạo tài khoản hoặc sử dụng VocabUp ở chế độ kết nối máy chủ, hệ thống chỉ lưu
              những thông tin cần thiết cho việc học từ vựng:
            </p>
            <ul className="list-disc space-y-1.5 pl-5 ed-body-sm leading-relaxed text-ed-on-surface-variant">
              <li>
                Thông tin tài khoản: địa chỉ email, tên hiển thị, ảnh đại diện (nếu bạn tự tải lên
                hoặc đăng nhập qua Google OAuth) và mật khẩu đã băm (nếu đăng ký bằng email).
              </li>
              <li>
                Hồ sơ cá nhân hóa: trình độ hiện tại (A1–B1, TOEIC), trình độ mục tiêu, mục đích học,
                giọng phát âm ưa thích và mục tiêu số từ mỗi ngày.
              </li>
              <li>
                Tiến độ học tập: trạng thái từng từ vựng, lịch ôn tập ngắt quãng (SRS), kết quả kiểm
                tra đầu vào, lịch sử làm Quiz, điểm XP, chuỗi ngày học và Sổ tay từ vựng cá nhân.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="font-display text-lg font-bold text-ed-primary">
              2. Mục đích sử dụng và lưu trữ
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 ed-body-sm leading-relaxed text-ed-on-surface-variant">
              <li>
                Đồng bộ tiến độ học từ vựng, gợi ý từ phù hợp và tính lịch ôn tập SRS của riêng bạn
                trên cơ sở dữ liệu PostgreSQL.
              </li>
              <li>
                Duy trì phiên đăng nhập an toàn thông qua cookie HTTP-only dùng để làm mới phiên và
                access token lưu trong bộ nhớ trình duyệt.
              </li>
              <li>
                Trong chế độ thử nghiệm/cục bộ (Mock Mode), dữ liệu được lưu trực tiếp trên{" "}
                <code>localStorage</code> của trình duyệt bạn đang sử dụng.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="font-display text-lg font-bold text-ed-primary">
              3. Chia sẻ dữ liệu và quyền riêng tư
            </h2>
            <p className="ed-body-md leading-relaxed text-ed-on-surface-variant">
              VocabUp không bán dữ liệu cá nhân, không chạy quảng cáo theo dõi hành vi từ bên thứ ba
              và không chia sẻ tiến độ học tập của bạn cho tổ chức ngoài hệ thống vận hành máy chủ.
              Log lỗi kỹ thuật chỉ ghi nhận mã sự cố và thông tin chẩn đoán cần thiết, tuyệt đối
              không ghi mật khẩu hay token xác thực.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="font-display text-lg font-bold text-ed-primary">
              4. Quyền kiểm soát dữ liệu của người học
            </h2>
            <p className="ed-body-md leading-relaxed text-ed-on-surface-variant">
              Bạn có thể xem, chỉnh sửa hồ sơ, tải xuống toàn bộ dữ liệu học tập dưới dạng tệp JSON
              hoặc yêu cầu xóa vĩnh viễn tài khoản cùng dữ liệu liên quan ngay tại trang{" "}
              <Link to="/profile" className="font-semibold text-ed-primary underline">
                Hồ sơ &amp; Cài đặt
              </Link>
              .
            </p>
          </section>
        </article>
      </main>

      <Footer />
    </div>
  );
}
