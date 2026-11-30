# Hướng Dẫn Tích Hợp & Load Dữ Liệu VocabUp Lên Giao Diện Web

Tài liệu này mô tả cấu trúc dữ liệu, chiến lược load mượt mà trên trình duyệt, cách xử lý edge case và công thức dựng các màn hình/bài tập cho nền tảng học từ vựng tiếng Anh **VocabUp** dựa trên bộ dữ liệu đã kiểm định.

---

## 1. Tài nguyên dữ liệu trong thư mục

| File | Vai trò | Quy mô / Trạng thái |
|---|---|---|
| [`vocabup-vocabulary.json`](./vocabup-vocabulary.json) | Master dataset duy nhất chứa toàn bộ từ vựng | **3.522** mục từ (`5,38 MB` formatted JSON), **4.408** nghĩa & câu ví dụ |
| [`vocabup-vocabulary.schema.json`](./vocabup-vocabulary.schema.json) | JSON Schema (Draft 2020-12) chính thức cố định cấu trúc | Bắt buộc tuân thủ khi đọc/cập nhật dữ liệu |
| [`vocabup-validation-report.json`](./vocabup-validation-report.json) | Báo cáo kiểm định chất lượng dataset | `validationStatus: "PASSED"`, **0** lỗi cấu trúc |
| [`Danh-sach-3000-tu-vung-TOEIC.docx.pdf`](./Danh-sach-3000-tu-vung-TOEIC.docx.pdf) | Tài liệu nguồn gốc (107 trang) | Đã đối chiếu `source.originalIndex` & `source.originalText` |

> [!IMPORTANT]
> **Nguyên tắc bất biến khi phát triển về sau**: Không tự ý đổi tên trường, kiểu dữ liệu hoặc đánh số lại `id` (`word_000001`..`word_003522`) và `meanings[*].id` (`meaning_000001`..`meaning_004408`), vì lịch sử học tập / Spaced Repetition (SRS) của người dùng sẽ lưu theo các ID này.

---

## 2. TypeScript Data Contract (Khớp 100% Schema)

Copy trực tiếp vào `src/types/vocabulary.ts` của dự án web:

```typescript
export type PartOfSpeech =
  | "noun"
  | "verb"
  | "adjective"
  | "adverb"
  | "preposition"
  | "pronoun"
  | "conjunction"
  | "interjection"
  | "other";

export type VocabLevel = "A1" | "A2" | "B1" | "TOEIC" | null;

export interface Pronunciation {
  ipa: string | null;
  audioUk: string | null;
  audioUs: string | null;
}

export interface ExampleItem {
  sentence: string;
  translation: string;
  highlight: string;
}

export interface MeaningItem {
  id: string; // Pattern: ^meaning_[0-9]{6}$
  meaningVi: string;
  meaningEn: string | null;
  examples: ExampleItem[];
}

export interface WordFormItem {
  form: string;
  type: string; // vd: "plural", "third_person", "past", "past_participle", "present_participle", "comparative", "superlative", ...
}

export interface VocabularySource {
  originalIndex: number;
  originalText: string;
  verified: boolean;
}

export interface VocabularyEntry {
  id: string; // Pattern: ^word_[0-9]{6}$ (Primary Key duy nhất)
  index: number; // 1..3522
  word: string;
  slug: string; // Pattern: ^[a-z0-9]+(?:-[a-z0-9]+)*$ (KHÔNG duy nhất - xem mục 4)
  pronunciation: Pronunciation;
  partOfSpeech: PartOfSpeech[];
  meanings: MeaningItem[];
  wordForms: WordFormItem[];
  collocations: string[];
  synonyms: string[];
  antonyms: string[];
  tags: string[];
  level: VocabLevel;
  source: VocabularySource;
}
```

---

## 3. Kiến Trúc Load Dữ Liệu Mượt Mà Lên Giao Diện (Performance & UX)

File `vocabup-vocabulary.json` ở dạng định dạng đẹp (`indent=2`) nặng **~5,38 MB** với **3.522** object và **4.408** meanings. Nếu import trực tiếp vào bundle chính hoặc render toàn bộ danh sách lên DOM sẽ gây chậm lần tải đầu và giật khung hình.

### 3.1. Chiến lược tải dữ liệu (3 tầng)

1. **Tầng Network / Build**:
   - Đưa `vocabup-vocabulary.json` vào thư mục tĩnh (`public/data/vocabup-vocabulary.json`) hoặc CDN với nén **Gzip / Brotli** (kích thước truyền tải thực tế giảm xuống còn vài trăm KB), **không** bundle cứng vào `main.js`.
   - Khuyến nghị tạo thêm 1 bước build nhỏ sinh file **index rút gọn** (`vocab-light-index.json`, chỉ gồm `id`, `index`, `word`, `slug`, `ipa`, `partOfSpeech`, `level`, `tags`, `primaryMeaningVi`) cho màn hình danh sách/tìm kiếm tức thì, hoặc cache toàn bộ file JSON đã parse vào **IndexedDB** theo version hash để những lần mở web sau load `< 20ms` (hỗ trợ offline/PWA).
2. **Tầng In-Memory Store (Singleton / Context / Zustand)**:
   - Fetch và parse JSON **1 lần duy nhất** khi khởi động hoặc qua Web Worker, sau đó dựng sẵn các cấu trúc tra cứu O(1):
     - `byId: Map<string, VocabularyEntry>` (tra cứu chi tiết từ theo `id`)
     - `byLevel: Record<string, VocabularyEntry[]>` (`A1`: 824, `A2`: 951, `B1`: 1.726, `TOEIC`: 14, `unassigned`: 7)
     - `byPos: Record<PartOfSpeech, VocabularyEntry[]>`
     - `searchIndex`: mảng phẳng pre-lowercased (`word`, `meaningVi`, `tags`) để lọc nhanh không cấp phát bộ nhớ lặp lại khi gõ.
3. **Tầng Render UI (60fps)**:
   - **Virtualization / Pagination**: Với trang từ điển / danh sách 3.522 từ, bắt buộc dùng virtual list (như `@tanstack/react-virtual`) hoặc phân trang **24–50 thẻ/trang**. Tuyệt đối không `.map()` 3.522 DOM nodes cùng lúc.
   - **Tìm kiếm mượt**: Dùng `useDeferredValue` (React 18+) hoặc debounce `150ms` khi lọc trên 3.522 từ.
   - **Tách dữ liệu bài học theo Deck / Batch**: Chia theo lộ trình 15 bài (~250 từ/chương) hoặc theo phiên học 10–20 thẻ/lượt để người học không bị ngợp.

### 3.2. Code mẫu Store & Loader (TypeScript)

```typescript
import type { PartOfSpeech, VocabularyEntry } from "../types/vocabulary";

export interface VocabStore {
  entries: VocabularyEntry[];
  byId: Map<string, VocabularyEntry>;
  byLevel: Record<string, VocabularyEntry[]>;
  byPos: Record<PartOfSpeech, VocabularyEntry[]>;
}

let cachedPromise: Promise<VocabStore> | null = null;

export function loadVocabStore(url = "/data/vocabup-vocabulary.json"): Promise<VocabStore> {
  if (cachedPromise) return cachedPromise;

  cachedPromise = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`Failed to load vocabulary dataset: ${res.status}`);
      return res.json() as Promise<VocabularyEntry[]>;
    })
    .then((entries) => {
      const byId = new Map<string, VocabularyEntry>();
      const byLevel: Record<string, VocabularyEntry[]> = {
        A1: [],
        A2: [],
        B1: [],
        TOEIC: [],
        OTHER: [],
      };
      const byPos: Record<PartOfSpeech, VocabularyEntry[]> = {
        noun: [],
        verb: [],
        adjective: [],
        adverb: [],
        preposition: [],
        pronoun: [],
        conjunction: [],
        interjection: [],
        other: [],
      };

      for (const entry of entries) {
        byId.set(entry.id, entry);
        const lvlKey = entry.level ?? "OTHER";
        (byLevel[lvlKey] ??= []).push(entry);
        for (const pos of entry.partOfSpeech) {
          byPos[pos].push(entry);
        }
      }

      return { entries, byId, byLevel, byPos };
    });

  return cachedPromise;
}
```

---

## 4. Lưu Ý Quan Trọng & Edge Cases Cần Xử Lý Trên UI

Dữ liệu thực tế sau kiểm định có các đặc điểm sau — frontend **bắt buộc** xử lý đúng để không phát sinh bug giao diện:

1. **Dùng `entry.id` làm React `key` và định danh Route — KHÔNG dùng `slug` đơn lẻ**:
   - Dataset có **3.522** bản ghi nhưng chỉ có **3.466** `slug` duy nhất (**56** `slug` bị trùng, tương ứng 55 nhóm từ lặp trong tài liệu gốc như `advertisement`, `unable`, `close` [adj vs verb], `live` [adj vs verb], `wind` [verb vs noun]...).
   - **Cách làm đúng**:
     - `key={entry.id}` (và `key={meaning.id}` cho danh sách nghĩa).
     - URL chi tiết nên dùng `/words/${entry.id}` hoặc `/words/${entry.id}-${entry.slug}` và tra cứu bằng `byId.get(id)`.
2. **Xử lý `pronunciation.ipa` và `audioUk` / `audioUs`**:
   - Hiện tại `audioUk` và `audioUs` đều là `null` (`0` bản ghi có URL âm thanh sẵn). UI nút nghe phát âm nên dùng **Web Speech API** (`window.speechSynthesis` với `en-US` / `en-GB`) khi `audioUk`/`audioUs` là `null`, và tự ưu tiên phát file audio thật nếu sau này bổ sung URL.
   - Có **3** mục tiền tố/viết tắt mang `ipa: null` hợp lệ (`word_000153` `anti-`, `word_001003` `e.g.`, `word_002487` `re-`) -> hiển thị fallback nhẹ nhàng hoặc ẩn chip IPA thay vì in chữ `"null"`.
   - Có **1** mục mang nhiều phiên âm theo từ loại: `word_002358` (`present`) có `ipa: "/ˈpreznt/ (adj., n.); /prɪˈzent/ (v.)"` -> giữ chiều rộng badge IPA linh hoạt (`flex-wrap`), không cắt chữ quá ngắn.
3. **Từ có nhiều nghĩa (`multi-meaning`)**:
   - Có **822** từ có từ 2 đến 4 nghĩa riêng biệt (`max = 4`). Khi hiển thị Flashcard hoặc trang chi tiết, cần render từng `MeaningItem` kèm câu ví dụ tương ứng của nghĩa đó để giữ đúng ngữ cảnh.
4. **Dữ liệu `level` và `meaningEn` có thể `null`**:
   - Có **7** từ mang `level: null` -> trên filter UI đặt nhóm `"Khác / Chưa phân loại"` hoặc ẩn badge level khi `null`.
   - Luôn kiểm tra `if (meaning.meaningEn)` trước khi render dòng giải thích tiếng Anh.
5. **Từ có dấu ngoặc trong `word`**:
   - Duy nhất `word_003421` có `word: "as well (as)"`. Khi dùng làm bài tập chính tả (Spelling) hoặc so khớp đáp án người dùng gõ, nên chuẩn hóa chấp nhận cả `"as well"` và `"as well as"`.

---

## 5. Ánh Xạ Dữ Liệu Cho 10 Dạng Bài Tập & Tính Năng Học

Bộ dữ liệu đã đạt `true` cho toàn bộ 10 dạng bài tập trong báo cáo kiểm định:

| Tính năng / Bài tập | Trường dữ liệu sử dụng | Lưu ý triển khai UI |
|---|---|---|
| **Từ điển / Tra cứu** | `word`, `pronunciation.ipa`, `partOfSpeech`, `meanings`, `wordForms`, `collocations`, `synonyms`, `antonyms` | Nhóm theo `meanings`, gắn badge màu cho `partOfSpeech` & `level`. |
| **Flashcard** | Mặt trước: `word`, `ipa`, `partOfSpeech` • Mặt sau: `meanings[*].meaningVi`, `meaningEn`, `examples` | Có nút lật thẻ + phát âm TTS + đánh dấu độ thuộc (SRS). |
| **Multiple Choice** | `word`, `meanings[0].meaningVi`, `partOfSpeech` | Chọn 3 đáp án nhiễu từ các từ khác **cùng `partOfSpeech`**, **khác `word.toLowerCase()`** (tránh trùng các từ trong 55 nhóm trùng của nguồn). |
| **Fill in the Blank** | `meanings[*].examples[*]` (`sentence`, `highlight`, `translation`) | Thay `highlight` trong `sentence` bằng ô trống `______` (tạo tự động 100% vì 4.408/4.408 ví dụ đều có `highlight` khớp). |
| **Matching (Ghép cặp)** | `word` ↔ `meanings[0].meaningVi` | Chọn 4–6 từ **khác `word.toLowerCase()`** mỗi lượt chơi. |
| **Word Formation** | `word`, `wordForms` (`2.448` từ có dữ liệu), `examples` | Lọc tập hợp các từ có `wordForms.length > 0` cho chế độ luyện biến đổi từ loại. |
| **Synonym Quiz** | `word`, `synonyms` (`3.026` từ có dữ liệu) | Lọc từ có `synonyms.length > 0`; đáp án nhiễu không được nằm trong `synonyms` hoặc `antonyms` của từ đó. |
| **Antonym Quiz** | `word`, `antonyms` (`1.876` từ có dữ liệu) | Lọc từ có `antonyms.length > 0`; chọn đáp án nhiễu không trùng `antonyms`/`synonyms`. |
| **Sentence Completion** | `meanings[*].examples[*]`, `collocations` (`3.501` từ có dữ liệu) | Gợi ý cụm từ `collocations` hoặc hoàn thành câu theo ngữ cảnh `examples`. |
| **Spelling & Listening** | `word`, `pronunciation`, `meanings[0].meaningVi` | Đọc `word` bằng TTS (`en-US`/`en-GB`), hiển thị nghĩa tiếng Việt gợi ý, người học gõ lại chính tả. |

---

## 6. Helper Utilities Gợi Ý Cho Frontend (Copy & Dùng Ngay)

### 6.1. Highlight từ khóa hoặc tạo câu đục lỗ (Fill in the Blank)

```typescript
function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Tách câu thành các đoạn để tô sáng `highlight` trên UI */
export function splitHighlightParts(
  sentence: string,
  highlight: string
): Array<{ text: string; isHighlight: boolean }> {
  const regex = new RegExp(`(${escapeRegExp(highlight)})`, "i");
  const idx = sentence.search(regex);
  if (idx === -1) return [{ text: sentence, isHighlight: false }];

  const matched = sentence.slice(idx, idx + highlight.length);
  return [
    { text: sentence.slice(0, idx), isHighlight: false },
    { text: matched, isHighlight: true },
    { text: sentence.slice(idx + highlight.length), isHighlight: false },
  ].filter((part) => part.text.length > 0);
}

/** Tạo đề bài điền vào chỗ trống từ ExampleItem */
export function buildFillBlankQuestion(sentence: string, highlight: string): string {
  const regex = new RegExp(escapeRegExp(highlight), "i");
  return sentence.replace(regex, "______");
}
```

### 6.2. Sinh đáp án nhiễu an toàn cho Multiple Choice

```typescript
export function pickDistractors(
  target: VocabularyEntry,
  pool: VocabularyEntry[],
  count = 3
): VocabularyEntry[] {
  const targetWord = target.word.toLowerCase();
  const targetPos = new Set(target.partOfSpeech);

  // Ưu tiên từ cùng từ loại để đề thi tự nhiên, loại bỏ từ trùng word hoặc trùng nghĩa
  const candidates = pool.filter(
    (item) =>
      item.id !== target.id &&
      item.word.toLowerCase() !== targetWord &&
      item.partOfSpeech.some((p) => targetPos.has(p))
  );

  const source = candidates.length >= count ? candidates : pool.filter((i) => i.word.toLowerCase() !== targetWord);
  const picked: VocabularyEntry[] = [];
  const usedWords = new Set<string>([targetWord]);

  // Fisher-Yates / random sampling không trùng
  const copy = [...source];
  while (picked.length < count && copy.length > 0) {
    const r = Math.floor(Math.random() * copy.length);
    const [item] = copy.splice(r, 1);
    const w = item.word.toLowerCase();
    if (!usedWords.has(w)) {
      usedWords.add(w);
      picked.push(item);
    }
  }
  return picked;
}
```

### 6.3. Phát âm chuẩn (Audio URL -> Web Speech API Fallback)

```typescript
export function speakVocabulary(
  entry: VocabularyEntry,
  accent: "en-US" | "en-GB" = "en-US"
): void {
  const audioUrl = accent === "en-GB" ? entry.pronunciation.audioUk : entry.pronunciation.audioUs;
  if (audioUrl) {
    const audio = new Audio(audioUrl);
    void audio.play();
    return;
  }

  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(entry.word.replace(/[()]/g, ""));
  utterance.lang = accent;
  utterance.rate = 0.92;
  window.speechSynthesis.speak(utterance);
}
```

### 6.4. Bảng dịch nhãn `partOfSpeech` & `wordForms[*].type` cho UI

```typescript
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
```

---

## 7. Checklist Khi Mở Rộng Hoặc Cập Nhật Dataset Về Sau

- [ ] Mọi thay đổi trên `vocabup-vocabulary.json` phải validate qua `vocabup-vocabulary.schema.json`.
- [ ] Không xóa hay thay đổi `id` của các từ đã phát hành để bảo toàn dữ liệu học tập của người dùng.
- [ ] Nếu bổ sung file âm thanh (`audioUk`, `audioUs`), chỉ điền URL hợp lệ và `speakVocabulary()` sẽ tự động ưu tiên dùng audio thật thay cho TTS.
- [ ] Khi thêm UI filter theo `tags` (hiện có 37 tag, phổ biến nhất: `toeic` [981], `british_english` [84], `phrasal_verb` [33], `idiom` [29], `phrase` [20]), ưu tiên hiển thị các tag chính có tần suất cao trước.
