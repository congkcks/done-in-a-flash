import { useEffect, useState } from "react";

type SrsRating = "again" | "hard" | "good" | "easy";

const SRS_STAGES = [
  {
    id: "again" as SrsRating,
    stage: "Chặng 01 · Sau 10 phút",
    title: "Kích hoạt ban đầu",
    description: "Định hình âm thanh & mặt chữ trong vùng vỏ não thính giác và thị giác.",
    accentClass: "bg-ed-secondary-fixed",
    labelClass: "text-ed-secondary-fixed",
  },
  {
    id: "hard" as SrsRating,
    stage: "Chặng 02 · Sau 1 ngày",
    title: "Chặn đứng điểm rơi",
    description: "Khắc phục 60% lượng kiến thức tự nhiên bị đào thải sau 24 giờ ngủ sâu.",
    accentClass: "bg-ed-secondary-fixed",
    labelClass: "text-ed-secondary-fixed",
  },
  {
    id: "good" as SrsRating,
    stage: "Chặng 03 · Sau 3 ngày",
    title: "Củng cố liên kết",
    description: "Gắn kết từ vựng vào chuỗi liên tưởng ngữ pháp và thói quen đặt câu.",
    accentClass: "bg-ed-secondary-fixed",
    labelClass: "text-ed-secondary-fixed",
  },
  {
    id: "easy" as SrsRating,
    stage: "Chặng 04 · Sau 7 ngày",
    title: "Khắc sâu vĩnh cửu",
    description: "Chuyển hóa hoàn toàn thành phản xạ vô điều kiện khi nghe nói đọc viết.",
    accentClass: "bg-ed-primary-fixed",
    labelClass: "text-ed-primary-fixed-dim",
  },
] as const;

const EVAL_BUTTONS: { id: SrsRating; label: string; summary: string; classes: string }[] = [
  {
    id: "again",
    label: "Lặp lại (10 phút)",
    summary: "10 phút",
    classes: "bg-ed-error-container text-ed-on-error-container",
  },
  {
    id: "hard",
    label: "Khó (1 ngày)",
    summary: "1 ngày",
    classes: "bg-ed-surface-container text-ed-primary",
  },
  {
    id: "good",
    label: "Tốt (3 ngày)",
    summary: "3 ngày",
    classes: "bg-ed-surface-high text-ed-primary",
  },
  {
    id: "easy",
    label: "Dễ (7 ngày)",
    summary: "7 ngày",
    classes: "bg-ed-secondary-container text-ed-on-secondary-container",
  },
];

export function HowItWorksSection() {
  const [selectedRating, setSelectedRating] = useState<SrsRating | null>(null);
  const [toastVisible, setToastVisible] = useState(false);

  useEffect(() => {
    if (!toastVisible) return;
    const timer = window.setTimeout(() => setToastVisible(false), 3200);
    return () => window.clearTimeout(timer);
  }, [toastVisible]);

  function handleEvaluate(rating: SrsRating) {
    setSelectedRating(rating);
    setToastVisible(true);
  }

  const chosenEval = EVAL_BUTTONS.find((btn) => btn.id === selectedRating);

  return (
    <section
      id="chapter-04"
      className="relative z-10 w-full bg-ed-primary py-space-2xl text-ed-on-primary"
    >
      <div className="ed-container flex flex-col gap-space-2xl">
        {/* Section Header */}
        <div className="flex flex-col justify-between gap-space-lg lg:flex-row lg:items-end">
          <div className="flex max-w-2xl flex-col gap-space-xs">
            <div className="flex items-center gap-space-sm">
              <span className="ed-label-sm font-bold uppercase tracking-widest text-ed-secondary-fixed">
                Đường cong lãng quên · Chapter 04
              </span>
              <div className="h-px w-16 bg-ed-primary-fixed/20" />
            </div>
            <h2 className="ed-headline-lg tracking-tight text-ed-surface-bright">
              Ghi nhớ hôm nay.
              <br />
              Nhớ sâu hơn ngày mai với{" "}
              <span className="font-normal italic text-ed-secondary-fixed">SRS</span>.
            </h2>
            <p className="ed-body-md leading-relaxed text-ed-primary-fixed">
              Áp dụng thuật toán Lặp lại Ngắt quãng (Spaced Repetition System). Can thiệp chính xác
              vào thời điểm từ vựng chuẩn bị trôi khỏi tâm trí để ghim chặt vào trí nhớ dài hạn.
            </p>
          </div>

          {/* Real-time Retention Rate Meter */}
          <div className="flex items-center gap-space-md rounded-xl bg-ed-primary-container p-space-md shadow-lg">
            <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                <path
                  className="text-ed-on-primary-fixed-variant"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                />
                <path
                  className="text-ed-secondary-fixed"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke="currentColor"
                  strokeDasharray="92, 100"
                  strokeLinecap="round"
                  strokeWidth="3.5"
                />
              </svg>
              <span className="absolute text-[16px] font-bold text-ed-on-primary">92%</span>
            </div>
            <div>
              <div className="ed-label-sm font-bold uppercase text-ed-secondary-fixed">
                Độ bền trí nhớ sau 30 ngày
              </div>
              <div className="ed-body-sm text-ed-primary-fixed">
                Tối ưu hóa hơn 4.2 lần so với học thuộc truyền thống
              </div>
            </div>
          </div>
        </div>

        {/* Panoramic Desktop SRS Interactive Curve Visualization */}
        <div className="relative overflow-hidden rounded-xl bg-ed-primary-container/60 p-space-lg shadow-2xl sm:p-space-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-space-lg ed-label-sm text-ed-primary-fixed-dim">
            <span>TỶ LỆ GHI NHỚ NÃO BỘ (%)</span>
            <span>TIẾN TRÌNH THỜI GIAN THEO LỊCH ÔN TẬP THÔNG MINH</span>
          </div>

          {/* Panoramic SVG Curve Diagram */}
          <div className="relative h-56 w-full lg:h-72">
            <svg
              className="h-full w-full overflow-visible"
              fill="none"
              preserveAspectRatio="none"
              viewBox="0 0 1200 240"
              aria-hidden="true"
            >
              <line
                stroke="#ffffff"
                strokeDasharray="4 4"
                strokeOpacity="0.08"
                x1="0"
                x2="1200"
                y1="40"
                y2="40"
              />
              <line
                stroke="#ffffff"
                strokeDasharray="4 4"
                strokeOpacity="0.08"
                x1="0"
                x2="1200"
                y1="100"
                y2="100"
              />
              <line
                stroke="#ffffff"
                strokeDasharray="4 4"
                strokeOpacity="0.08"
                x1="0"
                x2="1200"
                y1="160"
                y2="160"
              />

              {/* Ebbinghaus Decaying Forgetting Curve */}
              <path
                d="M 50 40 C 150 160, 250 210, 450 220 C 700 225, 1100 230, 1150 230"
                stroke="#ffb4ab"
                strokeDasharray="6 6"
                strokeOpacity="0.45"
                strokeWidth="2.5"
              />

              {/* VocabUp Spaced Repetition Curve */}
              <path
                d="M 50 40 C 120 120, 200 130, 260 50 C 350 110, 450 100, 520 45 C 650 90, 750 80, 800 42 C 920 60, 1050 50, 1150 40"
                stroke="#ffddb2"
                strokeLinecap="round"
                strokeWidth="4"
              />

              <circle
                cx="50"
                cy="40"
                r={selectedRating === "again" ? 10 : 7}
                fill="#ffddb2"
              />
              <circle
                cx="260"
                cy="50"
                r={selectedRating === "hard" ? 10 : 7}
                fill="#ffddb2"
              />
              <circle
                cx="520"
                cy="45"
                r={selectedRating === "good" ? 10 : 7}
                fill="#ffddb2"
              />
              <circle cx="800" cy="42" r={7} fill="#ffddb2" />
              <circle
                cx="1150"
                cy="40"
                r={selectedRating === "easy" ? 11 : 8}
                fill="#beedd7"
              />
            </svg>
          </div>

          {/* 4 Interactive SRS Nodes */}
          <div className="grid grid-cols-1 gap-space-md pt-space-lg md:grid-cols-2 lg:grid-cols-4">
            {SRS_STAGES.map((stage) => {
              const highlighted = selectedRating === stage.id;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => handleEvaluate(stage.id)}
                  className={`flex flex-col gap-1 rounded-lg p-space-md text-left transition-all ${
                    highlighted
                      ? "bg-ed-primary-container ring-2 ring-ed-secondary-fixed"
                      : "bg-ed-primary-container/80 hover:bg-ed-primary-container"
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className={`ed-label-sm font-bold ${stage.labelClass}`}>
                      {stage.stage}
                    </span>
                    <span className={`h-2 w-2 rounded-full ${stage.accentClass}`} />
                  </div>
                  <div className="ed-headline-sm font-bold text-ed-surface-bright">
                    {stage.title}
                  </div>
                  <p className="mt-1 ed-body-sm text-ed-primary-fixed">{stage.description}</p>
                </button>
              );
            })}
          </div>

          {/* SRS Interactive Evaluation Console Sandbox */}
          <div className="mt-space-xl flex flex-col items-start justify-between gap-space-lg rounded-xl bg-ed-primary/80 p-space-lg lg:flex-row lg:items-center">
            <div>
              <div className="ed-label-sm uppercase tracking-wider text-ed-secondary-fixed">
                Thử nghiệm giải thuật
              </div>
              <div className="ed-headline-sm font-semibold text-ed-surface-bright">
                Bạn đánh giá mức độ nhớ từ “abandon” như thế nào?
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-space-sm">
              {EVAL_BUTTONS.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => handleEvaluate(btn.id)}
                  aria-pressed={selectedRating === btn.id}
                  className={`rounded-lg px-space-md py-space-sm ed-label-md font-bold transition-opacity hover:opacity-90 ${
                    btn.classes
                  } ${selectedRating === btn.id ? "ring-2 ring-white/80" : ""}`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          {toastVisible && chosenEval && (
            <div
              role="status"
              className="mt-space-sm text-center ed-label-sm text-ed-secondary-fixed"
            >
              ✓ Thuật toán đã cập nhật chu kỳ ôn tập kế tiếp ({chosenEval.summary}) vào hệ thống
              nhớ thông minh.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
