import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { VocabUpLogo, VocabUpSymbol } from "@/components/brand/VocabUpBrand";
import { Route as RootRoute } from "@/routes/__root";

const PUBLIC_DIR = path.resolve(process.cwd(), "public");

describe("VocabUp standardized brand assets and metadata", () => {
  it("provides all required favicon, PWA, OG, and brand SVG/PNG files in public/", () => {
    const requiredAssets = [
      "favicon.ico",
      "favicon.svg",
      "apple-touch-icon.png",
      "site.webmanifest",
      "brand/vocabup-logo.svg",
      "brand/vocabup-symbol.svg",
      "brand/vocabup-logo-dark.svg",
      "brand/vocabup-logo-light.svg",
      "brand/vocabup-og.png",
      "icons/icon-192.png",
      "icons/icon-512.png",
      "icons/icon-maskable-512.png",
    ];

    for (const relPath of requiredAssets) {
      expect(existsSync(path.join(PUBLIC_DIR, relPath)), `${relPath} must exist`).toBe(true);
    }
  });

  it("defines valid manifest icons and #244B3B theme color", () => {
    const raw = readFileSync(path.join(PUBLIC_DIR, "site.webmanifest"), "utf8");
    const manifest = JSON.parse(raw) as {
      name: string;
      theme_color: string;
      icons: Array<{ src: string; sizes: string }>;
    };

    expect(manifest.name).toContain("VocabUp");
    expect(manifest.theme_color).toBe("#244B3B");
    expect(manifest.icons.map((i) => i.src)).toEqual([
      "/icons/icon-192.png",
      "/icons/icon-512.png",
      "/icons/icon-maskable-512.png",
    ]);
  });

  it("configures unified favicon, manifest, theme-color, and social sharing metadata on root route", () => {
    const headResult = RootRoute.options.head?.({} as never) as {
      meta?: Array<Record<string, string>>;
      links?: Array<Record<string, string>>;
    };

    const meta = headResult?.meta ?? [];
    const links = headResult?.links ?? [];

    expect(meta.find((m) => m["name"] === "theme-color")?.["content"]).toBe("#244B3B");
    expect(meta.find((m) => m["property"] === "og:image")?.["content"]).toBe("/brand/vocabup-og.png");
    expect(meta.find((m) => m["name"] === "twitter:image")?.["content"]).toBe("/brand/vocabup-og.png");
    expect(meta.find((m) => m["name"] === "author")?.["content"]).toBe("VocabUp");

    expect(links.some((l) => l["rel"] === "icon" && l["href"] === "/favicon.svg")).toBe(true);
    expect(links.some((l) => l["rel"] === "icon" && l["href"] === "/favicon.ico")).toBe(true);
    expect(
      links.some((l) => l["rel"] === "apple-touch-icon" && l["href"] === "/apple-touch-icon.png"),
    ).toBe(true);
    expect(links.some((l) => l["rel"] === "manifest" && l["href"] === "/site.webmanifest")).toBe(
      true,
    );
  });

  it("renders unified VocabUpLogo with Forest Green symbol and Gold dot wordmark", () => {
    const { container } = render(
      <div>
        <VocabUpLogo tone="light" />
        <VocabUpSymbol variant="transparent" />
      </div>,
    );

    expect(screen.getByText("VocabUp")).toBeInTheDocument();
    expect(screen.getByText(".")).toHaveClass("text-[#D6AD72]");
    expect(container.querySelectorAll("svg").length).toBe(2);
  });
});
