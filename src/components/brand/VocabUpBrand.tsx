import { cn } from "@/lib/utils";

export type BrandTone = "light" | "dark";
export type BrandSymbolVariant = "filled" | "transparent";
export type BrandLogoSize = "sm" | "md" | "lg";

const SIZE_STYLES: Record<BrandLogoSize, { gap: string; symbol: string; wordmark: string }> = {
  sm: {
    gap: "gap-2.5",
    symbol: "size-8",
    wordmark: "text-lg",
  },
  md: {
    gap: "gap-3",
    symbol: "size-9",
    wordmark: "text-xl",
  },
  lg: {
    gap: "gap-3",
    symbol: "size-10",
    wordmark: "text-[1.35rem]",
  },
};

export function VocabUpSymbol({
  className = "size-9",
  tone = "light",
  variant = "filled",
}: {
  className?: string;
  tone?: BrandTone;
  variant?: BrandSymbolVariant;
}) {
  const isTransparent = variant === "transparent";
  const bookStroke = isTransparent && tone === "light" ? "#244B3B" : "#FFFFFF";
  const bookFill = isTransparent && tone === "light" ? "#244B3B" : "#FFFFFF";
  const borderOpacity = tone === "dark" ? 0.55 : 0.35;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      {!isTransparent ? (
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="16"
          fill="#244B3B"
          stroke="#D6AD72"
          strokeOpacity={borderOpacity}
          strokeWidth="1.6"
        />
      ) : null}
      <path
        d="M16 29C21 26.5 27.5 27 32 30.5V49.5C27.5 46.5 21 46 16 48V29Z"
        fill={bookFill}
        fillOpacity="0.14"
        stroke={bookStroke}
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M48 29C43 26.5 36.5 27 32 30.5V49.5C36.5 46.5 43 46 48 48V29Z"
        fill={bookFill}
        fillOpacity="0.14"
        stroke={bookStroke}
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24 18.5L30 24.5L43 11.5"
        stroke="#D6AD72"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function VocabUpWordmark({
  tone = "light",
  className,
}: {
  tone?: BrandTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "font-display font-bold tracking-tight leading-none",
        tone === "dark" ? "text-white" : "text-[#244B3B]",
        className,
      )}
    >
      VocabUp
      <span className="text-[#D6AD72]" aria-hidden="true">
        .
      </span>
    </span>
  );
}

export function VocabUpLogo({
  size = "md",
  tone = "light",
  symbolVariant = "filled",
  className,
  symbolClassName,
  wordmarkClassName,
}: {
  size?: BrandLogoSize;
  tone?: BrandTone;
  symbolVariant?: BrandSymbolVariant;
  className?: string;
  symbolClassName?: string;
  wordmarkClassName?: string;
}) {
  const styles = SIZE_STYLES[size];

  return (
    <span className={cn("inline-flex items-center", styles.gap, className)}>
      <VocabUpSymbol
        tone={tone}
        variant={symbolVariant}
        className={cn(styles.symbol, symbolClassName)}
      />
      <VocabUpWordmark tone={tone} className={cn(styles.wordmark, wordmarkClassName)} />
    </span>
  );
}
