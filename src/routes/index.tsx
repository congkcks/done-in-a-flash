import { createFileRoute } from "@tanstack/react-router";

import { ChapterProgressRail } from "@/components/landing/ChapterProgressRail";
import { FinalCTASection } from "@/components/landing/FinalCTASection";
import { Footer } from "@/components/landing/Footer";
import { GamificationSection } from "@/components/landing/GamificationSection";
import { HeroSection } from "@/components/landing/HeroSection";
import { HowItWorksSection } from "@/components/landing/HowItWorksSection";
import { LearningExperienceSection } from "@/components/landing/LearningExperienceSection";
import { LearningPathSection } from "@/components/landing/LearningPathSection";
import { Navbar } from "@/components/landing/Navbar";
import { VocabularyPreviewSection } from "@/components/landing/VocabularyPreviewSection";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "VocabUp — Hành trình chinh phục từ vựng tiếng Anh A1 đến TOEIC" },
      {
        name: "description",
        content:
          "VocabUp giúp bạn chinh phục 3,522+ từ vựng tiếng Anh theo nhịp điệu tự nhiên qua Flashcard 3D, Quiz đa dạng, Sổ tay tri thức và thuật toán lặp lại ngắt quãng (SRS).",
      },
      {
        property: "og:title",
        content: "VocabUp — Hành trình chinh phục từ vựng tiếng Anh",
      },
      {
        property: "og:description",
        content:
          "Xây dựng vốn từ vựng tiếng Anh bền vững mỗi ngày với Flashcard, bài tập tương tác, Cây tri thức và lộ trình cá nhân hóa.",
      },
      { property: "og:type", content: "website" },
      { property: "og:image", content: "/brand/vocabup-og.png" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "VocabUp — Hành trình chinh phục từ vựng tiếng Anh",
      },
      {
        name: "twitter:description",
        content:
          "Xây dựng vốn từ vựng tiếng Anh bền vững mỗi ngày với Flashcard, bài tập tương tác, Cây tri thức và lộ trình cá nhân hóa.",
      },
      { name: "twitter:image", content: "/brand/vocabup-og.png" },
    ],
  }),
  component: LandingPage,
});

function LandingPage() {
  return (
    <div className="min-h-screen bg-ed-surface text-ed-on-surface antialiased selection:bg-ed-secondary-container selection:text-ed-on-secondary-container">
      <Navbar />
      <ChapterProgressRail />

      <main className="min-h-screen w-full bg-ed-surface pt-20">
        <div className="relative flex w-full flex-col overflow-hidden">
          {/* SVG Guiding Journey Thread (Desktop Panoramic Winding Line) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 hidden overflow-hidden lg:block"
          >
            <svg
              className="h-full w-full"
              fill="none"
              preserveAspectRatio="none"
              viewBox="0 0 1600 7800"
            >
              <path
                d="M 820 180 C 860 480, 1180 600, 1150 940 C 1120 1280, 520 1350, 480 1700 C 440 2050, 1220 2200, 1240 2580 C 1260 2950, 380 3200, 420 3650 C 460 4100, 1140 4350, 1100 4800 C 1060 5250, 780 5550, 800 6100 C 820 6650, 800 7100, 800 7600"
                stroke="#204b3b"
                strokeDasharray="8 8"
                strokeOpacity="0.12"
                strokeWidth="3"
              />
              <circle cx="820" cy="180" fill="#795825" r="6" />
              <circle cx="1150" cy="940" fill="#204b3b" fillOpacity="0.4" r="5" />
              <circle cx="480" cy="1700" fill="#795825" fillOpacity="0.4" r="5" />
              <circle cx="1240" cy="2580" fill="#204b3b" fillOpacity="0.4" r="5" />
              <circle cx="420" cy="3650" fill="#795825" fillOpacity="0.4" r="5" />
              <circle cx="800" cy="6100" fill="#fdd092" r="6" />
            </svg>
          </div>

          <HeroSection />
          <VocabularyPreviewSection />
          <LearningExperienceSection />
          <HowItWorksSection />
          <LearningPathSection />
          <GamificationSection />
          <FinalCTASection />
        </div>
      </main>

      <Footer />
    </div>
  );
}
