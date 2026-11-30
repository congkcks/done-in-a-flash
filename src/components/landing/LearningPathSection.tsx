import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Circle,
  Globe2,
  GraduationCap,
  Hourglass,
} from "lucide-react";

import { useAuth } from "@/features/auth/auth-context";
import { useDemoAuth } from "@/features/shared/demo-auth";

interface TrackPreset {
  id: number;
  title: string;
  subtitle: string;
  icon: typeof Briefcase;
  learnerInitials: string;
  learnerHeader: string;
  learnerDay: string;
  totalText: string;
  totalPercent: number;
  dailyText: string;
  dailyPercent: number;
  dailyNote: string;
  queue: {
    word: string;
    meaning: string;
    badge: string;
    tone: "error" | "secondary" | "primary";
  }[];
}

const TRACK_PRESETS: TrackPreset[] = [
  {
    id: 0,
    title: "TOEIC 750+ & Công sở",
    subtitle: "Mục tiêu 60 ngày · 15 từ / ngày",
    icon: Briefcase,
    learnerInitials: "MA",
    learnerHeader: "Minh Anh · Khóa TOEIC 750+",
    learnerDay: "Tiến trình ngày thứ 28 / 60",
    totalText: "640 / 1,200 từ",
    totalPercent: 53,
    dailyText: "12 / 15 từ",
    dailyPercent: 80,
    dailyNote: "Chỉ còn 3 từ để hoàn thành chuỗi",
    queue: [
      {
        word: "negotiation",
        meaning: "(sự thương lượng)",
        badge: "Cần ôn lại ngay",
        tone: "error",
      },
      {
        word: "turnover",
        meaning: "(doanh số / tốc độ luân chuyển)",
        badge: "Độ nhớ 60%",
        tone: "secondary",
      },
      {
        word: "incentive",
        meaning: "(sự khích lệ, đãi ngộ)",
        badge: "Thuộc 90%",
        tone: "primary",
      },
    ],
  },
  {
    id: 1,
    title: "Bứt phá IELTS 7.5+ Academic",
    subtitle: "Mục tiêu 90 ngày · 20 từ / ngày",
    icon: GraduationCap,
    learnerInitials: "HN",
    learnerHeader: "Hoàng Nam · Khóa IELTS 7.5+",
    learnerDay: "Tiến trình ngày thứ 44 / 90",
    totalText: "910 / 1,800 từ",
    totalPercent: 51,
    dailyText: "18 / 20 từ",
    dailyPercent: 90,
    dailyNote: "Chỉ còn 2 từ học thuật nữa hôm nay",
    queue: [
      {
        word: "mitigate",
        meaning: "(giảm nhẹ, làm dịu bớt)",
        badge: "Cần ôn lại ngay",
        tone: "error",
      },
      {
        word: "ubiquitous",
        meaning: "(có mặt khắp nơi)",
        badge: "Độ nhớ 68%",
        tone: "secondary",
      },
      {
        word: "coherent",
        meaning: "(mạch lạc, chặt chẽ)",
        badge: "Thuộc 94%",
        tone: "primary",
      },
    ],
  },
  {
    id: 2,
    title: "Giao tiếp Toàn cầu & Du lịch",
    subtitle: "Mục tiêu 30 ngày · 10 từ / ngày",
    icon: Globe2,
    learnerInitials: "TT",
    learnerHeader: "Thanh Thảo · Giao Tiếp Toàn Cầu",
    learnerDay: "Tiến trình ngày thứ 19 / 30",
    totalText: "240 / 600 từ",
    totalPercent: 40,
    dailyText: "9 / 10 từ",
    dailyPercent: 90,
    dailyNote: "Chỉ còn 1 từ cuối cùng để giữ chuỗi",
    queue: [
      {
        word: "itinerary",
        meaning: "(lịch trình chuyến đi)",
        badge: "Cần ôn lại ngay",
        tone: "error",
      },
      {
        word: "accommodate",
        meaning: "(đáp ứng, thu xếp chỗ ở)",
        badge: "Độ nhớ 72%",
        tone: "secondary",
      },
      {
        word: "hospitality",
        meaning: "(lòng hiếu khách)",
        badge: "Thuộc 96%",
        tone: "primary",
      },
    ],
  },
];

export function LearningPathSection() {
  const { status } = useAuth();
  const { session, hydrated } = useDemoAuth();
  const [selectedTrackId, setSelectedTrackId] = useState(0);

  const isSignedIn = status === "authenticated" || (hydrated && session.signedIn);
  const currentTrack =
    TRACK_PRESETS.find((track) => track.id === selectedTrackId) ?? TRACK_PRESETS[0]!;

  return (
    <section id="chapter-05" className="relative z-10 w-full bg-ed-surface py-space-2xl">
      <div className="ed-container">
        <div className="grid grid-cols-12 items-center gap-y-10 lg:gap-x-space-gutter">
          {/* Left Goal Selector (Col 5) */}
          <div className="col-span-12 flex flex-col gap-space-lg lg:col-span-5">
            <div className="flex items-center gap-space-sm">
              <span className="ed-label-sm font-bold uppercase tracking-widest text-ed-secondary">
                Lộ trình thích ứng · Chapter 05
              </span>
              <div className="h-px w-16 bg-ed-primary-container/20" />
            </div>

            <h2 className="ed-headline-lg tracking-tight text-ed-primary">
              Lộ trình riêng biệt, đo ni đóng giày cho bạn.
            </h2>

            <p className="ed-body-md text-ed-on-surface-variant">
              Không có hai người học giống nhau. Dù bạn chuẩn bị cho kỳ thi học thuật hay nâng cấp
              tiếng Anh công sở, VocabUp phân bổ dung lượng từ vừa vặn mỗi ngày.
            </p>

            {/* 3 Clickable Journey Tracks */}
            <div className="flex flex-col gap-space-sm pt-space-xs">
              {TRACK_PRESETS.map((track) => {
                const Icon = track.icon;
                const active = track.id === selectedTrackId;
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => setSelectedTrackId(track.id)}
                    aria-pressed={active}
                    className={`group flex items-center justify-between rounded-xl p-space-md text-left transition-all duration-200 ${
                      active
                        ? "bg-ed-surface-container"
                        : "bg-ed-surface-lowest hover:bg-ed-surface-low"
                    }`}
                  >
                    <div className="flex items-center gap-space-md">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg font-bold ${
                          active
                            ? "bg-ed-primary text-ed-on-primary"
                            : "bg-ed-surface-container text-ed-primary"
                        }`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="text-[18px] font-bold text-ed-primary">{track.title}</div>
                        <div className="ed-body-sm text-ed-on-surface-variant">{track.subtitle}</div>
                      </div>
                    </div>
                    {active ? (
                      <CheckCircle2
                        className="h-5 w-5 shrink-0 text-ed-primary"
                        aria-hidden="true"
                      />
                    ) : (
                      <Circle
                        className="h-5 w-5 shrink-0 text-ed-outline group-hover:text-ed-primary"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Personalized Dashboard Preview (Col 7) */}
          <div className="col-span-12 flex flex-col gap-space-lg rounded-xl bg-ed-surface-lowest p-space-lg shadow-2xl sm:p-space-xl lg:col-span-7">
            {/* Learner Header Badge */}
            <div className="flex flex-col justify-between gap-space-sm pb-space-sm sm:flex-row sm:items-center">
              <div className="flex items-center gap-space-md">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ed-primary-container ed-headline-sm font-bold text-ed-on-primary">
                  {currentTrack.learnerInitials}
                </div>
                <div>
                  <div className="text-[18px] font-bold text-ed-primary">
                    {currentTrack.learnerHeader}
                  </div>
                  <div className="ed-label-sm text-ed-on-surface-variant">
                    {currentTrack.learnerDay}
                  </div>
                </div>
              </div>
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-ed-secondary-container px-3 py-1 ed-label-sm font-bold text-ed-on-secondary-container">
                <span className="h-1.5 w-1.5 rounded-full bg-ed-secondary" />
                Đang học tối ưu
              </span>
            </div>

            {/* Dual Progress Metrics */}
            <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
              <div className="flex flex-col gap-2 rounded-xl bg-ed-surface-low p-space-md">
                <div className="flex items-center justify-between ed-label-sm text-ed-on-surface-variant">
                  <span>TỔNG VỐN TỪ ĐÃ NẠP</span>
                  <span className="font-bold text-ed-primary">{currentTrack.totalText}</span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-ed-surface-container">
                  <div
                    className="h-full rounded-full bg-ed-primary transition-all duration-500"
                    style={{ width: `${currentTrack.totalPercent}%` }}
                  />
                </div>
                <span className="text-[12px] text-ed-outline">
                  {currentTrack.totalPercent}% chặng đường thành thạo
                </span>
              </div>

              <div className="flex flex-col gap-2 rounded-xl bg-ed-surface-low p-space-md">
                <div className="flex items-center justify-between ed-label-sm text-ed-on-surface-variant">
                  <span>MỤC TIÊU HÔM NAY</span>
                  <span className="font-bold text-ed-secondary">{currentTrack.dailyText}</span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-ed-surface-container">
                  <div
                    className="h-full rounded-full bg-ed-secondary-container transition-all duration-500"
                    style={{ width: `${currentTrack.dailyPercent}%` }}
                  />
                </div>
                <span className="text-[12px] text-ed-outline">{currentTrack.dailyNote}</span>
              </div>
            </div>

            {/* Spaced Review Queue Sandbox */}
            <div className="flex flex-col gap-space-sm">
              <div className="ed-label-sm font-bold uppercase text-ed-outline">
                Hàng đợi ôn tập ưu tiên theo thuật toán SRS
              </div>
              <div className="flex flex-col gap-2">
                {currentTrack.queue.map((item) => (
                  <div
                    key={item.word}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-ed-surface-container p-space-sm px-3"
                  >
                    <div className="flex items-center gap-2">
                      {item.tone === "error" && (
                        <AlertCircle className="h-4.5 w-4.5 text-ed-error" aria-hidden="true" />
                      )}
                      {item.tone === "secondary" && (
                        <Hourglass className="h-4.5 w-4.5 text-ed-secondary" aria-hidden="true" />
                      )}
                      {item.tone === "primary" && (
                        <BadgeCheck className="h-4.5 w-4.5 text-ed-primary" aria-hidden="true" />
                      )}
                      <span className="font-bold text-ed-primary">{item.word}</span>
                      <span className="ed-body-sm text-ed-on-surface-variant">{item.meaning}</span>
                    </div>
                    <span
                      className={`rounded px-2.5 py-0.5 text-[11px] font-bold ${
                        item.tone === "error"
                          ? "bg-ed-error-container text-ed-on-error-container"
                          : item.tone === "secondary"
                            ? "bg-ed-secondary-fixed text-ed-on-secondary-fixed-variant"
                            : "bg-ed-surface-high text-ed-primary"
                      }`}
                    >
                      {item.badge}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* CTA to Lock In Plan */}
            <Link
              to={isSignedIn ? "/onboarding" : "/register"}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-ed-primary py-space-md ed-label-lg font-bold text-ed-on-primary no-underline shadow-lg transition-all hover:bg-ed-primary-container"
            >
              <span>Tạo lộ trình cá nhân hóa của riêng bạn</span>
              <ArrowRight className="h-4.5 w-4.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
