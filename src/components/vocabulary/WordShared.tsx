import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { AlertCircle, ChevronRight, Loader2, RefreshCw, Star, Volume2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getPlaybackState,
  speakEnglishWord,
  speakExampleSentence,
  speakVocabularyEntry,
  subscribePlaybackState,
} from "@/features/shared/speech";
import type {
  LearningStatus,
  PronunciationAccent,
  VocabularyEntry,
  VocabularyWithProgress,
} from "@/features/shared/types";
import type { VocabularyDatasetStatus } from "@/features/vocabulary/vocabulary.loader";
import {
  formatPartOfSpeechList,
  formatTagLabel,
  getPrimaryExample,
  getPrimaryMeaningVi,
  splitHighlightParts,
} from "@/features/vocabulary/vocabulary.normalizer";

const STATUS_META: Record<LearningStatus, { label: string; className: string }> = {
  new: { label: "Mới", className: "border-border bg-muted text-muted-foreground" },
  learning: { label: "Đang học", className: "border-transparent bg-gold-soft text-primary" },
  reviewing: { label: "Đang ôn tập", className: "border-transparent bg-sage-soft text-primary" },
  mastered: { label: "Thành thạo", className: "border-primary/30 bg-sage-soft text-primary font-semibold" },
  remembered: { label: "Đã nhớ", className: "border-transparent bg-sage-soft text-primary" },
  due: { label: "Cần ôn", className: "border-destructive/30 bg-destructive/10 text-destructive" },
};

export function StatusBadge({ status }: { status: LearningStatus }) {
  const meta = STATUS_META[status] ?? STATUS_META.new;
  return (
    <Badge variant="outline" className={meta.className}>
      {meta.label}
    </Badge>
  );
}

export function HighlightedSentence({
  sentence,
  highlight,
}: {
  sentence: string;
  highlight: string;
}) {
  const parts = splitHighlightParts(sentence, highlight);
  return (
    <>
      {parts.map((part, idx) =>
        part.isHighlight ? (
          <mark
            key={`${idx}-${part.text}`}
            className="rounded bg-gold-soft px-1 py-0.5 font-semibold text-primary not-italic"
          >
            {part.text}
          </mark>
        ) : (
          <span key={`${idx}-${part.text}`}>{part.text}</span>
        ),
      )}
    </>
  );
}

export function SpeakButton({
  word,
  entry,
  sentence,
  accent = "en-US",
  onFeedback,
  variant = "ghost",
  size = "icon",
  label,
}: {
  word?: string;
  entry?: Pick<VocabularyEntry, "id" | "word" | "pronunciation">;
  sentence?: string;
  accent?: PronunciationAccent;
  onFeedback?: (message: string) => void;
  variant?: "ghost" | "outline" | "secondary";
  size?: "icon" | "sm" | "default";
  label?: string;
}) {
  const [isPlayingThis, setIsPlayingThis] = useState(false);

  const activeKey = sentence
    ? `example:${sentence}`
    : entry
      ? `word:${entry.id}:${accent}`
      : `word:${word ?? ""}`;

  useEffect(() => {
    const sync = () => {
      const state = getPlaybackState();
      setIsPlayingThis(state.isPlaying && state.activeKey === activeKey);
    };
    sync();
    return subscribePlaybackState(sync);
  }, [activeKey]);

  function handleSpeak() {
    const result = sentence
      ? speakExampleSentence(sentence, accent)
      : entry
        ? speakVocabularyEntry(entry, accent)
        : speakEnglishWord(word ?? "", accent);
    if (onFeedback) {
      onFeedback(result.message);
    }
  }

  const displayTarget = sentence ? "câu ví dụ" : entry?.word ?? word ?? "từ vựng";

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      title={`Nghe phát âm ${displayTarget} (${accent})`}
      aria-label={`Nghe phát âm ${displayTarget}`}
      aria-pressed={isPlayingThis}
      onClick={handleSpeak}
    >
      <Volume2
        className={`size-4 ${isPlayingThis ? "text-primary" : ""}`}
        aria-hidden="true"
      />
      {label ? <span>{label}</span> : null}
    </Button>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow ? (
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.1em] text-secondary-foreground">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="font-display text-2xl font-bold sm:text-[28px]">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function DatasetStatusState({
  status,
  error,
  onRetry,
}: {
  status: VocabularyDatasetStatus;
  error: string | null;
  onRetry: () => void;
}) {
  if (status === "error") {
    return (
      <div className="dashboard-card p-8 text-center" role="alert">
        <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertCircle className="size-6" aria-hidden="true" />
        </span>
        <h2 className="font-display text-lg font-bold">Không thể tải bộ dữ liệu từ vựng</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {error ?? "Vui lòng kiểm tra kết nối hoặc thử tải lại."}
        </p>
        <Button type="button" variant="outline" className="mt-4" onClick={onRetry}>
          <RefreshCw className="size-4" aria-hidden="true" /> Thử lại
        </Button>
      </div>
    );
  }

  return (
    <div className="dashboard-card p-8 text-center" role="status" aria-live="polite">
      <Loader2 className="mx-auto mb-3 size-7 animate-spin text-primary" aria-hidden="true" />
      <p className="font-display text-base font-semibold">Đang tải bộ từ vựng VocabUp...</p>
      <p className="mt-1 text-xs text-muted-foreground">
        Đang chuẩn bị 3.522 mục từ và chỉ mục tra cứu nhanh.
      </p>
    </div>
  );
}

export function WordListRow({
  item,
  onToggleSaved,
  onSpeakFeedback,
  accent = "en-US",
  extraAction,
}: {
  item: VocabularyWithProgress;
  onToggleSaved: (wordId: string) => void;
  onSpeakFeedback?: (message: string) => void;
  accent?: PronunciationAccent;
  extraAction?: ReactNode;
}) {
  const { entry, progress } = item;
  const primaryMeaning = getPrimaryMeaningVi(entry);
  const primaryExample = getPrimaryExample(entry);

  return (
    <div className="vocabulary-row">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link
            to="/vocabulary/$wordId"
            params={{ wordId: entry.id }}
            className="font-display text-base font-bold text-foreground no-underline hover:text-primary hover:underline"
          >
            {entry.word}
          </Link>
          {entry.pronunciation.ipa ? (
            <span className="break-words text-xs text-muted-foreground">
              {entry.pronunciation.ipa}
            </span>
          ) : null}
          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
            {formatPartOfSpeechList(entry.partOfSpeech)}
          </span>
          <Badge variant="outline" className="text-[10px]">
            {entry.level ?? "Chưa phân loại"}
          </Badge>
          <StatusBadge status={progress.status} />
          {entry.tags.slice(0, 2).map((tag) => (
            <Badge key={tag} variant="secondary" className="text-[10px]">
              {formatTagLabel(tag)}
            </Badge>
          ))}
        </div>
        <p className="mt-1 text-sm font-medium">
          {primaryMeaning}
          {entry.meanings.length > 1 ? (
            <span className="ml-1.5 text-xs font-normal text-muted-foreground">
              (+{entry.meanings.length - 1} nghĩa)
            </span>
          ) : null}
        </p>
        {primaryExample ? (
          <p className="mt-1 truncate text-xs text-muted-foreground">{primaryExample.sentence}</p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {extraAction}
        <SpeakButton
          entry={entry}
          accent={accent}
          {...(onSpeakFeedback !== undefined ? { onFeedback: onSpeakFeedback } : {})}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          title={progress.saved ? "Bỏ khỏi sổ tay" : "Lưu vào sổ tay"}
          aria-label={
            progress.saved ? `Bỏ ${entry.word} khỏi sổ tay` : `Lưu ${entry.word} vào sổ tay`
          }
          aria-pressed={progress.saved}
          onClick={() => onToggleSaved(entry.id)}
        >
          <Star className={progress.saved ? "fill-current text-primary" : ""} aria-hidden="true" />
        </Button>
        <Button asChild variant="ghost" size="icon" title={`Chi tiết từ ${entry.word}`}>
          <Link
            to="/vocabulary/$wordId"
            params={{ wordId: entry.id }}
            aria-label={`Xem chi tiết từ ${entry.word}`}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </div>
  );
}
