import { describe, expect, it } from "vitest";

import { advanceLessonProgress } from "@/features/dashboard/dashboard.repository";

describe("dashboard lesson progress", () => {
  it("does not exceed the lesson's 10-word total after a five-word practice", () => {
    expect(advanceLessonProgress(6, 5, 10)).toBe(10);
  });
});