import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  AudioLines,
  Award,
  BookOpen,
  History,
  Search,
} from "lucide-react";

type FilterCategory = "all" | "ielts" | "toeic" | "oxford";

interface LexiconPreviewCard {
  id: string;
  word: string;
  ipa: string;
  badge: string;
  category: Exclude<FilterCategory, "all">;
  meaningVi: string;
  example: string;
  etymology: string;
  xp: string;
}

const FILTER_OPTIONS: { id: FilterCategory; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "ielts", label: "IELTS 7.5+" },
  { id: "toeic", label: "TOEIC Công sở" },
  { id: "oxford", label: "Oxford 3000" },
];

const METRICS = [
  {
    icon: BookOpen,
    iconBg: "bg-ed-primary-fixed text-ed-primary",
    value: "3,522+",
    label: "Từ vựng tuyển chọn Oxford",
  },
  {
    icon: History,
    iconBg: "bg-ed-secondary-fixed text-ed-secondary",
    value: "4,408+",
    label: "Ngữ cảnh văn học thực tế",
  },
  {
    icon: Award,
    iconBg: "bg-ed-surface-container text-ed-primary",
    value: "6 Cấp độ",
    label: "Khung CEFR A1 đến C2",
  },
  {
    icon: AudioLines,
    iconBg: "bg-ed-tertiary-fixed text-ed-tertiary",
    value: "100%",
    label: "Âm thanh chuẩn bản xứ",
  },
] as const;

const LEXICON_CARDS: LexiconPreviewCard[] = [
  {
    id: "resilient",
    word: "resilient",
    ipa: "/rɪˈzɪl.jənt/",
    badge: "IELTS 7.5 · ADJ",
    category: "ielts",
    meaningVi: "Kiên cường, phục hồi nhanh",
    example: "“A resilient economy can absorb external shocks.”",
    etymology: "Gốc: La-tinh (resilire)",
    xp: "+15 XP",
  },
  {
    id: "persevere",
    word: "persevere",
    ipa: "/ˌpɜː.sɪˈvɪər/",
    badge: "OXFORD B2 · VERB",
    category: "oxford",
    meaningVi: "Kiên trì, bền chí theo đuổi",
    example: "“She persevered in her studies until she achieved fluency.”",
    etymology: "Gốc: La-tinh (perseverare)",
    xp: "+20 XP",
  },
  {
    id: "lucid",
    word: "lucid",
    ipa: "/ˈluː.sɪd/",
    badge: "ACADEMIC C1 · ADJ",
    category: "ielts",
    meaningVi: "Minh bạch, rõ ràng, sáng tỏ",
    example: "“He gave a wonderfully lucid explanation of the concept.”",
    etymology: "Gốc: La-tinh (lux - ánh sáng)",
    xp: "+25 XP",
  },
  {
    id: "ambiguous",
    word: "ambiguous",
    ipa: "/æmˈbɪɡ.ju.əs/",
    badge: "TOEIC 800+ · ADJ",
    category: "toeic",
    meaningVi: "Mơ hồ, nước đôi, đa nghĩa",
    example: "“The contractual agreement had several ambiguous clauses.”",
    etymology: "Gốc: La-tinh (ambigere)",
    xp: "+20 XP",
  },
];

export function VocabularyPreviewSection() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<FilterCategory>("all");

  const filteredCards = useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();
    return LEXICON_CARDS.filter((card) => {
      const matchesCategory =
        selectedCategory === "all" || card.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!normalized) return true;
      return (
        card.word.toLowerCase().includes(normalized) ||
        card.meaningVi.toLowerCase().includes(normalized) ||
        card.badge.toLowerCase().includes(normalized) ||
        card.example.toLowerCase().includes(normalized)
      );
    });
  }, [searchQuery, selectedCategory]);

  return (
    <section id="chapter-02" className="relative z-10 w-full bg-ed-surface-low py-space-2xl">
      <div className="ed-container flex flex-col gap-space-xl">
        {/* Section Header */}
        <div className="flex flex-col justify-between gap-space-lg lg:flex-row lg:items-end">
          <div className="flex max-w-2xl flex-col gap-space-xs">
            <div className="flex items-center gap-space-sm">
              <span className="ed-label-sm font-bold uppercase tracking-widest text-ed-secondary">
                Vũ trụ tri thức · Chapter 02
              </span>
              <div className="h-px w-16 bg-ed-primary-container/20" />
            </div>
            <h2 className="ed-headline-lg tracking-tight text-ed-primary">
              Khám phá thế giới qua 3,522+ tinh hoa từ ngữ.
            </h2>
            <p className="ed-body-md text-ed-on-surface-variant">
              Không học rời rạc từng ký tự. Mỗi từ vựng kết nối với mạng lưới ngữ cảnh, ngữ pháp và
              trường liên tưởng sinh động.
            </p>
          </div>

          {/* Live Quick Search & Filter Controls */}
          <div className="flex flex-col items-stretch gap-space-sm sm:flex-row sm:items-center">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-3 left-3 h-4.5 w-4.5 text-ed-outline"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Tìm kiếm từ vựng (ví dụ: resilient)..."
                aria-label="Tìm kiếm từ vựng mẫu"
                className="w-full rounded-xl bg-ed-surface-lowest py-2.5 pr-4 pl-10 ed-body-sm text-ed-on-surface shadow-sm placeholder:text-ed-outline focus:ring-2 focus:ring-ed-primary-container focus:outline-none sm:w-72"
              />
            </div>
            <span className="hidden text-ed-outline sm:inline">|</span>
            <div
              className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0"
              role="group"
              aria-label="Lọc theo bộ từ vựng"
            >
              {FILTER_OPTIONS.map((option) => {
                const active = selectedCategory === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setSelectedCategory(option.id)}
                    aria-pressed={active}
                    className={`shrink-0 rounded-full px-3 py-1.5 ed-label-sm font-bold transition-colors ${
                      active
                        ? "bg-ed-primary text-ed-on-primary"
                        : "bg-ed-surface-container text-ed-on-surface-variant hover:bg-ed-surface-high"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Panoramic Metrics Bar */}
        <div className="grid grid-cols-2 gap-space-md lg:grid-cols-4">
          {METRICS.map((metric) => {
            const Icon = metric.icon;
            return (
              <div
                key={metric.label}
                className="flex items-start gap-space-md rounded-xl bg-ed-surface-lowest p-space-md shadow-sm sm:p-space-lg"
              >
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${metric.iconBg}`}
                >
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <div className="ed-headline-md font-bold text-ed-primary">{metric.value}</div>
                  <div className="ed-label-sm uppercase tracking-wider text-ed-on-surface-variant">
                    {metric.label}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* 4-Card Horizontal Desktop Showcase */}
        {filteredCards.length > 0 ? (
          <div className="grid grid-cols-1 gap-space-md md:grid-cols-2 lg:grid-cols-4">
            {filteredCards.map((card) => (
              <Link
                key={card.id}
                to="/vocabulary"
                className="group flex flex-col justify-between rounded-xl bg-ed-surface-lowest p-space-lg text-inherit no-underline shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl"
              >
                <div className="flex flex-col gap-space-sm">
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-ed-surface-container px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-ed-primary">
                      {card.badge}
                    </span>
                    <ArrowUpRight
                      className="h-4.5 w-4.5 text-ed-outline transition-colors group-hover:text-ed-primary"
                      aria-hidden="true"
                    />
                  </div>

                  <div>
                    <h3 className="ed-headline-sm font-bold text-ed-primary">{card.word}</h3>
                    <p className="ed-phonetic text-ed-outline">{card.ipa}</p>
                  </div>

                  <div className="pt-space-xs">
                    <p className="ed-label-lg font-bold text-ed-on-surface">{card.meaningVi}</p>
                    <p className="mt-1 ed-body-sm italic text-ed-on-surface-variant">
                      {card.example}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-space-md ed-label-sm text-ed-outline">
                  <span>{card.etymology}</span>
                  <span className="font-bold text-ed-secondary">{card.xp}</span>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl bg-ed-surface-lowest p-space-xl text-center shadow-sm">
            <p className="ed-body-md text-ed-on-surface-variant">
              Chưa thấy từ mẫu khớp với “{searchQuery}” trong thẻ xem nhanh.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedCategory("all");
                }}
                className="rounded-lg bg-ed-surface-container px-4 py-2 ed-label-md font-bold text-ed-primary hover:bg-ed-surface-high"
              >
                Đặt lại bộ lọc mẫu
              </button>
              <Link
                to="/vocabulary"
                className="rounded-lg bg-ed-primary-container px-4 py-2 ed-label-md font-bold text-ed-on-primary no-underline hover:bg-ed-primary"
              >
                Tìm trong kho 3,522+ từ
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
