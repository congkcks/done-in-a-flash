import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, FileText, ShieldCheck } from "lucide-react";

import { VocabUpLogo } from "@/components/brand/VocabUpBrand";
import { Footer } from "@/components/landing/Footer";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "VocabUp — Điều khoản sử dụng" },
      {
        name: "description",
        content:
          "Điều khoản sử dụng nền tảng học từ vựng tiếng Anh VocabUp (A1–B1 và định hướng TOEIC).",
      },
    ],
  }),
  component: TermsOfUsePage,
});

function TermsOfUsePage() {
  return (
    <div className="min-h-screen bg-ed-surface text-ed-on-surface antialiased">
      <header className="sticky top-0 z-40 border-b border-ed-outline-variant/40 bg-ed-surface/90 backdrop-blur-xl">
        <div className="ed-container flex h-16 items-center justify-between gap-4">
          <Link to="/" className="flex items-center no-underline" aria-label="VocabUp — Trang chủ">
            <VocabUpLogo size="sm" tone="light" />
          </Link>
          <div className="flex items-center gap-3">
            <Link
              to="/privacy"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 ed-label-md text-ed-on-surface-variant no-underline hover:bg-ed-surface-container hover:text-ed-primary"
            >
              <ShieldCheck className="size-4" aria-hidden="true" />
              <span>Chính sách bảo mật</span>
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
              <FileText className="size-4" aria-hidden="true" />
              Điều khoản sử dụng · Bản nháp rà soát
            </span>
            <h1 className="ed-headline-lg font-bold text-ed-primary">
              Điều khoản sử dụng VocabUp
            </h1>
            <p className="ed-body-sm text-ed-on-surface-variant">
              Quy định cơ bản khi truy cập và học tập trên ứng dụng web VocabUp. (Bản nháp dành cho
              chủ dự án rà soát trước khi công bố chính thức.)
            </p>
          </div>

          <section className="space-y-2.5">
            <h2 className="font-display text-lg font-bold text-ed-primary">
              1. Phạm vi dịch vụ hiện tại
            </h2>
            <p className="ed-body-md leading-relaxed text-ed-on-surface-variant">
              VocabUp là nền tảng web hỗ trợ học từ vựng tiếng Anh từ trình độ A1 đến B1 và bộ từ
              vựng định hướng TOEIC thông qua bài học hằng ngày, Flashcard, Quiz, Ôn tập ngắt quãng
              (SRS), Sổ tay cá nhân và bài kiểm tra đầu vào.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="font-display text-lg font-bold text-ed-primary">
              2. Tính chất tham khảo của bài kiểm tra đầu vào
            </h2>
            <p className="ed-body-md leading-relaxed text-ed-on-surface-variant">
              Kết quả bài kiểm tra đầu vào trên VocabUp chỉ nhằm ước lượng vốn từ vựng trong phạm vi
              bộ dữ liệu A1–B1 của ứng dụng để cá nhân hóa lộ trình học, không có giá trị thay thế
              chứng chỉ CEFR hoặc TOEIC chính thức.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="font-display text-lg font-bold text-ed-primary">
              3. Tài khoản và sử dụng hợp lệ
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 ed-body-sm leading-relaxed text-ed-on-surface-variant">
              <li>
                Người dùng tự bảo quản thông tin đăng nhập và chịu trách nhiệm với các hoạt động diễn
                ra dưới tài khoản của mình.
              </li>
              <li>
                Không tự động gửi request quá tải, khai thác lỗ hổng, hoặc can thiệp vào hệ thống
                lưu trữ và xác thực của ứng dụng.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="font-display text-lg font-bold text-ed-primary">
              4. Đóng góp tự nguyện
            </h2>
            <p className="ed-body-md leading-relaxed text-ed-on-surface-variant">
              Các tính năng học tập trên VocabUp được cung cấp miễn phí. Mọi khoản ủng hộ tại trang{" "}
              <Link to="/donate" className="font-semibold text-ed-primary underline">
                Ủng hộ VocabUp
              </Link>{" "}
              đều mang tính tự nguyện để hỗ trợ duy trì và phát triển dự án.
            </p>
          </section>
        </article>
      </main>

      <Footer />
    </div>
  );
}
