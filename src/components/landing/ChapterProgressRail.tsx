import { useEffect, useState } from "react";

const CHAPTERS = [
  { id: "chapter-01", num: "01", label: "01 / 07 · Khởi nguyên" },
  { id: "chapter-02", num: "02", label: "02 · Rễ sâu ngôn từ" },
  { id: "chapter-03", num: "03", label: "03 · Mạch ngầm ngữ cảnh" },
  { id: "chapter-04", num: "04", label: "04 · Thân cây liên kết" },
  { id: "chapter-05", num: "05", label: "05 · Tán lá tư duy" },
  { id: "chapter-06", num: "06", label: "06 · Hoa trái lưu loát" },
  { id: "chapter-07", num: "07", label: "07 · Vườn tri thức vô tận" },
] as const;

export function ChapterProgressRail() {
  const [activeId, setActiveId] = useState<string>("chapter-01");

  useEffect(() => {
    if (typeof window === "undefined") return;

    function handleScroll() {
      const marker = window.scrollY + window.innerHeight * 0.35;
      let current: string = CHAPTERS[0].id;
      for (const ch of CHAPTERS) {
        const el = document.getElementById(ch.id);
        if (el && el.offsetTop <= marker) {
          current = ch.id;
        }
      }
      setActiveId(current);
    }

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <aside
      className="pointer-events-none fixed top-1/2 right-8 z-40 hidden -translate-y-1/2 flex-col items-end gap-space-md 2xl:flex"
      aria-label="Tiến trình chương"
    >
      <div className="pointer-events-auto flex flex-col gap-space-sm rounded-xl bg-ed-surface-lowest/90 p-space-md shadow-[0_12px_32px_-4px_rgba(24,40,34,0.08)] backdrop-blur-md">
        <div className="mb-1 ed-label-sm uppercase tracking-wider text-ed-secondary">
          Tiến trình chương
        </div>
        {CHAPTERS.map((chapter) => {
          const isActive = activeId === chapter.id;
          return (
            <a
              key={chapter.id}
              href={`#${chapter.id}`}
              onClick={() => setActiveId(chapter.id)}
              aria-current={isActive ? "location" : undefined}
              className={`flex items-center gap-2 no-underline transition-opacity ${
                isActive ? "opacity-100" : "opacity-55 hover:opacity-90"
              }`}
            >
              <span
                className={`rounded-full transition-all ${
                  isActive
                    ? "h-2 w-2 bg-ed-primary"
                    : "h-1.5 w-1.5 bg-ed-outline"
                }`}
              />
              <span
                className={`ed-label-sm ${
                  isActive ? "font-bold text-ed-primary" : "font-medium text-ed-on-surface-variant"
                }`}
              >
                {chapter.label}
              </span>
            </a>
          );
        })}
      </div>
    </aside>
  );
}
