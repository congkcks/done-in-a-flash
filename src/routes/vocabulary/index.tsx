import { useDeferredValue, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Bookmark, ChevronLeft, ChevronRight, FilterX, Layers, Search } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DatasetStatusState,
  PageHeader,
  WordListRow,
} from "@/components/vocabulary/WordShared";
import { useProgressOverview, useRepositories } from "@/features/repositories";
import type {
  LearningStatus,
  LevelFilterValue,
  PartOfSpeech,
  VocabularyQuery,
} from "@/features/shared/types";
import { formatTagLabel, POS_LABEL_VI } from "@/features/vocabulary/vocabulary.normalizer";

const PAGE_SIZE = 24;

const POS_OPTIONS: PartOfSpeech[] = [
  "noun",
  "verb",
  "adjective",
  "adverb",
  "preposition",
  "pronoun",
  "conjunction",
  "interjection",
  "other",
];

export const Route = createFileRoute("/vocabulary/")({
  head: () => ({
    meta: [
      { title: "VocabUp — Danh sách từ vựng" },
      {
        name: "description",
        content: "Tra cứu, lọc theo cấp độ, từ loại, thẻ chủ đề và quản lý trạng thái học 3.522 từ vựng.",
      },
    ],
  }),
  component: VocabularyListPage,
});

function VocabularyListPage() {
  const { vocabulary, study } = useRepositories();
  const navigate = useNavigate();
  const { overview, version, datasetStatus, datasetError, retryDataset } = useProgressOverview();

  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [level, setLevel] = useState<LevelFilterValue>("all");
  const [tag, setTag] = useState<string>("all");
  const [partOfSpeech, setPartOfSpeech] = useState<PartOfSpeech | "all">("all");
  const [status, setStatus] = useState<LearningStatus | "all">("all");
  const [savedOnly, setSavedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<NonNullable<VocabularyQuery["sortBy"]>>("default");
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState("");

  const availableTags = useMemo(() => {
    void version;
    return vocabulary.getAvailableTags();
  }, [vocabulary, version]);

  const datasetStats = useMemo(() => {
    void version;
    return vocabulary.getDatasetStatistics();
  }, [vocabulary, version]);

  const paginated = useMemo(() => {
    void version;
    return vocabulary.getPaginatedWords({
      search: deferredSearch,
      level,
      tag,
      partOfSpeech,
      status,
      savedOnly,
      sortBy,
      page,
      pageSize: PAGE_SIZE,
    });
  }, [
    vocabulary,
    deferredSearch,
    level,
    tag,
    partOfSpeech,
    status,
    savedOnly,
    sortBy,
    page,
    version,
  ]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    level !== "all" ||
    tag !== "all" ||
    partOfSpeech !== "all" ||
    status !== "all" ||
    savedOnly ||
    sortBy !== "default";

  function announce(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2800);
  }

  function clearFilters() {
    setSearch("");
    setLevel("all");
    setTag("all");
    setPartOfSpeech("all");
    setStatus("all");
    setSavedOnly(false);
    setSortBy("default");
    setPage(1);
  }

  function handleToggleSaved(wordId: string) {
    const updated = vocabulary.toggleSaved(wordId);
    if (updated) {
      announce(updated.saved ? "Đã lưu vào sổ tay." : "Đã bỏ khỏi sổ tay.");
    }
  }

  function handleStudyFiltered() {
    const filtered = vocabulary.list({
      search: deferredSearch,
      level,
      tag,
      partOfSpeech,
      status,
      savedOnly,
      sortBy,
    });
    if (filtered.length === 0) return;
    study.startCustomFlashcardSession(
      filtered.slice(0, 15).map((item) => item.entry.id),
      `Luyện tập từ danh sách đã lọc (${Math.min(filtered.length, 15)} từ)`,
    );
    void navigate({ to: "/flashcards" });
  }

  const startRange = paginated.totalItems === 0 ? 0 : (paginated.page - 1) * paginated.pageSize + 1;
  const endRange = Math.min(paginated.totalItems, paginated.page * paginated.pageSize);

  return (
    <AppShell notice={notice}>
      <PageHeader
        eyebrow="Kho từ vựng VocabUp"
        title="Danh sách từ vựng"
        description={
          datasetStatus === "ready"
            ? `Tra cứu ${datasetStats.totalEntries.toLocaleString("vi-VN")} từ vựng · ${datasetStats.totalMeanings.toLocaleString("vi-VN")} nghĩa & ví dụ song ngữ.`
            : "Tra cứu, lọc theo cấp độ, từ loại, thẻ và trạng thái nhớ."
        }
        actions={
          paginated.totalItems > 0 ? (
            <Button type="button" onClick={handleStudyFiltered}>
              <Layers className="size-4" aria-hidden="true" />
              Học {Math.min(paginated.totalItems, 15)} từ này
            </Button>
          ) : null
        }
      />

      {notice ? (
        <div
          role="status"
          className="mb-4 rounded-lg border border-border bg-sage-soft px-4 py-2.5 text-sm font-medium text-primary"
        >
          {notice}
        </div>
      ) : null}

      {datasetStatus !== "ready" ? (
        <DatasetStatusState
          status={datasetStatus}
          error={datasetError}
          onRetry={retryDataset}
        />
      ) : (
        <>
          <section
            className="dashboard-card mb-6 p-4 sm:p-5"
            aria-label="Tìm kiếm và bộ lọc từ vựng"
          >
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))]">
              <div className="relative md:col-span-2 lg:col-span-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Tìm từ tiếng Anh, nghĩa Việt (có/không dấu), word form..."
                  aria-label="Tìm kiếm từ vựng"
                  className="pl-9"
                />
              </div>

              <Select
                value={level}
                onValueChange={(value) => {
                  setLevel(value as LevelFilterValue);
                  setPage(1);
                }}
              >
                <SelectTrigger aria-label="Lọc theo cấp độ">
                  <SelectValue placeholder="Cấp độ" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    Mọi cấp độ ({datasetStats.totalEntries.toLocaleString("vi-VN")})
                  </SelectItem>
                  <SelectItem value="A1">Cấp độ A1 ({datasetStats.byLevel.A1})</SelectItem>
                  <SelectItem value="A2">Cấp độ A2 ({datasetStats.byLevel.A2})</SelectItem>
                  <SelectItem value="B1">Cấp độ B1 ({datasetStats.byLevel.B1})</SelectItem>
                  <SelectItem value="TOEIC">
                    Cấp TOEIC riêng ({datasetStats.byLevel.TOEIC})
                  </SelectItem>
                  <SelectItem value="toeic-collection">
                    Bộ sưu tập TOEIC ({datasetStats.toeicCollectionCount})
                  </SelectItem>
                  <SelectItem value="unclassified">
                    Chưa phân loại ({datasetStats.byLevel.unclassified})
                  </SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={tag}
                onValueChange={(value) => {
                  setTag(value);
                  setPage(1);
                }}
              >
                <SelectTrigger aria-label="Lọc theo thẻ chủ đề">
                  <SelectValue placeholder="Thẻ (Tags)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Mọi thẻ ({availableTags.length})</SelectItem>
                  {availableTags.map((item) => (
                    <SelectItem key={item.tag} value={item.tag}>
                      {formatTagLabel(item.tag)} ({item.count})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={partOfSpeech}
                onValueChange={(value) => {
                  setPartOfSpeech(value as PartOfSpeech | "all");
                  setPage(1);
                }}
              >
                <SelectTrigger aria-label="Lọc theo từ loại">
                  <SelectValue placeholder="Từ loại" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Mọi từ loại</SelectItem>
                  {POS_OPTIONS.map((pos) => (
                    <SelectItem key={pos} value={pos}>
                      {POS_LABEL_VI[pos]} ({pos})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={status}
                onValueChange={(value) => {
                  setStatus(value as LearningStatus | "all");
                  setPage(1);
                }}
              >
                <SelectTrigger aria-label="Lọc theo trạng thái">
                  <SelectValue placeholder="Trạng thái" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Mọi trạng thái</SelectItem>
                  <SelectItem value="new">Mới</SelectItem>
                  <SelectItem value="learning">Đang học</SelectItem>
                  <SelectItem value="reviewing">Đang ôn tập</SelectItem>
                  <SelectItem value="mastered">Thành thạo</SelectItem>
                  <SelectItem value="due">Cần ôn ngay</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-sm">
              <p className="text-muted-foreground">
                Hiển thị{" "}
                <strong className="text-foreground">
                  {startRange}–{endRange}
                </strong>{" "}
                / <strong className="text-foreground">{paginated.totalItems.toLocaleString("vi-VN")}</strong>{" "}
                từ phù hợp
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={savedOnly ? "default" : "outline"}
                  aria-pressed={savedOnly}
                  onClick={() => {
                    setSavedOnly((prev) => !prev);
                    setPage(1);
                  }}
                >
                  <Bookmark className="size-3.5" aria-hidden="true" />
                  Đã lưu ({overview.wordCounts.saved})
                </Button>
                <Select
                  value={sortBy}
                  onValueChange={(value) => {
                    setSortBy(value as NonNullable<VocabularyQuery["sortBy"]>);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-[170px]" aria-label="Sắp xếp từ vựng">
                    <SelectValue placeholder="Sắp xếp" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">Mặc định</SelectItem>
                    <SelectItem value="word-asc">Từ A → Z</SelectItem>
                    <SelectItem value="word-desc">Từ Z → A</SelectItem>
                    <SelectItem value="level">Theo cấp độ</SelectItem>
                  </SelectContent>
                </Select>
                {hasActiveFilters ? (
                  <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                    <FilterX className="size-4" aria-hidden="true" /> Xóa bộ lọc
                  </Button>
                ) : null}
              </div>
            </div>
          </section>

          {paginated.totalItems === 0 ? (
            <div className="dashboard-card p-8 text-center">
              <p className="font-display text-lg font-bold">Không tìm thấy từ vựng phù hợp</p>
              <p className="mt-2 text-sm text-muted-foreground">
                Thử đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc để xem toàn bộ 3.522 từ vựng.
              </p>
              <Button type="button" variant="outline" className="mt-4" onClick={clearFilters}>
                <FilterX className="size-4" aria-hidden="true" /> Xóa bộ lọc
              </Button>
            </div>
          ) : (
            <div className="dashboard-card p-5 sm:p-6">
              {paginated.items.map((item) => (
                <WordListRow
                  key={item.entry.id}
                  item={item}
                  accent={overview.preferences.accent}
                  onToggleSaved={handleToggleSaved}
                  onSpeakFeedback={announce}
                />
              ))}

              {paginated.totalPages > 1 ? (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
                  <p className="text-xs text-muted-foreground">
                    Trang <strong>{paginated.page}</strong> /{" "}
                    <strong>{paginated.totalPages}</strong>
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={paginated.page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="size-4" aria-hidden="true" /> Trang trước
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={paginated.page >= paginated.totalPages}
                      onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
                    >
                      Trang sau <ChevronRight className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </>
      )}
    </AppShell>
  );
}
