import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, Coffee } from "lucide-react";

import { useAuth } from "@/features/auth/auth-context";
import { useDemoAuth } from "@/features/shared/demo-auth";

export function FinalCTASection() {
  const { status } = useAuth();
  const { session, hydrated } = useDemoAuth();
  const isSignedIn = status === "authenticated" || (hydrated && session.signedIn);

  return (
    <section
      id="chapter-07"
      className="relative z-10 w-full overflow-hidden bg-ed-primary py-space-2xl text-ed-on-primary"
    >
      {/* Giant Subtle Monogram Backdrop */}
      <div
        className="pointer-events-none absolute right-0 bottom-0 translate-x-1/4 translate-y-1/4 opacity-5 select-none"
        aria-hidden="true"
      >
        <span className="text-[420px] leading-none font-bold lg:text-[600px]">V</span>
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-[1280px] flex-col items-center gap-space-xl px-5 text-center sm:px-8 lg:px-12">
        {/* Chapter Pin */}
        <div className="inline-flex items-center gap-2 rounded-full bg-ed-primary-container px-4 py-1.5 ed-label-sm uppercase tracking-widest text-ed-secondary-fixed">
          <span>✦</span>
          <span>Khởi đầu mới · Chapter 07</span>
        </div>

        {/* Monumental Climax Headline */}
        <h2 className="ed-headline-xl max-w-4xl tracking-tight text-ed-surface-bright lg:text-[68px] lg:leading-[76px]">
          Từ tiếp theo sẽ mở ra điều gì trong{" "}
          <span className="font-normal italic text-ed-secondary-fixed">cuộc đời</span> bạn?
        </h2>

        <p className="ed-body-lg max-w-2xl leading-relaxed text-ed-primary-fixed">
          Hành trình chinh phục tiếng Anh không cần phải là cuộc chiến căng thẳng. Đó là sự tiến bộ
          thảnh thơi, bền bỉ và đẹp đẽ như mỗi mầm cây lớn lên sau cơn mưa xuân.
        </p>

        {/* Action Group */}
        <div className="flex flex-col items-center gap-space-md pt-space-xs sm:flex-row">
          <Link
            to={isSignedIn ? "/dashboard" : "/register"}
            className="group inline-flex items-center justify-center gap-space-sm rounded-xl bg-ed-secondary-container px-8 py-4 ed-label-lg font-bold text-ed-on-secondary-container no-underline shadow-2xl transition-all hover:opacity-95"
          >
            <span>{isSignedIn ? "Vào học ngay" : "Bắt đầu hành trình của tôi miễn phí"}</span>
            <ArrowRight
              className="h-5 w-5 transition-transform group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>
          <Link
            to="/vocabulary"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-ed-primary-container px-6 py-4 ed-label-lg text-ed-on-primary no-underline transition-colors hover:bg-ed-primary-container/80"
          >
            <span>Khám phá 3,522+ từ vựng mẫu</span>
          </Link>
        </div>

        <div>
          <Link
            to="/donate"
            className="group inline-flex items-center justify-center gap-2.5 rounded-xl border border-[#D6AD72] bg-[#F5F1E8] px-5 py-2.5 text-sm font-semibold text-[#244B3B] no-underline shadow-lg transition-all duration-200 hover:bg-[#ffddb2]"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#D6AD72]/40 text-[#244B3B]">
              <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span>Ủng hộ VocabUp – Tiếp thêm động lực phát triển</span>
            <ArrowRight
              className="h-3.5 w-3.5 shrink-0 text-[#244B3B]/80 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>

        {/* Assurance Checkmarks */}
        <div className="flex flex-wrap items-center justify-center gap-space-xl pt-space-md ed-label-sm text-ed-primary-fixed-dim">
          <div className="flex items-center gap-1.5">
            <Check className="h-4.5 w-4.5 text-ed-secondary-fixed" aria-hidden="true" />
            <span>Học thử ngay không cần thẻ tín dụng</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Check className="h-4.5 w-4.5 text-ed-secondary-fixed" aria-hidden="true" />
            <span>Đồng bộ tiến độ trên trình duyệt &amp; đám mây</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Check className="h-4.5 w-4.5 text-ed-secondary-fixed" aria-hidden="true" />
            <span>Lộ trình CEFR A1–B1 &amp; định hướng TOEIC</span>
          </div>
        </div>
      </div>
    </section>
  );
}
