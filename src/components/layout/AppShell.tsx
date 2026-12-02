import { useEffect, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  BarChart3,
  Bookmark,
  ClipboardCheck,
  Cloud,
  CloudUpload,
  Coffee,
  Home,
  Layers,
  LibraryBig,
  LogOut,
  Menu,
  RefreshCw,
  RotateCcw,
  Target,
  UserCog,
} from "lucide-react";

import { VocabUpLogo } from "@/components/brand/VocabUpBrand";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ProtectedRoute, useAuth } from "@/features/auth/auth-context";
import { useProgressOverview } from "@/features/repositories";
import {
  detectLocalMigrationCandidate,
  dismissLocalMigration,
  flushPendingCloudMutations,
  getCloudSnapshot,
  migrateLocalProgressToApi,
  type LocalMigrationSummary,
} from "@/features/api/sync.service";

interface NavItem {
  to:
    | "/dashboard"
    | "/vocabulary"
    | "/flashcards"
    | "/review"
    | "/quiz"
    | "/notebook"
    | "/statistics"
    | "/profile";
  label: string;
  shortLabel: string;
  icon: typeof Home;
  badgeCount?: number;
}

function isRouteActive(pathname: string, to: NavItem["to"]): boolean {
  if (to === "/dashboard") return pathname === "/dashboard";
  return pathname === to || pathname.startsWith(`${to}/`);
}

export function AppShell({ children, notice }: { children: ReactNode; notice?: string | undefined }) {
  return (
    <ProtectedRoute>
      <AppShellInner notice={notice}>{children}</AppShellInner>
    </ProtectedRoute>
  );
}

function AppShellInner({ children, notice }: { children: ReactNode; notice?: string | undefined }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { mode, user, signOut } = useAuth();
  const { overview, storageNotice, datasetStatus, datasetError, retryDataset } =
    useProgressOverview();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [migrationCandidate, setMigrationCandidate] = useState<LocalMigrationSummary | null>(null);
  const [migrating, setMigrating] = useState(false);
  const [migrationMessage, setMigrationMessage] = useState("");

  useEffect(() => {
    if (mode !== "api" || !user) {
      setMigrationCandidate(null);
      return;
    }
    setMigrationCandidate(detectLocalMigrationCandidate(user.email, user.id));
  }, [mode, user]);

  async function handleImportLocalProgress() {
    if (!user || !migrationCandidate) return;
    setMigrating(true);
    const res = await migrateLocalProgressToApi(user.id, migrationCandidate.sourceUserId);
    setMigrating(false);
    if (res.ok) {
      setMigrationCandidate(null);
      setMigrationMessage(`Đã đồng bộ ${res.migratedWords} mục tiến độ từ trình duyệt lên máy chủ.`);
    } else {
      setMigrationMessage(res.error ?? "Lỗi nhập dữ liệu cục bộ.");
    }
  }

  function handleDismissMigration() {
    if (!user) return;
    dismissLocalMigration(user.id);
    setMigrationCandidate(null);
  }

  async function handleFlushSync() {
    await flushPendingCloudMutations();
  }

  const cloudSnap = mode === "api" ? getCloudSnapshot() : null;

  const navItems: NavItem[] = [
    { to: "/dashboard", label: "Tổng quan", shortLabel: "Tổng quan", icon: Home },
    { to: "/vocabulary", label: "Từ vựng", shortLabel: "Từ vựng", icon: LibraryBig },
    { to: "/flashcards", label: "Flashcard", shortLabel: "Thẻ học", icon: Layers },
    {
      to: "/review",
      label: "Ôn tập",
      shortLabel: "Ôn tập",
      icon: RotateCcw,
      ...(overview.wordCounts.due > 0 ? { badgeCount: overview.wordCounts.due } : {}),
    },
    { to: "/quiz", label: "Quiz", shortLabel: "Quiz", icon: ClipboardCheck },
    {
      to: "/notebook",
      label: "Sổ tay",
      shortLabel: "Sổ tay",
      icon: Bookmark,
      ...(overview.wordCounts.saved > 0 ? { badgeCount: overview.wordCounts.saved } : {}),
    },
    { to: "/statistics", label: "Thống kê", shortLabel: "Thống kê", icon: BarChart3 },
    { to: "/profile", label: "Hồ sơ & Cài đặt", shortLabel: "Hồ sơ", icon: UserCog },
  ];

  const mobilePrimaryItems = [navItems[0]!, navItems[1]!, navItems[3]!];

  return (
    <div className="dashboard-shell">
      <aside className="dashboard-sidebar" aria-label="Điều hướng chính">
        <Link
          to="/"
          className="mb-8 flex items-center px-3 text-sidebar-foreground no-underline"
          aria-label="VocabUp — Trang chủ"
        >
          <VocabUpLogo size="md" tone="dark" />
        </Link>

        <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-sidebar-foreground/55">
          Không gian học
        </p>
        <nav className="flex flex-col gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(pathname, item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className="dashboard-nav-link justify-between"
                aria-current={active ? "page" : undefined}
              >
                <span className="flex items-center gap-3">
                  <Icon className="size-[18px]" aria-hidden="true" />
                  {item.label}
                </span>
                {item.badgeCount !== undefined && item.badgeCount > 0 ? (
                  <span className="rounded-full bg-sidebar-primary/20 px-2 py-0.5 text-[11px] font-semibold text-sidebar-primary">
                    {item.badgeCount}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto rounded-lg border border-sidebar-border bg-sidebar-accent p-4">
          <div className="mb-3 flex items-center justify-between text-sm font-semibold">
            <span className="flex items-center gap-2">
              <Target className="size-4 text-sidebar-primary" aria-hidden="true" />
              Mục tiêu hôm nay
            </span>
            <span>
              {Math.min(overview.dailyGoal.completedWords, overview.dailyGoal.targetWords)}/
              {overview.dailyGoal.targetWords}
            </span>
          </div>
          <Progress
            value={overview.dailyGoal.percent}
            className="h-2 bg-sidebar-foreground/15 [&>div]:bg-sidebar-primary"
          />
          <p className="mt-3 text-xs leading-5 text-sidebar-foreground/65">
            {mode === "api" ? "Đồng bộ Cloud (NestJS + PostgreSQL)" : "Chế độ cục bộ (Mock Mode)"}
          </p>
        </div>

        <div className="mt-5 flex items-center justify-between gap-2 border-t border-sidebar-border px-2 pt-5">
          <Link to="/profile" className="flex min-w-0 items-center gap-3 text-sidebar-foreground no-underline">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sidebar-primary font-semibold text-sidebar-primary-foreground">
              {overview.learnerInitials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{overview.learnerName}</p>
              <p className="text-xs text-sidebar-foreground/60">
                Cấp {overview.levelInfo.level} ·{" "}
                {mode === "api" ? "Cloud" : overview.signedIn ? "Đã đăng nhập" : "Khách"}
              </p>
            </div>
          </Link>
          {overview.signedIn ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              title="Đăng xuất"
              aria-label="Đăng xuất"
              className="text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
              onClick={() => void signOut()}
            >
              <LogOut className="size-4" aria-hidden="true" />
            </Button>
          ) : (
            <Link
              to="/login"
              className="shrink-0 text-xs font-medium text-sidebar-primary no-underline hover:underline"
            >
              Đăng nhập
            </Link>
          )}
        </div>

        <Link
          to="/donate"
          className="mt-3 flex items-center gap-2 rounded-md px-3 py-1.5 text-xs text-sidebar-foreground/70 no-underline transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
        >
          <Coffee className="size-3.5 text-sidebar-primary" aria-hidden="true" />
          <span>Ủng hộ dự án VocabUp</span>
        </Link>
      </aside>

      <header className="mobile-dashboard-header">
        <Link to="/" className="flex items-center no-underline" aria-label="VocabUp — Trang chủ">
          <VocabUpLogo size="sm" tone="light" />
        </Link>
        <Link
          to="/profile"
          className="flex items-center gap-2 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground no-underline"
          aria-label={`Hồ sơ ${overview.learnerName}`}
        >
          <span className="flex size-6 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
            {overview.learnerInitials}
          </span>
          <span>Cấp {overview.levelInfo.level}</span>
        </Link>
      </header>

      <main className="dashboard-content" id="overview">
        <div className="dashboard-main">
          {storageNotice ? (
            <div
              role="status"
              className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-gold-soft px-4 py-3 text-sm text-foreground"
            >
              <span className="flex items-center gap-2">
                <Cloud className="size-4 shrink-0" aria-hidden="true" />
                {storageNotice}
              </span>
              {cloudSnap && cloudSnap.pendingCount > 0 ? (
                <Button type="button" size="sm" variant="outline" onClick={() => void handleFlushSync()}>
                  <RefreshCw className="size-3.5" aria-hidden="true" /> Đồng bộ lại
                </Button>
              ) : null}
            </div>
          ) : null}

          {migrationCandidate ? (
            <div
              role="status"
              className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-sage-soft px-4 py-3 text-sm"
            >
              <div className="flex items-center gap-2.5">
                <CloudUpload className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <span>
                  Phát hiện tiến độ học tập cục bộ trên trình duyệt (
                  {migrationCandidate.learningRecordsCount} từ đã học,{" "}
                  {migrationCandidate.notebookCount} từ trong sổ tay). Bạn có muốn nhập vào tài
                  khoản Cloud của mình không?
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={migrating}
                  onClick={() => void handleImportLocalProgress()}
                >
                  {migrating ? "Đang đồng bộ..." : "Nhập lên Cloud"}
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={handleDismissMigration}>
                  Bỏ qua
                </Button>
              </div>
            </div>
          ) : null}

          {migrationMessage ? (
            <div
              role="status"
              className="mb-4 rounded-lg border border-border bg-sage-soft px-4 py-2.5 text-sm text-primary"
            >
              {migrationMessage}
            </div>
          ) : null}

          {datasetStatus === "error" ? (
            <div
              role="alert"
              className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              <span>{datasetError ?? "Không thể tải bộ dữ liệu từ vựng."}</span>
              <Button type="button" size="sm" variant="outline" onClick={retryDataset}>
                Thử lại
              </Button>
            </div>
          ) : null}
          {children}
        </div>
      </main>

      <nav className="mobile-dashboard-nav" aria-label="Điều hướng nhanh">
        {mobilePrimaryItems.map((item) => {
          const Icon = item.icon;
          const active = isRouteActive(pathname, item.to);
          return (
            <Link key={item.to} to={item.to} aria-current={active ? "page" : undefined}>
              <Icon className="size-[18px]" aria-hidden="true" />
              <span>{item.shortLabel}</span>
            </Link>
          );
        })}

        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetTrigger asChild>
            <button type="button" aria-expanded={mobileMenuOpen} aria-label="Mở menu điều hướng">
              <Menu className="size-[18px]" aria-hidden="true" />
              <span>Thêm</span>
            </button>
          </SheetTrigger>
          <SheetContent side="bottom" className="rounded-t-2xl pb-8">
            <SheetHeader className="text-left">
              <SheetTitle className="flex items-center text-left">
                <VocabUpLogo size="sm" tone="light" />
              </SheetTitle>
              <SheetDescription>
                Mục tiêu hôm nay: {overview.dailyGoal.completedWords}/
                {overview.dailyGoal.targetWords} từ · Cấp {overview.levelInfo.level}
              </SheetDescription>
            </SheetHeader>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(pathname, item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center justify-between rounded-lg border px-3 py-3 text-sm font-medium no-underline transition-colors ${
                      active
                        ? "border-primary bg-sage-soft text-primary"
                        : "border-border bg-card text-foreground hover:bg-muted"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="size-4" aria-hidden="true" />
                      {item.label}
                    </span>
                    {item.badgeCount !== undefined && item.badgeCount > 0 ? (
                      <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[11px] font-semibold text-primary">
                        {item.badgeCount}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
            <Link
              to="/donate"
              onClick={() => setMobileMenuOpen(false)}
              className="mt-3 flex items-center justify-center gap-2 rounded-lg border border-border bg-gold-soft/50 px-3 py-2.5 text-xs font-medium text-primary no-underline transition-colors hover:bg-gold-soft"
            >
              <Coffee className="size-3.5" aria-hidden="true" />
              <span>Ủng hộ VocabUp · Một ly cà phê nhỏ</span>
            </Link>
          </SheetContent>
        </Sheet>
      </nav>

      <p className="sr-only" aria-live="polite">
        {notice ?? ""}
      </p>
    </div>
  );
}
