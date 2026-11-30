import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Bookmark,
  ClipboardCheck,
  Eye,
  FolderPlus,
  Layers,
  Save,
  Search,
  Trash2,
} from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  DatasetStatusState,
  HighlightedSentence,
  PageHeader,
  SpeakButton,
  StatusBadge,
} from "@/components/vocabulary/WordShared";
import type { NotebookStatusFilter } from "@/features/notebook/notebook.repository";
import { useProgressOverview, useRepositories } from "@/features/repositories";
import { formatRelativeScheduleVi } from "@/features/shared/date";
import type { VocabularyWithProgress } from "@/features/shared/types";
import {
  formatPartOfSpeechList,
  getPrimaryExample,
  getPrimaryMeaningVi,
} from "@/features/vocabulary/vocabulary.normalizer";

export const Route = createFileRoute("/notebook")({
  head: () => ({
    meta: [
      { title: "VocabUp — Sổ tay từ vựng" },
      {
        name: "description",
        content: "Xem lại các từ vựng đã lưu, ghi chú cá nhân, phân loại bộ sưu tập và ôn tập.",
      },
    ],
  }),
  component: NotebookPage,
});

function NotebookPage() {
  const { notebook, study } = useRepositories();
  const navigate = useNavigate();
  const { overview, version, datasetStatus, datasetError, retryDataset } = useProgressOverview();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<NotebookStatusFilter>("all");
  const [collectionFilter, setCollectionFilter] = useState<string>("all");
  const [previewWordId, setPreviewWordId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [newCollectionName, setNewCollectionName] = useState("");
  const [notice, setNotice] = useState("");

  const collections = useMemo(() => {
    void version;
    return notebook.getCollections();
  }, [notebook, version]);

  const savedItems = useMemo(() => {
    void version;
    return notebook.listSaved({
      search,
      status: statusFilter,
      collectionId: collectionFilter,
    });
  }, [notebook, search, statusFilter, collectionFilter, version]);

  const totalSaved = useMemo(() => {
    void version;
    return notebook.getSavedCount();
  }, [notebook, version]);

  const previewWord: VocabularyWithProgress | null = useMemo(() => {
    if (!previewWordId) return null;
    return savedItems.find((i) => i.entry.id === previewWordId) ?? null;
  }, [previewWordId, savedItems]);

  function announce(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2800);
  }

  function handleOpenPreview(item: VocabularyWithProgress) {
    setPreviewWordId(item.entry.id);
    setNoteDraft(item.notebook?.note ?? "");
  }

  function handleRemoveFromNotebook(wordId: string, word: string) {
    notebook.removeWord(wordId);
    if (previewWordId === wordId) {
      setPreviewWordId(null);
    }
    announce(`Đã bỏ "${word}" khỏi sổ tay (lịch sử học vẫn được giữ nguyên).`);
  }

  function handleSavePreviewNote() {
    if (!previewWord) return;
    notebook.updateNote(previewWord.entry.id, noteDraft.trim());
    announce("Đã lưu ghi chú cá nhân.");
  }

  function handleToggleCollection(wordId: string, colId: string, currentIds: string[]) {
    const exists = currentIds.includes(colId);
    const nextIds = exists ? currentIds.filter((id) => id !== colId) : [...currentIds, colId];
    notebook.setWordCollections(wordId, nextIds);
  }

  function handleCreateCollection() {
    const trimmed = newCollectionName.trim();
    if (!trimmed) return;
    const created = notebook.createCollection(trimmed);
    setNewCollectionName("");
    setCollectionFilter(created.id);
    announce(`Đã tạo bộ sưu tập "${created.name}".`);
  }

  function handleStudySavedFlashcards() {
    if (savedItems.length === 0) return;
    study.startCustomFlashcardSession(
      savedItems.map((item) => item.entry.id),
      `Flashcard sổ tay (${savedItems.length} từ)`,
    );
    void navigate({ to: "/flashcards" });
  }

  const accent = overview.preferences.accent;

  return (
    <AppShell notice={notice}>
      <PageHeader
        eyebrow="Lưu trữ cá nhân"
        title="Sổ tay từ vựng"
        description={`Bạn đang lưu ${totalSaved} từ vựng quan trọng để ôn tập nhanh bất cứ lúc nào.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {savedItems.length > 0 ? (
              <>
                <Button type="button" size="sm" onClick={handleStudySavedFlashcards}>
                  <Layers className="size-4" aria-hidden="true" /> Học Flashcard ({savedItems.length})
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link to="/quiz" search={{ source: "saved" }}>
                    <ClipboardCheck className="size-4" aria-hidden="true" /> Làm Quiz sổ tay
                  </Link>
                </Button>
              </>
            ) : null}
            <Button asChild variant="outline" size="sm">
              <Link to="/vocabulary">Thêm từ từ danh sách</Link>
            </Button>
          </div>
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
            className="dashboard-card mb-6 space-y-4 p-4 sm:p-5"
            aria-label="Tìm và lọc sổ tay"
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm trong sổ tay theo từ, nghĩa hoặc ghi chú..."
                  aria-label="Tìm từ trong sổ tay"
                  className="pl-9"
                />
              </div>
              <Select value={collectionFilter} onValueChange={setCollectionFilter}>
                <SelectTrigger className="w-full lg:w-[210px]" aria-label="Lọc theo bộ sưu tập">
                  <SelectValue placeholder="Bộ sưu tập" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả bộ sưu tập</SelectItem>
                  {collections.map((col) => (
                    <SelectItem key={col.id} value={col.id}>
                      {col.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Tabs
                value={statusFilter}
                onValueChange={(value) => setStatusFilter(value as NotebookStatusFilter)}
              >
                <TabsList className="w-full sm:w-auto">
                  <TabsTrigger value="all">Tất cả</TabsTrigger>
                  <TabsTrigger value="learning">Đang học</TabsTrigger>
                  <TabsTrigger value="reviewing">Ôn tập</TabsTrigger>
                  <TabsTrigger value="mastered">Thành thạo</TabsTrigger>
                  <TabsTrigger value="due">Cần ôn</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <Input
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                placeholder="Tên bộ sưu tập mới..."
                aria-label="Tên bộ sưu tập mới"
                className="max-w-[240px]"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!newCollectionName.trim()}
                onClick={handleCreateCollection}
              >
                <FolderPlus className="size-4" aria-hidden="true" /> Tạo bộ sưu tập
              </Button>
            </div>
          </section>

          {totalSaved === 0 ? (
            <section className="dashboard-card p-8 text-center">
              <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-gold-soft text-primary">
                <Bookmark className="size-7" aria-hidden="true" />
              </span>
              <h2 className="font-display text-xl font-bold">Sổ tay chưa có từ nào</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Nhấn biểu tượng ngôi sao bên cạnh bất kỳ từ vựng nào để lưu vào sổ tay cá nhân.
              </p>
              <Button asChild className="mt-5">
                <Link to="/vocabulary">Khám phá danh sách từ vựng</Link>
              </Button>
            </section>
          ) : savedItems.length === 0 ? (
            <section className="dashboard-card p-8 text-center">
              <h2 className="font-display text-lg font-bold">Không có từ phù hợp bộ lọc</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Thử đổi từ khóa hoặc chọn tab "Tất cả" để xem lại toàn bộ từ đã lưu.
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-4"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("all");
                  setCollectionFilter("all");
                }}
              >
                Đặt lại bộ lọc
              </Button>
            </section>
          ) : (
            <section className="dashboard-card p-5 sm:p-6" aria-label="Danh sách từ đã lưu">
              {savedItems.map((item) => {
                const primaryExample = getPrimaryExample(item.entry);
                return (
                  <div key={item.entry.id} className="vocabulary-row">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <Link
                          to="/vocabulary/$wordId"
                          params={{ wordId: item.entry.id }}
                          className="font-display text-base font-bold text-foreground no-underline hover:text-primary hover:underline"
                        >
                          {item.entry.word}
                        </Link>
                        {item.entry.pronunciation.ipa ? (
                          <span className="text-xs text-muted-foreground">
                            {item.entry.pronunciation.ipa}
                          </span>
                        ) : null}
                        <Badge variant="outline" className="text-[10px]">
                          {item.entry.level ?? "Chưa phân loại"}
                        </Badge>
                        <StatusBadge status={item.progress.status} />
                      </div>
                      <p className="mt-1 text-sm font-medium">{getPrimaryMeaningVi(item.entry)}</p>
                      {item.notebook?.note ? (
                        <p className="mt-1 text-xs text-primary">
                          Ghi chú: {item.notebook.note}
                        </p>
                      ) : primaryExample ? (
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {primaryExample.sentence}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <SpeakButton entry={item.entry} accent={accent} onFeedback={announce} />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title={`Xem nhanh ${item.entry.word}`}
                        aria-label={`Xem nhanh ${item.entry.word}`}
                        onClick={() => handleOpenPreview(item)}
                      >
                        <Eye className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title={`Bỏ ${item.entry.word} khỏi sổ tay`}
                        aria-label={`Bỏ ${item.entry.word} khỏi sổ tay`}
                        onClick={() => handleRemoveFromNotebook(item.entry.id, item.entry.word)}
                      >
                        <Trash2 className="size-4 text-muted-foreground" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </>
      )}

      <Dialog open={Boolean(previewWord)} onOpenChange={(open) => !open && setPreviewWordId(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[520px]">
          {previewWord ? (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{previewWord.entry.level ?? "Chưa phân loại"}</Badge>
                  <StatusBadge status={previewWord.progress.status} />
                </div>
                <DialogTitle className="mt-2 font-display text-2xl">
                  {previewWord.entry.word}{" "}
                  {previewWord.entry.pronunciation.ipa ? (
                    <span className="text-base font-normal text-muted-foreground">
                      {previewWord.entry.pronunciation.ipa}
                    </span>
                  ) : null}
                </DialogTitle>
                <DialogDescription>
                  {formatPartOfSpeechList(previewWord.entry.partOfSpeech)}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2.5">
                  {previewWord.entry.meanings.map((meaning) => (
                    <div key={meaning.id} className="rounded-lg border border-border bg-muted/40 p-3.5">
                      <p className="text-base font-semibold text-primary">{meaning.meaningVi}</p>
                      {meaning.examples[0] ? (
                        <>
                          <p className="mt-1.5 text-sm italic">
                            “
                            <HighlightedSentence
                              sentence={meaning.examples[0].sentence}
                              highlight={meaning.examples[0].highlight}
                            />
                            ”
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {meaning.examples[0].translation}
                          </p>
                        </>
                      ) : null}
                    </div>
                  ))}
                </div>

                <div>
                  <label htmlFor="notebook-note-edit" className="mb-1.5 block text-xs font-semibold">
                    Ghi chú cá nhân
                  </label>
                  <Textarea
                    id="notebook-note-edit"
                    rows={2}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Viết ghi chú của riêng bạn..."
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-2"
                    onClick={handleSavePreviewNote}
                  >
                    <Save className="size-3.5" aria-hidden="true" /> Lưu ghi chú
                  </Button>
                </div>

                {collections.length > 0 ? (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold">Thuộc bộ sưu tập</p>
                    <div className="flex flex-wrap gap-1.5">
                      {collections.map((col) => {
                        const selected =
                          previewWord.notebook?.collectionIds.includes(col.id) ?? false;
                        return (
                          <Button
                            key={col.id}
                            type="button"
                            size="sm"
                            variant={selected ? "default" : "outline"}
                            onClick={() =>
                              handleToggleCollection(
                                previewWord.entry.id,
                                col.id,
                                previewWord.notebook?.collectionIds ?? [],
                              )
                            }
                          >
                            {col.name}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                <p className="text-xs text-muted-foreground">
                  Lịch ôn kế tiếp: {formatRelativeScheduleVi(previewWord.progress.nextReviewAt)}
                </p>

                <div className="flex flex-wrap justify-between gap-2 pt-2">
                  <SpeakButton
                    entry={previewWord.entry}
                    accent={accent}
                    variant="outline"
                    size="default"
                    label="Nghe phát âm"
                    onFeedback={announce}
                  />
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        handleRemoveFromNotebook(previewWord.entry.id, previewWord.entry.word)
                      }
                    >
                      Bỏ lưu
                    </Button>
                    <Button asChild>
                      <Link to="/vocabulary/$wordId" params={{ wordId: previewWord.entry.id }}>
                        Chi tiết đầy đủ
                      </Link>
                    </Button>
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
