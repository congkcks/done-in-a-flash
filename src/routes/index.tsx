import { createFileRoute } from "@tanstack/react-router";

import { HomePage } from "@/features/home/HomePage";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "VocabUp — Học từ vựng tiếng Anh mỗi ngày" },
      {
        name: "description",
        content:
          "Học từ vựng tiếng Anh theo lộ trình rõ ràng, luyện tập tương tác và ghi nhớ lâu hơn cùng VocabUp.",
      },
      { property: "og:title", content: "VocabUp — Học từ vựng tiếng Anh mỗi ngày" },
      {
        property: "og:description",
        content:
          "Học từ vựng tiếng Anh theo lộ trình rõ ràng, luyện tập tương tác và ghi nhớ lâu hơn cùng VocabUp.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomePage,
});