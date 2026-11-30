import type { PartOfSpeech, VocabularyEntry } from "@/features/shared/types";

const VALID_POS = new Set<PartOfSpeech>([
  "noun",
  "verb",
  "adjective",
  "adverb",
  "preposition",
  "pronoun",
  "conjunction",
  "interjection",
  "other",
]);

const VALID_LEVELS = new Set(["A1", "A2", "B1", "TOEIC", null]);
const ID_PATTERN = /^word_[0-9]{6}$/;
const MEANING_ID_PATTERN = /^meaning_[0-9]{6}$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const ENTRY_KEYS = new Set([
  "id",
  "index",
  "word",
  "slug",
  "pronunciation",
  "partOfSpeech",
  "meanings",
  "wordForms",
  "collocations",
  "synonyms",
  "antonyms",
  "tags",
  "level",
  "source",
]);

const PRONUNCIATION_KEYS = new Set(["ipa", "audioUk", "audioUs"]);
const MEANING_KEYS = new Set(["id", "meaningVi", "meaningEn", "examples"]);
const EXAMPLE_KEYS = new Set(["sentence", "translation", "highlight"]);
const WORDFORM_KEYS = new Set(["form", "type"]);
const SOURCE_KEYS = new Set(["originalIndex", "originalText", "verified"]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(obj: Record<string, unknown>, allowed: Set<string>): boolean {
  const keys = Object.keys(obj);
  if (keys.length !== allowed.size) return false;
  return keys.every((key) => allowed.has(key));
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length >= 1;
}

function isStringOrNull(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isNonEmptyStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isNonEmptyString);
}

export interface DatasetValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates parsed dataset entries against vocabup-vocabulary.schema.json (Draft 2020-12)
 * without requiring runtime external schema-validator bundles in the browser.
 */
export function validateVocabularyDataset(
  data: unknown,
  maxErrors = 25,
): DatasetValidationResult {
  const errors: string[] = [];
  const pushError = (msg: string) => {
    if (errors.length < maxErrors) errors.push(msg);
  };

  if (!Array.isArray(data)) {
    return { valid: false, errors: ["Dataset root must be an array."] };
  }

  const seenIds = new Set<string>();

  for (let i = 0; i < data.length; i += 1) {
    const raw = data[i];
    if (!isPlainObject(raw)) {
      pushError(`Entry[${i}] is not an object.`);
      continue;
    }

    if (!hasExactKeys(raw, ENTRY_KEYS)) {
      pushError(`Entry[${i}] has missing or unexpected properties.`);
      continue;
    }

    const id = raw["id"];
    if (typeof id !== "string" || !ID_PATTERN.test(id)) {
      pushError(`Entry[${i}].id invalid: ${String(id)}`);
    } else if (seenIds.has(id)) {
      pushError(`Duplicate Entry id: ${id}`);
    } else {
      seenIds.add(id);
    }

    const index = raw["index"];
    if (typeof index !== "number" || !Number.isInteger(index) || index < 1) {
      pushError(`Entry[${i}].index invalid: ${String(index)}`);
    }

    if (!isNonEmptyString(raw["word"])) {
      pushError(`Entry[${i}].word must be a non-empty string.`);
    }

    const slug = raw["slug"];
    if (!isNonEmptyString(slug) || !SLUG_PATTERN.test(slug)) {
      pushError(`Entry[${i}].slug invalid: ${String(slug)}`);
    }

    const pron = raw["pronunciation"];
    if (
      !isPlainObject(pron) ||
      !hasExactKeys(pron, PRONUNCIATION_KEYS) ||
      !isStringOrNull(pron["ipa"]) ||
      !isStringOrNull(pron["audioUk"]) ||
      !isStringOrNull(pron["audioUs"])
    ) {
      pushError(`Entry[${i}].pronunciation invalid.`);
    }

    const pos = raw["partOfSpeech"];
    if (
      !Array.isArray(pos) ||
      pos.length < 1 ||
      new Set(pos).size !== pos.length ||
      !pos.every((item) => typeof item === "string" && VALID_POS.has(item as PartOfSpeech))
    ) {
      pushError(`Entry[${i}].partOfSpeech invalid.`);
    }

    const meanings = raw["meanings"];
    if (!Array.isArray(meanings) || meanings.length < 1) {
      pushError(`Entry[${i}].meanings must have at least 1 item.`);
    } else {
      for (let mIdx = 0; mIdx < meanings.length; mIdx += 1) {
        const m = meanings[mIdx];
        if (!isPlainObject(m) || !hasExactKeys(m, MEANING_KEYS)) {
          pushError(`Entry[${i}].meanings[${mIdx}] has invalid shape.`);
          continue;
        }
        if (typeof m["id"] !== "string" || !MEANING_ID_PATTERN.test(m["id"])) {
          pushError(`Entry[${i}].meanings[${mIdx}].id invalid.`);
        }
        if (!isNonEmptyString(m["meaningVi"])) {
          pushError(`Entry[${i}].meanings[${mIdx}].meaningVi invalid.`);
        }
        if (!isStringOrNull(m["meaningEn"])) {
          pushError(`Entry[${i}].meanings[${mIdx}].meaningEn invalid.`);
        }
        const examples = m["examples"];
        if (!Array.isArray(examples)) {
          pushError(`Entry[${i}].meanings[${mIdx}].examples must be array.`);
        } else {
          for (let exIdx = 0; exIdx < examples.length; exIdx += 1) {
            const ex = examples[exIdx];
            if (
              !isPlainObject(ex) ||
              !hasExactKeys(ex, EXAMPLE_KEYS) ||
              !isNonEmptyString(ex["sentence"]) ||
              !isNonEmptyString(ex["translation"]) ||
              !isNonEmptyString(ex["highlight"])
            ) {
              pushError(`Entry[${i}].meanings[${mIdx}].examples[${exIdx}] invalid.`);
            }
          }
        }
      }
    }

    const wordForms = raw["wordForms"];
    if (!Array.isArray(wordForms)) {
      pushError(`Entry[${i}].wordForms must be an array.`);
    } else {
      for (let wfIdx = 0; wfIdx < wordForms.length; wfIdx += 1) {
        const wf = wordForms[wfIdx];
        if (
          !isPlainObject(wf) ||
          !hasExactKeys(wf, WORDFORM_KEYS) ||
          !isNonEmptyString(wf["form"]) ||
          !isNonEmptyString(wf["type"])
        ) {
          pushError(`Entry[${i}].wordForms[${wfIdx}] invalid.`);
        }
      }
    }

    if (!isNonEmptyStringArray(raw["collocations"])) {
      pushError(`Entry[${i}].collocations invalid.`);
    }
    if (!isNonEmptyStringArray(raw["synonyms"])) {
      pushError(`Entry[${i}].synonyms invalid.`);
    }
    if (!isNonEmptyStringArray(raw["antonyms"])) {
      pushError(`Entry[${i}].antonyms invalid.`);
    }
    if (!isNonEmptyStringArray(raw["tags"])) {
      pushError(`Entry[${i}].tags invalid.`);
    }

    const level = raw["level"];
    if (!VALID_LEVELS.has(level as VocabularyEntry["level"])) {
      pushError(`Entry[${i}].level invalid: ${String(level)}`);
    }

    const source = raw["source"];
    if (
      !isPlainObject(source) ||
      !hasExactKeys(source, SOURCE_KEYS) ||
      typeof source["originalIndex"] !== "number" ||
      !Number.isInteger(source["originalIndex"]) ||
      source["originalIndex"] < 1 ||
      !isNonEmptyString(source["originalText"]) ||
      typeof source["verified"] !== "boolean"
    ) {
      pushError(`Entry[${i}].source invalid.`);
    }

    if (errors.length >= maxErrors) break;
  }

  return { valid: errors.length === 0, errors };
}
