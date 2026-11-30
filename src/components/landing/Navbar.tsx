import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Menu, User } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useAuth } from "@/features/auth/auth-context";
import { useDemoAuth } from "@/features/shared/demo-auth";

const NAV_LINKS = [
  { id: "chapter-01", label: "Hành trình" },
  { id: "chapter-02", label: "Vũ trụ từ vựng" },
  { id: "chapter-03", label: "Phương pháp" },
  { id: "chapter-05", label: "Lộ trình" },
  { id: "chapter-06", label: "Cây tri thức" },
] as const;

export function VocabUpLogoMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="10" fill="#204b3b" />
      <path
        d="M11 14L20 30L29 14"
        stroke="#ebfef4"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20 20C20 14.5 23.8 10.5 28.5 10C28.2 14.8 24.8 18.8 20 20Z"
        fill="#fdd092"
      />
      <circle cx="13.5" cy="11.5" r="2" fill="#beedd7" />
    </svg>
  );
}

export function Navbar() {
  const { status, user } = useAuth();
  const { session, hydrated } = useDemoAuth();
  const [activeId, setActiveId] = useState<string>("chapter-01");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    function updateActiveSection() {
      const scrollY = window.scrollY + 180;
      let current: string = NAV_LINKS[0].id;
      for (const item of NAV_LINKS) {
        const el = document.getElementById(item.id);
        if (el && el.offsetTop <= scrollY) {
          current = item.id;
        }
      }
      setActiveId(current);
    }

    updateActiveSection();
    window.addEventListener("scroll", updateActiveSection, { passive: true });
    return () => window.removeEventListener("scroll", updateActiveSection);
  }, []);

  const isSignedIn = status === "authenticated" || (hydrated && session.signedIn);
  const displayName = user?.displayName ?? (hydrated ? session.name : "Học viên");
  const initials = displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <header className="fixed top-0 right-0 left-0 z-50 bg-ed-surface/85 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)]">
      <div className="ed-container flex h-20 items-center justify-between gap-4 lg:gap-space-gutter">
        <div className="flex items-center gap-space-md">
          <Link to="/" className="flex items-center gap-3 text-ed-primary no-underline">
            <VocabUpLogoMark className="h-9 w-9 shrink-0" />
            <span className="ed-headline-sm tracking-tight text-ed-primary font-bold">VocabUp</span>
          </Link>
          <span className="hidden xl:inline-block rounded-full bg-ed-surface-container px-3 py-1 ed-label-sm uppercase tracking-widest text-ed-on-surface-variant">
            Hành trình từ vựng
          </span>
        </div>

        <nav className="hidden items-center gap-space-md lg:flex" aria-label="Điều hướng trang chủ">
          {NAV_LINKS.map((item) => {
            const active = activeId === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={() => setActiveId(item.id)}
                aria-current={active ? "location" : undefined}
                className={`ed-label-lg rounded px-3 py-1.5 no-underline transition-colors ${
                  active
                    ? "bg-ed-surface-container font-bold text-ed-primary"
                    : "text-ed-on-surface-variant hover:text-ed-on-surface"
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="hidden items-center gap-space-md md:flex">
          {isSignedIn ? (
            <>
              <Link
                to="/dashboard"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-ed-primary-container px-5 py-2.5 ed-label-lg text-ed-on-primary no-underline shadow-[0_4px_20px_-2px_rgba(24,40,34,0.08)] transition-all duration-200 hover:bg-ed-primary"
              >
                <span className="h-2 w-2 rounded-full bg-ed-secondary-container" />
                <span>Vào học ngay</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/profile"
                aria-label="Hồ sơ học tập"
                title={displayName}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-ed-primary ed-label-sm font-bold text-ed-on-primary no-underline transition-opacity hover:opacity-90"
              >
                {initials || <User className="h-4 w-4" aria-hidden="true" />}
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="px-3 py-2 ed-label-lg text-ed-on-surface-variant no-underline transition-colors hover:text-ed-on-surface"
              >
                Đăng nhập
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-ed-primary-container px-5 py-2.5 ed-label-lg text-ed-on-primary no-underline shadow-[0_4px_20px_-2px_rgba(24,40,34,0.06)] transition-all duration-200 hover:bg-ed-primary"
              >
                <span className="h-2 w-2 rounded-full bg-ed-secondary-container" />
                <span>Bắt đầu hành trình</span>
              </Link>
              <Link
                to="/login"
                aria-label="Tài khoản học viên"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-ed-primary text-ed-on-primary no-underline transition-opacity hover:opacity-90"
              >
                <User className="h-4 w-4" aria-hidden="true" />
              </Link>
            </>
          )}
        </div>

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="text-ed-primary lg:hidden"
              aria-label="Mở menu điều hướng"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="right"
            className="w-[300px] border-ed-outline-variant/40 bg-ed-surface text-ed-on-surface"
          >
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2.5 text-left text-ed-primary">
                <VocabUpLogoMark className="h-8 w-8" />
                <span>VocabUp</span>
              </SheetTitle>
              <SheetDescription className="text-left text-ed-on-surface-variant">
                Hành trình chinh phục từ vựng tiếng Anh sâu sắc.
              </SheetDescription>
            </SheetHeader>

            <nav className="mt-6 flex flex-col gap-1.5" aria-label="Menu di động">
              {NAV_LINKS.map((item) => {
                const active = activeId === item.id;
                return (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    onClick={() => {
                      setActiveId(item.id);
                      setMobileOpen(false);
                    }}
                    className={`rounded-lg px-3 py-2.5 ed-label-lg no-underline transition-colors ${
                      active
                        ? "bg-ed-surface-container font-bold text-ed-primary"
                        : "text-ed-on-surface-variant hover:bg-ed-surface-low"
                    }`}
                  >
                    {item.label}
                  </a>
                );
              })}
            </nav>

            <div className="mt-8 flex flex-col gap-2.5 border-t border-ed-outline-variant/40 pt-5">
              {isSignedIn ? (
                <Link
                  to="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-ed-primary-container px-4 py-3 ed-label-lg text-ed-on-primary no-underline"
                >
                  <span>Vào học ngay</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              ) : (
                <>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-ed-primary-container px-4 py-3 ed-label-lg text-ed-on-primary no-underline"
                  >
                    <span className="h-2 w-2 rounded-full bg-ed-secondary-container" />
                    <span>Bắt đầu hành trình</span>
                  </Link>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex items-center justify-center rounded-lg bg-ed-surface-container px-4 py-3 ed-label-lg text-ed-primary no-underline"
                  >
                    Đăng nhập
                  </Link>
                </>
              )}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}
