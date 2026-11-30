import { useState } from "react";
import { Brain, Shield, Trophy } from "lucide-react";

interface TreeSprout {
  word: string;
  ipa: string;
  meaning: string;
  example: string;
  x: number;
  y: number;
  rx: number;
  ry: number;
  fill: string;
  textColor: string;
  fontSize: number;
}

const TREE_SPROUTS: TreeSprout[] = [
  {
    word: "clarity",
    ipa: "/ˈklær.ə.ti/",
    meaning: "Sự sáng rõ, mạch lạc trong diễn đạt.",
    example: "“She writes with remarkable clarity.”",
    x: 110,
    y: 115,
    rx: 28,
    ry: 14,
    fill: "#ffffff",
    textColor: "#204b3b",
    fontSize: 11,
  },
  {
    word: "fluent",
    ipa: "/ˈfluː.ənt/",
    meaning: "Trôi chảy, lưu loát tự nhiên.",
    example: "“He became fluent after six months of daily recall.”",
    x: 320,
    y: 110,
    rx: 28,
    ry: 14,
    fill: "#ffffff",
    textColor: "#204b3b",
    fontSize: 11,
  },
  {
    word: "profound",
    ipa: "/prəˈfaʊnd/",
    meaning: "Sâu sắc, uyên thâm, giàu ý nghĩa.",
    example: "“Books leave a profound impression on our vocabulary.”",
    x: 225,
    y: 75,
    rx: 34,
    ry: 16,
    fill: "#fdd092",
    textColor: "#785724",
    fontSize: 12,
  },
  {
    word: "excel",
    ipa: "/ɪkˈsel/",
    meaning: "Xuất sắc, vượt trội trong lĩnh vực nào đó.",
    example: "“Consistent learners excel in both speaking and writing.”",
    x: 50,
    y: 70,
    rx: 26,
    ry: 13,
    fill: "#ffffff",
    textColor: "#204b3b",
    fontSize: 11,
  },
  {
    word: "articulate",
    ipa: "/ɑːˈtɪk.jə.lət/",
    meaning: "Diễn đạt lưu loát, gãy gọn ý tưởng.",
    example: "“An articulate speaker chooses every word thoughtfully.”",
    x: 390,
    y: 60,
    rx: 30,
    ry: 14,
    fill: "#ffffff",
    textColor: "#204b3b",
    fontSize: 10,
  },
  {
    word: "resilient",
    ipa: "/rɪˈzɪl.jənt/",
    meaning: "Kiên cường, nhanh chóng phục hồi.",
    example: "“Resilient habits outlast short bursts of motivation.”",
    x: 210,
    y: 160,
    rx: 28,
    ry: 13,
    fill: "#e5f8ee",
    textColor: "#043426",
    fontSize: 10,
  },
];

export function GamificationSection() {
  const [selectedLeaf, setSelectedLeaf] = useState<TreeSprout | null>(null);

  return (
    <section id="chapter-06" className="relative z-10 w-full bg-ed-surface-low py-space-2xl">
      <div className="ed-container flex flex-col gap-space-xl">
        {/* Section Header */}
        <div className="mx-auto flex max-w-3xl flex-col gap-space-xs text-center">
          <div className="flex items-center justify-center gap-space-sm">
            <span className="ed-label-sm font-bold uppercase tracking-widest text-ed-secondary">
              Hệ sinh thái tri thức · Chapter 06
            </span>
          </div>
          <h2 className="ed-headline-lg tracking-tight text-ed-primary">
            Càng học, gốc càng sâu. Tán lá tri thức càng xum xuê.
          </h2>
          <p className="ed-body-md text-ed-on-surface-variant">
            Mỗi từ vựng bạn thuần thục nuôi dưỡng một tế bào của Cây Tri Thức. Ngắm nhìn năng lực
            tiếng Anh lớn dậy mỗi ngày dưới hình hài hữu cơ thanh khiết.
          </p>
        </div>

        {/* Monumental Desktop Tree Layout */}
        <div className="grid grid-cols-12 items-center gap-y-8 lg:gap-x-space-gutter">
          {/* Left Stats (Col 3) */}
          <div className="order-2 col-span-12 flex flex-col gap-space-md lg:order-1 lg:col-span-3">
            <div className="flex flex-col gap-1 rounded-xl bg-ed-surface-lowest p-space-lg shadow-sm">
              <span className="ed-label-sm font-bold uppercase tracking-wider text-ed-secondary">
                Cột mốc kiên trì
              </span>
              <div className="ed-headline-sm font-bold text-ed-primary">21 Ngày Liên Tục 🔥</div>
              <p className="mt-1 ed-body-sm text-ed-on-surface-variant">
                Nằm trong top 5% học viên bền bỉ nhất toàn cộng đồng.
              </p>
            </div>

            <div className="flex flex-col gap-1 rounded-xl bg-ed-surface-lowest p-space-lg shadow-sm">
              <span className="ed-label-sm font-bold uppercase tracking-wider text-ed-secondary">
                Lượng từ kích hoạt
              </span>
              <div className="ed-headline-sm font-bold text-ed-primary">820 Từ Vựng</div>
              <p className="mt-1 ed-body-sm text-ed-on-surface-variant">
                Đã chuyển hóa thành phản xạ vô điều kiện trong đối thoại thực tế.
              </p>
            </div>

            <div className="flex flex-col gap-1 rounded-xl bg-ed-surface-lowest p-space-lg shadow-sm">
              <span className="ed-label-sm font-bold uppercase tracking-wider text-ed-secondary">
                Độ chính xác Quiz
              </span>
              <div className="ed-headline-sm font-bold text-ed-primary">94.6% Trung Bình</div>
              <p className="mt-1 ed-body-sm text-ed-on-surface-variant">
                Tỷ lệ chọn đáp án chuẩn xác ngay lần thử thách đầu tiên.
              </p>
            </div>
          </div>

          {/* Center Monumental SVG Knowledge Tree (Col 6) */}
          <div className="relative order-1 col-span-12 flex flex-col items-center justify-center lg:order-2 lg:col-span-6">
            <div
              className="pointer-events-none absolute h-[340px] w-[340px] rounded-full bg-ed-secondary-fixed/45 blur-3xl sm:h-[450px] sm:w-[450px]"
              aria-hidden="true"
            />
            <div className="relative h-[380px] w-full max-w-[560px] sm:h-[460px]">
              <svg className="h-full w-full" fill="none" viewBox="0 0 500 450">
                <path
                  d="M 250 380 Q 230 420 180 440 M 250 380 Q 270 420 320 440 M 250 380 L 250 445"
                  opacity="0.6"
                  stroke="#204b3b"
                  strokeLinecap="round"
                  strokeWidth="4"
                />
                <path
                  d="M 250 380 C 245 320, 240 260, 250 200"
                  stroke="#204b3b"
                  strokeLinecap="round"
                  strokeWidth="12"
                />
                <path
                  d="M 250 240 C 230 200, 170 170, 130 140"
                  stroke="#204b3b"
                  strokeLinecap="round"
                  strokeWidth="6"
                />
                <path
                  d="M 250 220 C 270 180, 330 160, 370 130"
                  stroke="#204b3b"
                  strokeLinecap="round"
                  strokeWidth="6"
                />
                <path
                  d="M 250 200 L 250 100"
                  stroke="#204b3b"
                  strokeLinecap="round"
                  strokeWidth="5"
                />
                <path
                  d="M 170 160 C 150 130, 110 110, 80 90"
                  stroke="#204b3b"
                  strokeLinecap="round"
                  strokeWidth="3"
                />
                <path
                  d="M 330 150 C 360 120, 400 100, 430 80"
                  stroke="#204b3b"
                  strokeLinecap="round"
                  strokeWidth="3"
                />

                {TREE_SPROUTS.map((leaf) => {
                  const active = selectedLeaf?.word === leaf.word;
                  return (
                    <g
                      key={leaf.word}
                      role="button"
                      tabIndex={0}
                      aria-label={`Xem định nghĩa từ ${leaf.word}`}
                      onClick={() => setSelectedLeaf(leaf)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedLeaf(leaf);
                        }
                      }}
                      className="cursor-pointer transition-opacity hover:opacity-90"
                      transform={`translate(${leaf.x}, ${leaf.y})`}
                    >
                      <ellipse
                        cx={leaf.rx === 34 ? 25 : 22}
                        cy={12}
                        rx={leaf.rx}
                        ry={leaf.ry}
                        fill={active ? "#043426" : leaf.fill}
                        stroke={active ? "#fdd092" : "rgba(32,75,59,0.12)"}
                        strokeWidth={active ? 2 : 1}
                      />
                      <text
                        x={leaf.rx === 34 ? 25 : 22}
                        y={16}
                        textAnchor="middle"
                        fontFamily="Be Vietnam Pro, sans-serif"
                        fontSize={leaf.fontSize}
                        fontWeight="700"
                        fill={active ? "#ffffff" : leaf.textColor}
                      >
                        {leaf.word}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {selectedLeaf ? (
              <div className="relative z-10 mt-2 max-w-md rounded-xl bg-ed-surface-lowest px-5 py-3 text-center shadow-md">
                <div className="flex items-center justify-center gap-2">
                  <span className="font-bold text-ed-primary">{selectedLeaf.word}</span>
                  <span className="ed-label-sm text-ed-outline">{selectedLeaf.ipa}</span>
                </div>
                <p className="mt-1 ed-body-sm font-semibold text-ed-on-surface">
                  {selectedLeaf.meaning}
                </p>
                <p className="mt-0.5 ed-label-sm italic text-ed-on-surface-variant">
                  {selectedLeaf.example}
                </p>
              </div>
            ) : (
              <span className="mt-2 text-center ed-label-sm text-ed-on-surface-variant">
                Bấm vào từng chồi lá để kiểm tra định nghĩa tương ứng
              </span>
            )}
          </div>

          {/* Right Achievements Badges (Col 3) */}
          <div className="order-3 col-span-12 flex flex-col gap-space-md lg:col-span-3">
            <div className="flex items-start gap-space-md rounded-xl bg-ed-surface-lowest p-space-lg shadow-sm">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-ed-secondary-container text-ed-on-secondary-container">
                <Trophy className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <div className="text-[16px] font-bold text-ed-primary">Nhà Thám Hiểm Từ Vựng</div>
                <p className="mt-0.5 ed-body-sm text-ed-on-surface-variant">
                  Mở khóa thành công trọn vẹn 10 chuyên đề học thuật.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-space-md rounded-xl bg-ed-surface-lowest p-space-lg shadow-sm">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-ed-primary-fixed text-ed-primary">
                <Shield className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <div className="text-[16px] font-bold text-ed-primary">Kỷ Luật Thép</div>
                <p className="mt-0.5 ed-body-sm text-ed-on-surface-variant">
                  Duy trì thói quen mở bài học liên tục 7 ngày không ngắt quãng.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-space-md rounded-xl bg-ed-surface-lowest p-space-lg shadow-sm">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-ed-surface-container text-ed-primary">
                <Brain className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <div className="text-[16px] font-bold text-ed-primary">Bậc Thầy Trí Nhớ</div>
                <p className="mt-0.5 ed-body-sm text-ed-on-surface-variant">
                  Đạt độ hồi tưởng bền vững trên 90% theo thang SRS.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
