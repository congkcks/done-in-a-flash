import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Layers, NotebookPen, RotateCcw, Save, Star } from "lucide-react";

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
import { Textarea } from "@/components/ui/textarea";
import {
  DatasetStatusState,
  HighlightedSentence,
  SpeakButton,
  StatusBadge,
  WordListRow,
} from "@/components/vocabulary/WordShared";
import { useProgressOverview, useRepositories } from "@/features/repositories";
import { formatRelativeScheduleVi, formatShortDateVi } from "@/features/shared/date";
import type { VocabularyWithProgress } from "@/features/shared/types";
import {
  formatPartOfSpeechList,
  formatTagLabel,
  formatWordFormType,
  getPrimaryMeaningVi,
} from "@/features/vocabulary/vocabulary.normalizer";

export const Route = createFileRoute("/vocabulary/$wordId")({
  head: () => ({
    meta: [
      { title: "VocabUp — Chi tiết từ vựng" },
      {
        name: "description",
        content: "Xem phiên âm IPA, toàn bộ nghĩa, ví dụ song ngữ, biến thể từ và lịch ôn tập.",
      },
    ],
  }),
  component: VocabularyDetailPage,
});

function VocabularyDetailPage() {
  const { wordId } = Route.useParams();
  const { vocabulary, notebook, study } = useRepositories();
  const navigate = useNavigate();
  const { overview, datasetStatus, datasetError, retryDataset } = useProgressOverview();

  const [notice, setNotice] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [disambiguateTerm, setDisambiguateTerm] = useState<{
    term: string;
    matches: VocabularyWithProgress[];
  } | null>(null);

  const directItem = vocabulary.getById(wordId);
  const slugMatches = !directItem ? vocabulary.getBySlug(wordId) : [];
  const item = directItem ?? (slugMatches.length === 1 ? slugMatches[0]! : null);
  const isAmbiguousSlug = !directItem && slugMatches.length > 1;
  const related = item ? vocabulary.getRelatedWords(item.entry.id) : [];

  useEffect(() => {
    setNoteDraft(item?.notebook?.note ?? "");
  }, [item?.entry.id, item?.notebook?.note]);

  function announce(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2800);
  }

  function handleToggleSaved(id: string) {
    const updated = vocabulary.toggleSaved(id);
    if (updated) {
      announce(updated.saved ? "Đã lưu vào sổ tay." : "Đã bỏ khỏi sổ tay.");
    }
  }

  function handleSaveNote() {
    if (!item) return;
    notebook.saveWord(item.entry.id, { note: noteDraft.trim() });
    announce("Đã lưu ghi chú cá nhân vào sổ tay.");
  }

  function handlePracticeWord() {
    if (!item) return;
    const relatedIds = related.map((r) => r.entry.id);
    study.startCustomFlashcardSession(
      [item.entry.id, ...relatedIds.slice(0, 4)],
      `Luyện từ "${item.entry.word}"`,
    );
    void navigate({ to: "/flashcards" });
  }

  function renderRelatedTermChip(term: string) {
    const matches = vocabulary.resolveWordMatches(term);
    if (matches.length === 0) {
      return (
        <Badge key={term} variant="outline">
          {term}
        </Badge>
      );
    }
    if (matches.length === 1) {
      const target = matches[0]!;
      return (
        <Link
          key={term}
          to="/vocabulary/$wordId"
          params={{ wordId: target.entry.id }}
          className="no-underline"
        >
          <Badge variant="secondary" className="cursor-pointer hover:bg-secondary/80">
            {term}
          </Badge>
        </Link>
      );
    }
    return (
      <button
        key={term}
        type="button"
        onClick={() => setDisambiguateTerm({ term, matches })}
        className="cursor-pointer border-0 bg-transparent p-0"
      >
        <Badge variant="secondary" className="hover:bg-secondary/80">
          {term} ({matches.length})
        </Badge>
      </button>
    );
  }

  const accent = overview.preferences.accent;

  return (
    <AppShell notice={notice}>
      <div className="mb-5">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link to="/vocabulary">
            <ArrowLeft className="size-4" aria-hidden="true" /> Quay lại danh sách từ vựng
          </Link>
        </Button>
      </div>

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
      ) : isAmbiguousSlug ? (
        <section className="dashboard-card p-6 sm:p-8" aria-labelledby="disambiguate-title">
          <h1 id="disambiguate-title" className="font-display text-2xl font-bold">
            Có {slugMatches.length} mục từ cho “{wordId}”
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Bộ dữ liệu VocabUp tách riêng các mục từ trùng mặt chữ hoặc khác từ loại. Vui lòng chọn
            đúng mục từ bạn muốn xem:
          </p>
          <div className="mt-5 space-y-3">
            {slugMatches.map((match) => (
              <Link
                key={match.entry.id}
                to="/vocabulary/$wordId"
                params={{ wordId: match.entry.id }}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-4 text-foreground no-underline transition-colors hover:bg-muted/50"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-lg font-bold">{match.entry.word}</span>
                    {match.entry.pronunciation.ipa ? (
                      <span className="text-xs text-muted-foreground">
                        {match.entry.pronunciation.ipa}
                      </span>
                    ) : null}
                    <Badge variant="secondary">
                      {formatPartOfSpeechList(match.entry.partOfSpeech)}
                    </Badge>
                    <Badge variant="outline">{match.entry.level ?? "Chưa phân loại"}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-primary">{getPrimaryMeaningVi(match.entry)}</p>
                </div>
                <span className="text-xs text-muted-foreground">{match.entry.id}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : !item ? (
        <div className="dashboard-card p-8 text-center">
          <h1 className="font-display text-2xl font-bold">Không tìm thấy từ vựng</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Từ có mã “{wordId}” không tồn tại trong bộ dữ liệu VocabUp.
          </p>
          <Button asChild className="mt-5">
            <Link to="/vocabulary">Về danh sách từ vựng</Link>
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          <section className="dashboard-card p-6 sm:p-8" aria-labelledby="word-detail-title">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{item.entry.level ?? "Chưa phân loại"}</Badge>
                  {item.entry.partOfSpeech.map((pos) => (
                    <Badge key={pos} variant="secondary">
                      {pos}
                    </Badge>
                  ))}
                  <StatusBadge status={item.progress.status} />
                  {item.entry.tags.map((tag) => (
                    <Badge key={tag} variant="outline" className="text-xs">
                      #{formatTagLabel(tag)}
                    </Badge>
                  ))}
                </div>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h1
                    id="word-detail-title"
                    className="font-display text-3xl font-bold sm:text-4xl"
                  >
                    {item.entry.word}
                  </h1>
                  {item.entry.pronunciation.ipa ? (
                    <span className="break-words text-base text-muted-foreground">
                      {item.entry.pronunciation.ipa}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Mã từ: {item.entry.id} · Mục #{item.entry.index}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <SpeakButton
                  entry={item.entry}
                  accent="en-US"
                  variant="outline"
                  size="default"
                  label="Phát âm US"
                  onFeedback={announce}
                />
                <SpeakButton
                  entry={item.entry}
                  accent="en-GB"
                  variant="outline"
                  size="default"
                  label="UK"
                  onFeedback={announce}
                />
                <Button
                  type="button"
                  variant={item.progress.saved ? "default" : "outline"}
                  aria-pressed={item.progress.saved}
                  onClick={() => handleToggleSaved(item.entry.id)}
                >
                  <Star
                    className={`size-4 ${item.progress.saved ? "fill-current" : ""}`}
                    aria-hidden="true"
                  />
                  {item.progress.saved ? "Đã lưu" : "Lưu vào sổ tay"}
                </Button>
              </div>
            </div>

            <div className="mt-6 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Nghĩa & Ví dụ ({item.entry.meanings.length} nghĩa)
              </p>
              {item.entry.meanings.map((meaning, idx) => (
                <div
                  key={meaning.id}
                  className="rounded-lg border border-border bg-muted/40 p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-baseline gap-2">
                    {item.entry.meanings.length > 1 ? (
                      <Badge variant="outline" className="text-xs">
                        Nghĩa {idx + 1}
                      </Badge>
                    ) : null}
                    <p className="text-lg font-semibold text-primary">{meaning.meaningVi}</p>
                  </div>
                  {meaning.meaningEn ? (
                    <p className="mt-1 text-sm text-muted-foreground">{meaning.meaningEn}</p>
                  ) : null}
                  {meaning.examples.length > 0 ? (
                    <div className="mt-3 space-y-2 border-t border-border/70 pt-3">
                      {meaning.examples.map((ex, exIdx) => (
                        <div
                          key={`${meaning.id}-ex-${exIdx}`}
                          className="flex items-start justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm font-medium italic">
                              “
                              <HighlightedSentence
                                sentence={ex.sentence}
                                highlight={ex.highlight}
                              />
                              ”
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">{ex.translation}</p>
                          </div>
                          <SpeakButton
                            sentence={ex.sentence}
                            accent={accent}
                            size="icon"
                            onFeedback={announce}
                          />
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>

            {item.entry.wordForms.length > 0 || item.entry.collocations.length > 0 ? (
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {item.entry.wordForms.length > 0 ? (
                  <div className="rounded-lg border border-border p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                      Biến thể từ (Word Forms)
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {item.entry.wordForms.map((wf, idx) => (
                        <Badge key={`${wf.form}-${wf.type}-${idx}`} variant="outline">
                          <span className="font-semibold">{wf.form}</span>
                          <span className="ml-1 text-muted-foreground">
                            ({formatWordFormType(wf.type)})
                          </span>
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : null}

                {item.entry.collocations.length > 0 ? (
                  <div className="rounded-lg border border-border p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                      Cụm từ thường gặp (Collocations)
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {item.entry.collocations.map((col) => (
                        <Badge key={col} variant="secondary">
                          {col}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {item.entry.synonyms.length > 0 || item.entry.antonyms.length > 0 ? (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {item.entry.synonyms.length > 0 ? (
                  <div className="rounded-lg border border-border p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                      Từ đồng nghĩa
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {item.entry.synonyms.map((syn) => renderRelatedTermChip(syn))}
                    </div>
                  </div>
                ) : null}

                {item.entry.antonyms.length > 0 ? (
                  <div className="rounded-lg border border-border p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                      Từ trái nghĩa
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {item.entry.antonyms.map((ant) => renderRelatedTermChip(ant))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="mt-6 rounded-lg border border-border p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <label
                  htmlFor="word-personal-note"
                  className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground"
                >
                  <NotebookPen className="size-3.5" aria-hidden="true" /> Ghi chú cá nhân
                </label>
                <Button type="button" size="sm" variant="outline" onClick={handleSaveNote}>
                  <Save className="size-3.5" aria-hidden="true" /> Lưu ghi chú
                </Button>
              </div>
              <Textarea
                id="word-personal-note"
                rows={2}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Thêm mẹo nhớ, ngữ cảnh công việc hoặc lưu ý riêng cho từ này..."
              />
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5">
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
                <span>
                  Lượt ôn: <strong className="text-foreground">{item.progress.reviewCount}</strong>
                </span>
                <span>
                  Nhớ đúng:{" "}
                  <strong className="text-foreground">{item.progress.correctCount}</strong>
                </span>
                <span>
                  Ôn gần nhất:{" "}
                  <strong className="text-foreground">
                    {formatShortDateVi(item.progress.lastReviewedAt)}
                  </strong>
                </span>
                <span>
                  Lịch ôn kế tiếp:{" "}
                  <strong className="text-foreground">
                    {formatRelativeScheduleVi(item.progress.nextReviewAt)}
                  </strong>
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={handlePracticeWord}>
                  <Layers className="size-4" aria-hidden="true" /> Học với Flashcard
                </Button>
                <Button asChild variant="outline">
                  <Link to="/review">
                    <RotateCcw className="size-4" aria-hidden="true" /> Hàng đợi ôn tập
                  </Link>
                </Button>
              </div>
            </div>
          </section>

          {related.length > 0 ? (
            <section className="dashboard-card p-5 sm:p-6" aria-labelledby="related-words-title">
              <h2 id="related-words-title" className="mb-4 font-display text-lg font-bold">
                Từ liên quan
              </h2>
              {related.map((rel) => (
                <WordListRow
                  key={rel.entry.id}
                  item={rel}
                  accent={accent}
                  onToggleSaved={handleToggleSaved}
                  onSpeakFeedback={announce}
                />
              ))}
            </section>
          ) : null}
        </div>
      )}

      <Dialog
        open={Boolean(disambiguateTerm)}
        onOpenChange={(open) => !open && setDisambiguateTerm(null)}
      >
        <DialogContent className="sm:max-w-[460px]">
          {disambiguateTerm ? (
            <>
              <DialogHeader>
                <DialogTitle className="font-display text-lg">
                  Chọn mục từ cho “{disambiguateTerm.term}”
                </DialogTitle>
                <DialogDescription>
                  Có nhiều mục từ khớp với “{disambiguateTerm.term}” trong bộ từ vựng.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2.5">
                {disambiguateTerm.matches.map((match) => (
                  <Link
                    key={match.entry.id}
                    to="/vocabulary/$wordId"
                    params={{ wordId: match.entry.id }}
                    onClick={() => setDisambiguateTerm(null)}
                    className="block rounded-lg border border-border p-3 text-foreground no-underline hover:bg-muted/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        {match.entry.word} ({formatPartOfSpeechList(match.entry.partOfSpeech)})
                      </span>
                      <Badge variant="outline">{match.entry.level ?? "Chưa phân loại"}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {getPrimaryMeaningVi(match.entry)}
                    </p>
                  </Link>
                ))}
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
