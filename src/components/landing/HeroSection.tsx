import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowRight,
  AudioLines,
  BadgeCheck,
  Bookmark,
  Coffee,
  Flame,
  Sparkles,
  Star,
  Volume2,
} from "lucide-react";

import { speakEnglishWord } from "@/features/shared/speech";

export function HeroSection() {
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    if (!isPlayingAudio) return;
    const timer = window.setTimeout(() => setIsPlayingAudio(false), 1200);
    return () => window.clearTimeout(timer);
  }, [isPlayingAudio]);

  function handlePlayAudio() {
    setIsPlayingAudio(true);
    speakEnglishWord("abandon", "en-US");
  }

  return (
    <section
      id="chapter-01"
      className="relative z-10 flex min-h-[calc(100vh-5rem)] w-full items-center justify-center py-space-xl lg:py-space-2xl"
    >
      <div className="ed-container">
        <div className="grid grid-cols-12 items-center gap-y-10 lg:gap-x-space-gutter">
          {/* Left Editorial Storytelling (Col 7) */}
          <div className="col-span-12 flex flex-col gap-space-lg lg:col-span-7 lg:pr-space-xl">
            <div className="flex items-center gap-space-sm">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-ed-surface-container px-4 py-1 ed-label-sm uppercase tracking-widest text-ed-primary">
                <span className="h-1.5 w-1.5 rounded-full bg-ed-secondary" />
                Khởi nguyên · Chapter 01
              </span>
              <div className="h-px w-20 bg-ed-primary-container/20 sm:w-24" />
            </div>

            <h1 className="ed-headline-xl tracking-tight text-ed-primary lg:text-[72px] lg:leading-[82px]">
              Mỗi từ mới, một{" "}
              <span className="font-normal italic text-ed-secondary">bước tiến</span> gần hơn đến
              tự do ngôn ngữ.
            </h1>

            <p className="ed-body-lg max-w-2xl leading-relaxed text-ed-on-surface-variant">
              Khám phá, luyện tập và ghi nhớ tiếng Anh theo nhịp điệu của riêng bạn. Trải nghiệm học
              từ vựng sâu sắc, chạm vào bản chất ngôn ngữ như lật mở từng trang sách quý.
            </p>

            <div className="flex flex-wrap items-center gap-space-md pt-space-xs">
              <a
                href="#chapter-02"
                className="group inline-flex items-center justify-center gap-space-sm rounded-xl bg-ed-primary-container px-7 py-4 ed-label-lg text-ed-on-primary no-underline shadow-xl transition-all duration-300 hover:bg-ed-primary"
              >
                <span>Bắt đầu hành trình</span>
                <ArrowRight
                  className="h-4 w-4 text-ed-secondary-container transition-transform group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </a>
              <a
                href="#chapter-03"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-ed-surface-container px-6 py-4 ed-label-lg text-ed-primary no-underline transition-colors hover:bg-ed-surface-high"
              >
                <span>Khám phá phương pháp</span>
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>

            <div className="pt-1">
              <Link
                to="/donate"
                className="group inline-flex max-w-full items-center gap-2.5 rounded-xl border border-[#D6AD72]/70 bg-[#F5F1E8] px-4 py-2.5 text-sm font-semibold text-[#244B3B] no-underline shadow-[0_4px_16px_-6px_rgba(36,75,59,0.16)] transition-all duration-200 hover:border-[#D6AD72] hover:bg-[#ffddb2]/55"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#D6AD72]/35 text-[#244B3B]">
                  <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="leading-snug">
                  Ủng hộ VocabUp – Tiếp thêm động lực phát triển
                </span>
                <ArrowRight
                  className="h-3.5 w-3.5 shrink-0 text-[#244B3B]/75 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </div>

            {/* Micro Proof Bar */}
            <div className="flex flex-wrap items-center gap-x-space-xl gap-y-3 pt-space-md ed-label-md text-ed-on-surface-variant">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-0.5 text-ed-secondary" aria-hidden="true">
                  {[0, 1, 2, 3, 4].map((index) => (
                    <Star key={index} className="h-4 w-4 fill-current" />
                  ))}
                </div>
                <span className="font-bold text-ed-on-surface">4.9/5</span>
                <span className="opacity-75">(42,000+ người học)</span>
              </div>
              <div className="flex items-center gap-2">
                <BadgeCheck className="h-4.5 w-4.5 text-ed-primary" aria-hidden="true" />
                <span>Chuẩn Oxford &amp; Cambridge CEFR</span>
              </div>
            </div>
          </div>

          {/* Right Floating Stage & Flashcard Showcase (Col 5) */}
          <div className="relative col-span-12 mt-space-lg flex justify-center lg:col-span-5 lg:mt-0">
            {/* Concentric Ambient Rings */}
            <div
              className="pointer-events-none absolute -top-12 -right-8 h-80 w-80 rounded-full bg-ed-primary-fixed/40 blur-3xl sm:h-96 sm:w-96"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-10 -left-6 h-72 w-72 rounded-full bg-ed-secondary-fixed/50 blur-2xl sm:h-80 sm:w-80"
              aria-hidden="true"
            />

            {/* The Floating Study Card Container */}
            <div className="relative w-full max-w-[520px] rounded-xl bg-ed-surface-lowest p-space-lg shadow-2xl transition-all duration-300 sm:p-space-xl">
              {/* Card Header Meta */}
              <div className="flex items-center justify-between pb-space-md">
                <div className="flex items-center gap-space-sm">
                  <span className="ed-label-sm font-bold uppercase tracking-wider text-ed-secondary">
                    Flashcard
                  </span>
                  <span className="ed-label-sm text-ed-outline-variant">/</span>
                  <span className="ed-label-sm font-bold text-ed-on-surface-variant">01 / 03</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center rounded bg-ed-surface-container px-2 py-0.5 text-[11px] font-bold text-ed-primary">
                    B1 · OXFORD 3000
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsSaved((prev) => !prev)}
                    aria-pressed={isSaved}
                    aria-label={isSaved ? "Đã lưu từ abandon" : "Lưu từ abandon"}
                    title={isSaved ? "Đã lưu vào Sổ tay mẫu" : "Lưu từ này"}
                    className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                      isSaved
                        ? "bg-ed-secondary-container text-ed-on-secondary-container"
                        : "bg-ed-surface-container text-ed-primary hover:bg-ed-surface-high"
                    }`}
                  >
                    <Bookmark
                      className={`h-4 w-4 ${isSaved ? "fill-current" : ""}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>

              {/* Vocabulary Term & Audio Player */}
              <div className="py-space-md">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <div>
                    <span className="ed-label-sm uppercase tracking-wider text-ed-outline">
                      Động từ · Verb
                    </span>
                    <div className="mt-1 ed-headline-lg font-bold text-ed-primary">abandon</div>
                  </div>
                  <button
                    type="button"
                    onClick={handlePlayAudio}
                    aria-label="Nghe phát âm từ abandon"
                    className="flex items-center gap-2 rounded-full bg-ed-surface-container px-4 py-1.5 text-ed-primary transition-colors hover:bg-ed-surface-high"
                  >
                    {isPlayingAudio ? (
                      <AudioLines className="h-5 w-5 animate-pulse" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-5 w-5" aria-hidden="true" />
                    )}
                    <span className="ed-phonetic tracking-wide text-ed-primary">/əˈbæn.dən/</span>
                  </button>
                </div>

                {/* Pronunciation Soundwave Visual */}
                <div className="my-space-md flex items-center gap-1.5 rounded-lg bg-ed-surface-low px-4 py-1.5">
                  <span className="ed-label-sm text-ed-on-surface-variant">Ngữ điệu bản xứ:</span>
                  <div className="ml-auto flex h-5 items-end gap-1" aria-hidden="true">
                    <span className="h-2 w-1 animate-pulse rounded-full bg-ed-primary" />
                    <span className="h-4 w-1 animate-pulse rounded-full bg-ed-primary [animation-delay:75ms]" />
                    <span className="h-5 w-1 animate-pulse rounded-full bg-ed-primary [animation-delay:150ms]" />
                    <span className="h-3 w-1 animate-pulse rounded-full bg-ed-primary [animation-delay:100ms]" />
                    <span className="h-2 w-1 rounded-full bg-ed-secondary" />
                  </div>
                </div>

                {/* Translation Tier */}
                <div className="pt-space-sm">
                  <div className="mb-1 ed-label-sm uppercase tracking-wider text-ed-outline">
                    Nghĩa tiếng Việt
                  </div>
                  <div className="ed-headline-sm font-semibold text-ed-on-surface">
                    từ bỏ, bỏ rơi, ruồng bỏ
                  </div>
                </div>

                {/* Contextual Example Sentence */}
                <div className="mt-space-md rounded-lg bg-ed-surface-container p-space-md">
                  <div className="mb-1 ed-label-sm font-bold uppercase text-ed-secondary">
                    Ngữ cảnh văn học &amp; IELTS
                  </div>
                  <p className="ed-body-md italic leading-relaxed text-ed-on-surface">
                    “They refused to{" "}
                    <strong className="font-bold not-italic text-ed-primary">abandon</strong> their
                    dreams despite immense hardship.”
                  </p>
                  <p className="mt-1 ed-body-sm text-ed-on-surface-variant">
                    Họ kiên quyết không từ bỏ những ước mơ dẫu gian truân chồng chất.
                  </p>
                </div>
              </div>

              {/* Card Bottom Progression Bar */}
              <div className="flex items-center justify-between pt-space-md">
                <span className="ed-label-sm font-bold uppercase tracking-wider text-ed-on-surface-variant">
                  Đã nhớ hôm nay
                </span>
                <div className="ml-space-md flex max-w-[200px] flex-1 items-center gap-space-md">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-ed-surface-container">
                    <div className="h-full w-3/5 rounded-full bg-ed-primary-container transition-all duration-500" />
                  </div>
                  <span className="ed-label-sm font-bold text-ed-primary">6 / 10</span>
                </div>
              </div>

              {/* XP Satellite Chip */}
              <div className="absolute -top-5 right-3 flex items-center gap-3 rounded-xl bg-ed-surface-lowest px-4 py-2.5 shadow-xl sm:-top-6 sm:-right-6">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-ed-secondary-container text-ed-on-secondary-container">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-ed-outline">Hôm nay</div>
                  <div className="text-[16px] leading-tight font-bold text-ed-secondary">+40 XP</div>
                </div>
              </div>

              {/* Streak Satellite Chip */}
              <div className="absolute -bottom-5 left-3 flex items-center gap-3 rounded-xl bg-ed-surface-lowest px-4 py-2.5 shadow-xl sm:-bottom-7 sm:-left-7">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-ed-primary-container text-ed-on-primary">
                  <Flame className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-ed-outline">
                    Chuỗi kiên trì
                  </div>
                  <div className="text-[15px] leading-tight font-bold text-ed-primary">
                    7 ngày liên tục
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
