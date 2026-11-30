import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  CheckCircle2,
  ChevronRight,
  GitBranch,
  Repeat2,
  RotateCcw,
  XCircle,
} from "lucide-react";

const METHOD_STEPS = [
  {
    index: 0,
    num: "1",
    tabLabel: "1. Chi tiết từ",
    title: "Thấu suốt ngữ nghĩa & Gốc từ",
    description:
      "Phân tích tiền tố, hậu tố và nguồn gốc ngữ âm để hiểu vì sao từ lại mang nét nghĩa đó.",
  },
  {
    index: 1,
    num: "2",
    tabLabel: "2. Flashcard 3D",
    title: "Flashcard tương tác 3D",
    description:
      "Rèn luyện khả năng chủ động truy xuất (active recall) thông qua cơ chế phản xạ hai mặt.",
  },
  {
    index: 2,
    num: "3",
    tabLabel: "3. Mini Quiz",
    title: "Thử thách ngữ cảnh (Quiz)",
    description:
      "Vận dụng tức thời vào câu ghép, ngữ cảnh thi cử IELTS/TOEIC và đối thoại thực chiến.",
  },
  {
    index: 3,
    num: "4",
    tabLabel: "4. Sổ tay",
    title: "Lưu vào Sổ tay Tri thức",
    description:
      "Hệ thống phân tầng từ vựng theo chủ đề, tự động lên lịch lặp lại ngắt quãng (SRS).",
  },
] as const;

const QUIZ_OPTIONS = [
  { id: "A", label: "Persist", isCorrect: true },
  { id: "B", label: "Relinquish", isCorrect: false },
  { id: "C", label: "Hesitate", isCorrect: false },
  { id: "D", label: "Waver", isCorrect: false },
] as const;

export function LearningExperienceSection() {
  const [activeStage, setActiveStage] = useState(0);
  const [isCardFlipped, setIsCardFlipped] = useState(false);
  const [selectedQuizOption, setSelectedQuizOption] = useState<string | null>(null);

  const selectedQuizResult = QUIZ_OPTIONS.find((item) => item.id === selectedQuizOption);

  function handleNextStage() {
    setActiveStage((prev) => (prev + 1) % METHOD_STEPS.length);
  }

  return (
    <section id="chapter-03" className="relative z-10 w-full bg-ed-surface py-space-2xl">
      <div className="ed-container">
        <div className="grid grid-cols-12 items-start gap-y-10 lg:gap-x-space-gutter">
          {/* Left Sticky Narrative Guide (Col 4) */}
          <div className="col-span-12 flex flex-col gap-space-md lg:sticky lg:top-28 lg:col-span-4">
            <div className="flex items-center gap-space-sm">
              <span className="ed-label-sm font-bold uppercase tracking-widest text-ed-secondary">
                Phương pháp học sâu · Chapter 03
              </span>
              <div className="h-px w-12 bg-ed-primary-container/20" />
            </div>

            <h2 className="ed-headline-lg tracking-tight text-ed-primary">
              Không chỉ đọc qua.
              <br />
              Hãy biến từ vựng thành <span className="font-normal italic text-ed-secondary">bản năng</span>.
            </h2>

            <p className="ed-body-md text-ed-on-surface-variant">
              4 chặng kích hoạt não bộ chuyển dịch từ vựng từ bộ nhớ tạm thời sang vùng ghi nhớ ngữ
              nghĩa vĩnh cửu.
            </p>

            {/* Interactive Process Steps */}
            <div className="mt-space-md flex flex-col gap-space-sm" role="tablist">
              {METHOD_STEPS.map((step) => {
                const isActive = activeStage === step.index;
                return (
                  <button
                    key={step.index}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveStage(step.index)}
                    className={`flex items-start gap-space-md rounded-xl p-space-md text-left transition-all duration-200 ${
                      isActive ? "bg-ed-surface-container" : "hover:bg-ed-surface-low"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ed-label-md font-bold ${
                        isActive
                          ? "bg-ed-primary text-ed-on-primary"
                          : "bg-ed-surface-container text-ed-primary"
                      }`}
                    >
                      {step.num}
                    </span>
                    <div>
                      <div
                        className={`ed-label-lg font-bold ${
                          isActive ? "text-ed-primary" : "text-ed-on-surface"
                        }`}
                      >
                        {step.title}
                      </div>
                      <div className="mt-0.5 ed-body-sm text-ed-on-surface-variant">
                        {step.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Interactive Sandbox Stage (Col 8) */}
          <div className="col-span-12 flex flex-col gap-space-md lg:col-span-8">
            {/* Sandbox Navigation Tab Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-ed-surface-lowest p-1.5 shadow-sm">
              <div className="flex flex-wrap items-center gap-1">
                {METHOD_STEPS.map((step) => {
                  const isActive = activeStage === step.index;
                  return (
                    <button
                      key={step.index}
                      type="button"
                      onClick={() => setActiveStage(step.index)}
                      className={`rounded-lg px-4 py-1.5 ed-label-md font-bold transition-colors ${
                        isActive
                          ? "bg-ed-primary text-ed-on-primary"
                          : "text-ed-on-surface-variant hover:text-ed-on-surface"
                      }`}
                    >
                      {step.tabLabel}
                    </button>
                  );
                })}
              </div>
              <div className="hidden items-center gap-2 pr-3 ed-label-sm text-ed-outline sm:flex">
                <span className="h-2 w-2 rounded-full bg-ed-secondary-container" />
                <span>Mẫu thử: persevere</span>
              </div>
            </div>

            {/* Dynamic Tab Content Stages */}
            <div className="relative flex min-h-[500px] flex-col justify-between rounded-xl bg-ed-surface-lowest p-space-lg shadow-xl sm:p-space-xl">
              {activeStage === 0 && (
                <div className="flex flex-col gap-space-lg">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-ed-secondary-container px-2 py-0.5 text-[11px] font-bold text-ed-on-secondary-container">
                          CEFR B2
                        </span>
                        <span className="ed-label-sm text-ed-outline">verb / intransitive</span>
                      </div>
                      <h3 className="mt-1 ed-headline-lg font-bold text-ed-primary">persevere</h3>
                      <div className="ed-phonetic text-ed-outline">/ˌpɜː.sɪˈvɪər/</div>
                    </div>
                    <div className="rounded-lg bg-ed-surface-container p-2.5 text-ed-primary">
                      <GitBranch className="h-6 w-6" aria-hidden="true" />
                    </div>
                  </div>

                  {/* Etymology Anatomy */}
                  <div className="grid grid-cols-1 gap-space-md md:grid-cols-3">
                    <div className="rounded-lg bg-ed-surface-low p-space-md">
                      <span className="ed-label-sm font-bold uppercase text-ed-secondary">
                        Tiền tố: Per-
                      </span>
                      <p className="mt-1 ed-body-sm text-ed-on-surface">
                        “Xuyên suốt, hoàn toàn” (throughout, thoroughly).
                      </p>
                    </div>
                    <div className="rounded-lg bg-ed-surface-low p-space-md">
                      <span className="ed-label-sm font-bold uppercase text-ed-secondary">
                        Gốc: Severus
                      </span>
                      <p className="mt-1 ed-body-sm text-ed-on-surface">
                        “Nghiêm cẩn, kiên định, kỷ luật sắt đá”.
                      </p>
                    </div>
                    <div className="rounded-lg bg-ed-surface-low p-space-md">
                      <span className="ed-label-sm font-bold uppercase text-ed-secondary">
                        Ý niệm tổng thể
                      </span>
                      <p className="mt-1 ed-body-sm text-ed-on-surface">
                        Giữ vững ý chí xuyên qua mọi chông gai.
                      </p>
                    </div>
                  </div>

                  {/* Collocations */}
                  <div className="rounded-lg bg-ed-surface-container p-space-md">
                    <span className="ed-label-sm font-bold uppercase tracking-wider text-ed-primary">
                      Cụm từ phối hợp kinh điển (Collocations)
                    </span>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <span className="rounded-md bg-ed-surface-lowest px-3 py-1 ed-body-sm font-semibold text-ed-primary">
                        persevere with / in something
                      </span>
                      <span className="rounded-md bg-ed-surface-lowest px-3 py-1 ed-body-sm font-semibold text-ed-primary">
                        persevere through adversity
                      </span>
                      <span className="rounded-md bg-ed-surface-lowest px-3 py-1 ed-body-sm font-semibold text-ed-primary">
                        persevere until success
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {activeStage === 1 && (
                <div className="flex flex-col items-center justify-center py-space-xl">
                  <button
                    type="button"
                    onClick={() => setIsCardFlipped((prev) => !prev)}
                    aria-pressed={isCardFlipped}
                    className="relative flex h-80 w-full max-w-md cursor-pointer flex-col justify-between rounded-xl bg-gradient-to-br from-ed-surface-container to-ed-surface-low p-space-xl text-left shadow-xl transition-all duration-300 select-none"
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="ed-label-sm font-bold uppercase text-ed-secondary">
                        {isCardFlipped ? "Mặt sau · Giải nghĩa" : "Mặt trước · Nhận diện"}
                      </span>
                      <Repeat2 className="h-5 w-5 text-ed-outline" aria-hidden="true" />
                    </div>

                    {!isCardFlipped ? (
                      <div className="my-auto flex w-full flex-col items-center text-center">
                        <div className="ed-headline-lg font-bold text-ed-primary">persevere</div>
                        <div className="mt-1 ed-phonetic text-ed-on-surface-variant">
                          /ˌpɜː.sɪˈvɪər/
                        </div>
                        <span className="mt-4 rounded-full bg-ed-surface-lowest px-3.5 py-1 text-[12px] font-bold text-ed-primary shadow-sm">
                          Bấm để lật xem giải nghĩa &amp; ví dụ
                        </span>
                      </div>
                    ) : (
                      <div className="my-auto flex w-full flex-col items-center text-center">
                        <div className="ed-headline-md font-bold text-ed-secondary">
                          Kiên trì, bền chí
                        </div>
                        <p className="mt-2 ed-body-md italic text-ed-on-surface-variant">
                          “If you persevere, you will surpass your limits.”
                        </p>
                        <span className="mt-4 rounded-full bg-ed-primary px-3.5 py-1 text-[12px] font-bold text-ed-on-primary">
                          Bấm để lật lại
                        </span>
                      </div>
                    )}

                    <div className="flex w-full items-center justify-between text-[12px] text-ed-outline">
                      <span>Từ 1 / 10 hôm nay</span>
                      <span>Độ tin cậy: Cao</span>
                    </div>
                  </button>
                </div>
              )}

              {activeStage === 2 && (
                <div className="flex flex-col gap-space-lg">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-ed-secondary-container px-3 py-1 ed-label-sm font-bold text-ed-on-secondary-container">
                      Thử thách phản xạ nhanh
                    </span>
                    <span
                      className={`ed-label-sm font-bold ${
                        selectedQuizResult?.isCorrect ? "text-ed-secondary" : "text-ed-primary"
                      }`}
                    >
                      {selectedQuizResult?.isCorrect ? "✓ +20 XP Đã nhận!" : "+20 XP khi đúng"}
                    </span>
                  </div>

                  <div>
                    <span className="ed-label-sm uppercase text-ed-outline">Câu hỏi ngữ cảnh</span>
                    <p className="mt-1 ed-headline-sm font-semibold text-ed-on-surface">
                      Chọn từ{" "}
                      <strong className="text-ed-primary underline">đồng nghĩa thích hợp nhất</strong>{" "}
                      với “persevere” trong bối cảnh vượt qua khó khăn dự án:
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
                    {QUIZ_OPTIONS.map((option) => {
                      const isChosen = selectedQuizOption === option.id;
                      const answered = selectedQuizOption !== null;
                      const showAsCorrect = answered && option.isCorrect;
                      const showAsWrong = answered && isChosen && !option.isCorrect;

                      let styleClass =
                        "bg-ed-surface-container text-ed-on-surface hover:bg-ed-surface-high";
                      if (showAsCorrect) {
                        styleClass =
                          "bg-ed-secondary-container text-ed-on-secondary-container font-semibold";
                      } else if (showAsWrong) {
                        styleClass = "bg-ed-error-container text-ed-on-error-container";
                      }

                      return (
                        <button
                          key={option.id}
                          type="button"
                          disabled={answered}
                          onClick={() => setSelectedQuizOption(option.id)}
                          className={`flex items-center justify-between rounded-xl p-space-md text-left ed-body-md transition-colors ${styleClass}`}
                        >
                          <span>
                            <strong>{option.id}.</strong> {option.label}
                          </span>
                          {showAsCorrect && (
                            <CheckCircle2 className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                          )}
                          {showAsWrong && (
                            <XCircle className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {selectedQuizResult && (
                    <div className="flex flex-col justify-between gap-3 rounded-lg bg-ed-surface-low p-space-md sm:flex-row sm:items-center">
                      <p className="ed-body-sm font-semibold text-ed-primary">
                        {selectedQuizResult.isCorrect
                          ? "✓ Chính xác! “Persist” mang sắc thái tương đồng biểu thị việc bền chí hành động dẫu đối mặt trắc trở."
                          : "Đáp án đúng là A. “Persist” (kiên trì, bền bỉ)."}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSelectedQuizOption(null)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-ed-surface-container px-3 py-1.5 ed-label-sm font-bold text-ed-primary hover:bg-ed-surface-high"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Thử lại</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeStage === 3 && (
                <div className="flex flex-col gap-space-md">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="ed-headline-sm font-bold text-ed-primary">
                        Sổ tay Từ vựng Chuyên sâu
                      </h3>
                      <p className="ed-body-sm text-ed-on-surface-variant">
                        Phân loại theo cấu trúc thẻ thông minh và đồng bộ tức thời.
                      </p>
                    </div>
                    <span className="rounded bg-ed-surface-container px-3 py-1 ed-label-sm font-bold text-ed-primary">
                      Tổng: 420 từ đã lưu
                    </span>
                  </div>

                  <div className="flex flex-col gap-2 pt-2">
                    <div className="flex items-center justify-between rounded-lg bg-ed-surface-low p-3">
                      <div className="flex items-center gap-3">
                        <span className="h-2.5 w-2.5 rounded-full bg-ed-primary" />
                        <span className="font-bold text-ed-primary">persevere</span>
                        <span className="ed-body-sm text-ed-on-surface-variant">
                          kiên trì, bền chí
                        </span>
                      </div>
                      <span className="ed-label-sm font-bold text-ed-secondary">
                        Ôn tập sau 3 ngày
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-ed-surface-low p-3">
                      <div className="flex items-center gap-3">
                        <span className="h-2.5 w-2.5 rounded-full bg-ed-secondary" />
                        <span className="font-bold text-ed-primary">resilient</span>
                        <span className="ed-body-sm text-ed-on-surface-variant">
                          kiên cường, dẻo dai
                        </span>
                      </div>
                      <span className="ed-label-sm font-bold text-ed-secondary">Ôn tập ngày mai</span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-ed-surface-low p-3">
                      <div className="flex items-center gap-3">
                        <span className="h-2.5 w-2.5 rounded-full bg-ed-tertiary" />
                        <span className="font-bold text-ed-primary">lucid</span>
                        <span className="ed-body-sm text-ed-on-surface-variant">
                          sáng tỏ, minh bạch
                        </span>
                      </div>
                      <span className="ed-label-sm font-bold text-ed-outline">
                        Đã thuần thục (98%)
                      </span>
                    </div>
                  </div>

                  <div className="pt-2">
                    <Link
                      to="/notebook"
                      className="inline-flex items-center gap-1.5 ed-label-md font-bold text-ed-primary no-underline hover:text-ed-secondary"
                    >
                      <span>Mở Sổ tay của bạn</span>
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              )}

              {/* Stage Footer Control */}
              <div className="flex items-center justify-between pt-space-md">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-ed-primary" />
                  <span className="ed-label-sm text-ed-on-surface-variant">
                    Giai đoạn thực hành trực quan VocabUp
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleNextStage}
                  className="flex items-center gap-1 ed-label-md font-bold text-ed-primary transition-colors hover:text-ed-secondary"
                >
                  <span>Chặng tiếp theo</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
