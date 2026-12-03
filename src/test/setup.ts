import fs from "node:fs";
import path from "node:path";
import "@testing-library/jest-dom/vitest";

import type { VocabularyEntry } from "@/features/shared/types";
import { seedVocabularyStoreDirect } from "@/features/vocabulary/vocabulary.loader";

const datasetPath = path.resolve(process.cwd(), "vocabup-vocabulary.json");
const cachedTestDataset = JSON.parse(fs.readFileSync(datasetPath, "utf8")) as VocabularyEntry[];

export function seedTestVocabularyDataset(): void {
  seedVocabularyStoreDirect(cachedTestDataset);
}

seedTestVocabularyDataset();

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
