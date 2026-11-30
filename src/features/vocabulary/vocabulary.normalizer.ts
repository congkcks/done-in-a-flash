import type { PartOfSpeech, VocabularyEntry } from "@/features/shared/types";

export const POS_LABEL_VI: Record<PartOfSpeech, string> = {
  noun: "Danh từ",
  verb: "Động từ",
  adjective: "Tính từ",
  adverb: "Trạng từ",
  preposition: "Giới từ",
  pronoun: "Đại từ",
  conjunction: "Liên từ",
  interjection: "Thán từ",
  other: "Khác",
};

export const WORD_FORM_LABEL_VI: Record<string, string> = {
  plural: "Số nhiều",
  singular: "Số ít",
  third_person: "Ngôi 3 số ít",
  past: "Quá khứ đơn (V2)",
  past_participle: "Quá khứ phân từ (V3)",
  present_participle: "Hiện tại phân từ (V-ing)",
  comparative: "So sánh hơn",
  superlative: "So sánh nhất",
  noun: "Danh từ liên quan",
  verb: "Động từ liên quan",
  adjective: "Tính từ liên quan",
  adverb: "Trạng từ liên quan",
  variant: "Biến thể",
  us_spelling: "Chính tả Anh-Mỹ",
  past_br_e: "Quá khứ (Anh-Anh)",
  feminine: "Giống cái",
  feminine_plural: "Giống cái số nhiều",
  abbreviation: "Viết tắt",
  contraction: "Dạng rút gọn",
  object: "Tân ngữ",
  possessive_determiner: "Tính từ sở hữu",
  possessive_pronoun: "Đại từ sở hữu",
  base: "Dạng nguyên thể",
};

export const TAG_LABEL_VI: Record<string, string> = {
  toeic: "TOEIC",
  british_english: "Anh-Anh",
  american_english: "Anh-Mỹ",
  phrasal_verb: "Cụm động từ",
  idiom: "Thành ngữ",
  phrase: "Cụm từ",
  modal_verb: "Động từ khiếm khuyết",
  abbreviation: "Viết tắt",
  irregular_verb: "Động từ bất quy tắc",
  prefix: "Tiền tố",
  collocation: "Cụm kết hợp",
  month: "Tháng",
  grammar: "Ngữ pháp",
  determiner: "Từ hạn định",
  business: "Kinh doanh",
};

export function normalizeEnglish(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Normalizes Vietnamese and Latin text for case-insensitive and accent-insensitive search.
 */
export function normalizeSearchText(text: string): string {
  return text
    .trim()
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export function getAcceptedWordAnswers(word: string): string[] {
  const cleaned = normalizeEnglish(word);
  const answers = new Set<string>([cleaned]);
  if (cleaned.includes("(") && cleaned.includes(")")) {
    answers.add(normalizeEnglish(cleaned.replace(/\([^)]*\)/g, "")));
    answers.add(normalizeEnglish(cleaned.replace(/[()]/g, "")));
  }
  return [...answers].filter((a) => a.length > 0);
}

export function getPrimaryMeaningVi(entry: VocabularyEntry): string {
  return entry.meanings[0]?.meaningVi ?? "";
}

export function getPrimaryMeaningEn(entry: VocabularyEntry): string | null {
  for (const meaning of entry.meanings) {
    if (meaning.meaningEn) return meaning.meaningEn;
  }
  return null;
}

export function getPrimaryExample(entry: VocabularyEntry) {
  for (const meaning of entry.meanings) {
    if (meaning.examples[0]) return meaning.examples[0];
  }
  return null;
}

export function formatPartOfSpeechList(pos: readonly PartOfSpeech[]): string {
  return pos.map((item) => POS_LABEL_VI[item] ?? item).join(", ");
}

export function formatWordFormType(type: string): string {
  return WORD_FORM_LABEL_VI[type] ?? type.replace(/_/g, " ");
}

export function formatTagLabel(tag: string): string {
  return TAG_LABEL_VI[tag] ?? tag.replace(/_/g, " ");
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface HighlightSegment {
  text: string;
  isHighlight: boolean;
}

/**
 * Splits an example sentence into plain text segments around the first case-insensitive
 * occurrence of `highlight` without ever creating HTML markup.
 */
export function splitHighlightParts(sentence: string, highlight: string): HighlightSegment[] {
  const trimmed = highlight.trim();
  if (!trimmed) return [{ text: sentence, isHighlight: false }];

  const regex = new RegExp(escapeRegExp(trimmed), "i");
  const match = regex.exec(sentence);
  if (!match || match.index === undefined) {
    return [{ text: sentence, isHighlight: false }];
  }

  const start = match.index;
  const end = start + match[0].length;
  const parts: HighlightSegment[] = [];
  if (start > 0) {
    parts.push({ text: sentence.slice(0, start), isHighlight: false });
  }
  parts.push({ text: sentence.slice(start, end), isHighlight: true });
  if (end < sentence.length) {
    parts.push({ text: sentence.slice(end), isHighlight: false });
  }
  return parts;
}

export function buildFillBlankFromExample(
  sentence: string,
  highlight: string,
): { maskedSentence: string; removedText: string } | null {
  const trimmed = highlight.trim();
  if (!trimmed) return null;

  const regex = new RegExp(escapeRegExp(trimmed), "i");
  const match = regex.exec(sentence);
  if (!match || match.index === undefined) return null;

  const start = match.index;
  const removedText = match[0];
  const maskedSentence = `${sentence.slice(0, start)}______${sentence.slice(start + removedText.length)}`;
  return { maskedSentence, removedText };
}
