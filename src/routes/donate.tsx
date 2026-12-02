import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Coffee,
  Copy,
  Download,
  Heart,
  Info,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import { VocabUpLogo } from "@/components/brand/VocabUpBrand";
import { Footer } from "@/components/landing/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/auth/auth-context";
import { useDemoAuth } from "@/features/shared/demo-auth";

const BANK_NAME = "BIDV";
const ACCOUNT_HOLDER = "VU VAN HA CONG";
const ACCOUNT_NUMBER = "4880702985";
const TRANSFER_NOTE = "VOCABUP DONATE";
const QR_IMAGE_SRC = "/images/donate/vocabup-bidv-qr.png";
const QR_DOWNLOAD_NAME = "vocabup-bidv-qr.png";

interface DonationPreset {
  id: "10000" | "20000" | "50000" | "custom";
  amount: number | null;
  label: string;
  caption: string;
}

const DONATION_PRESETS: readonly DonationPreset[] = [
  { id: "10000", amount: 10_000, label: "10.000đ", caption: "Một ly cà phê nhỏ" },
  { id: "20000", amount: 20_000, label: "20.000đ", caption: "Tiếp thêm động lực" },
  { id: "50000", amount: 50_000, label: "50.000đ", caption: "Đồng hành cùng VocabUp" },
  { id: "custom", amount: null, label: "Số tiền khác", caption: "Người dùng tự nhập" },
];

const DONATION_STEPS = [
  {
    step: "1",
    title: "Mở ứng dụng ngân hàng trên điện thoại",
    detail: "Hỗ trợ hầu hết ngân hàng tại Việt Nam và các ví điện tử có VietQR.",
  },
  {
    step: "2",
    title: "Quét mã QR BIDV",
    detail: "Đưa camera vào mã QR bên phải hoặc tải ảnh QR về máy để chọn từ thư viện.",
  },
  {
    step: "3",
    title: "Nhập số tiền bạn muốn ủng hộ và xác nhận chuyển khoản",
    detail: "Kiểm tra tên người nhận VU VAN HA CONG, số tài khoản 4880702985 và nội dung VOCABUP DONATE.",
  },
] as const;

export const Route = createFileRoute("/donate")({
  head: () => ({
    meta: [
      { title: "VocabUp — Ủng hộ dự án" },
      {
        name: "description",
        content:
          "Một ly cà phê nhỏ, tiếp thêm động lực để VocabUp phát triển. Ủng hộ hoàn toàn tự nguyện qua VietQR BIDV.",
      },
      { property: "og:title", content: "VocabUp — Giúp VocabUp đi xa hơn!" },
      {
        property: "og:description",
        content: "Một ly cà phê nhỏ, tiếp thêm động lực để VocabUp phát triển.",
      },
      { property: "og:type", content: "website" },
      { property: "og:image", content: "/brand/vocabup-og.png" },
    ],
  }),
  component: DonatePage,
});

function formatVnd(amount: number): string {
  return `${amount.toLocaleString("vi-VN")}đ`;
}

async function copyText(value: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Fallback below when Clipboard API is unavailable or blocked.
    }
  }

  if (typeof document === "undefined") return false;

  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();

  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  } finally {
    document.body.removeChild(textarea);
  }
  return copied;
}

function CoffeeBookIllustration() {
  return (
    <svg
      viewBox="0 0 120 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-20 w-24 shrink-0 sm:h-24 sm:w-28"
      aria-hidden="true"
    >
      {/* Warm circular cream halo */}
      <circle cx="60" cy="48" r="42" fill="#FFFFFF" stroke="#D6AD72" strokeOpacity="0.45" strokeWidth="1.5" />
      {/* Open vocabulary book */}
      <path
        d="M18 46C26 42 36 42.5 44 47V70C36 66 26 65.5 18 69V46Z"
        fill="#F5F1E8"
        stroke="#244B3B"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M70 46C62 42 52 42.5 44 47V70C52 66 62 65.5 70 69V46Z"
        fill="#F5F1E8"
        stroke="#244B3B"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M25 53H37M25 59H35" stroke="#769477" strokeWidth="2" strokeLinecap="round" />
      <path d="M51 53H63M51 59H60" stroke="#769477" strokeWidth="2" strokeLinecap="round" />

      {/* Warm coffee cup */}
      <path
        d="M68 47H96V59C96 66.732 89.732 73 82 73C74.268 73 68 66.732 68 59V47Z"
        fill="#FFFFFF"
        stroke="#244B3B"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M96 51H100C102.761 51 105 53.2386 105 56C105 58.7614 102.761 61 100 61H96"
        stroke="#244B3B"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path d="M64 73H100" stroke="#D6AD72" strokeWidth="2.8" strokeLinecap="round" />
      {/* Coffee surface & gentle steam */}
      <path d="M72 47H92" stroke="#D6AD72" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M77 39C77 35.5 80 34.5 80 31M86 39C86 35.5 89 34.5 89 31"
        stroke="#769477"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function DonatePage() {
  const { status } = useAuth();
  const { session, hydrated } = useDemoAuth();
  const isSignedIn = status === "authenticated" || (hydrated && session.signedIn);

  const [selectedPreset, setSelectedPreset] = useState<DonationPreset["id"]>("10000");
  const [customDigits, setCustomDigits] = useState<string>("30000");
  const [copiedField, setCopiedField] = useState<"account" | "note" | null>(null);
  const [downloading, setDownloading] = useState(false);

  const customInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const parsedCustomAmount = Number.parseInt(customDigits, 10);
  const effectiveAmount =
    selectedPreset === "custom"
      ? Number.isFinite(parsedCustomAmount) && parsedCustomAmount > 0
        ? parsedCustomAmount
        : null
      : (DONATION_PRESETS.find((item) => item.id === selectedPreset)?.amount ?? 10_000);

  function handleSelectPreset(preset: DonationPreset) {
    setSelectedPreset(preset.id);
    if (preset.id === "custom") {
      window.setTimeout(() => customInputRef.current?.focus(), 0);
    }
  }

  function handleCustomAmountChange(event: ChangeEvent<HTMLInputElement>) {
    const digitsOnly = event.target.value.replace(/\D/g, "").slice(0, 9);
    setCustomDigits(digitsOnly);
    if (selectedPreset !== "custom") {
      setSelectedPreset("custom");
    }
  }

  async function handleCopy(field: "account" | "note", value: string, label: string) {
    const ok = await copyText(value);
    if (!ok) {
      toast.error(`Không thể tự động sao chép ${label}. Vui lòng sao chép thủ công: ${value}`);
      return;
    }

    setCopiedField(field);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => setCopiedField(null), 2000);
    toast.success(`Đã sao chép ${label}: ${value}`);
  }

  async function handleDownloadQr() {
    setDownloading(true);
    try {
      const response = await fetch(QR_IMAGE_SRC);
      if (!response.ok) {
        throw new Error("QR fetch failed");
      }
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = QR_DOWNLOAD_NAME;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
      toast.success("Đã tải mã QR BIDV về thiết bị.");
    } catch {
      const link = document.createElement("a");
      link.href = QR_IMAGE_SRC;
      link.download = QR_DOWNLOAD_NAME;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success("Đang mở tải xuống mã QR BIDV.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F5F1E8] text-[#244B3B] antialiased selection:bg-[#D6AD72]/35 selection:text-[#244B3B]">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#244B3B]/10 bg-[#F5F1E8]/90 backdrop-blur-md">
        <div className="mx-auto flex h-18 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center no-underline" aria-label="VocabUp — Trang chủ">
            <VocabUpLogo size="md" tone="light" />
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-[#244B3B]/80 no-underline transition-colors hover:bg-[#244B3B]/5 hover:text-[#244B3B]"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span>Trang chủ</span>
            </Link>
            <Link
              to={isSignedIn ? "/dashboard" : "/vocabulary"}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#244B3B] px-4 py-2 text-sm font-semibold text-white no-underline transition-colors hover:bg-[#1b3a2d]"
            >
              <span>{isSignedIn ? "Vào học ngay" : "Khám phá từ vựng"}</span>
              <ArrowRight className="size-4 text-[#D6AD72]" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
        {/* Two-column main grid on desktop, single column on mobile */}
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left Column: Hero, Amount Selector, 3-Step Guide */}
          <div className="flex flex-col gap-6 lg:col-span-7">
            {/* A. Hero Section */}
            <section
              aria-labelledby="donate-hero-title"
              className="rounded-2xl border border-[#244B3B]/12 bg-white p-6 shadow-[0_8px_30px_-12px_rgba(36,75,59,0.12)] sm:p-8"
            >
              <div className="flex flex-col-reverse items-start justify-between gap-5 sm:flex-row sm:items-center">
                <div className="space-y-3">
                  <span className="inline-flex items-center gap-2 rounded-full bg-[#F5F1E8] px-3.5 py-1.5 text-xs font-semibold tracking-wide text-[#244B3B]">
                    <Coffee className="size-3.5 text-[#D6AD72]" aria-hidden="true" />
                    <span>Một ly cà phê nhỏ · Ủng hộ tự nguyện</span>
                  </span>
                  <h1
                    id="donate-hero-title"
                    className="font-display text-3xl font-bold tracking-tight text-[#244B3B] sm:text-4xl"
                  >
                    Giúp VocabUp đi xa hơn!
                  </h1>
                </div>
                <CoffeeBookIllustration />
              </div>

              <p className="mt-4 rounded-xl border border-[#D6AD72]/35 bg-[#F5F1E8]/75 px-4 py-3 text-base font-semibold text-[#244B3B]">
                “Một ly cà phê nhỏ, tiếp thêm động lực để VocabUp phát triển.”
              </p>

              <div className="mt-4 space-y-3 text-base leading-7 text-[#244B3B]/85">
                <p>
                  VocabUp được xây dựng với mong muốn giúp mọi người học từ vựng tiếng Anh dễ dàng
                  và hiệu quả hơn mỗi ngày.
                </p>
                <p>
                  Nếu bạn cảm thấy nền tảng này hữu ích, một khoản ủng hộ nhỏ từ bạn sẽ là động lực
                  để mình tiếp tục hoàn thiện và phát triển VocabUp.
                </p>
              </div>

              <div className="mt-5 flex flex-wrap gap-2.5 pt-1 text-xs font-medium text-[#244B3B]/80">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#769477]/15 px-3 py-1.5 text-[#244B3B]">
                  <ShieldCheck className="size-3.5 text-[#244B3B]" aria-hidden="true" />
                  Hoàn toàn tự nguyện
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#769477]/15 px-3 py-1.5 text-[#244B3B]">
                  <Sparkles className="size-3.5 text-[#244B3B]" aria-hidden="true" />
                  Không cần đăng nhập
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D6AD72]/20 px-3 py-1.5 text-[#244B3B]">
                  <Heart className="size-3.5 text-[#244B3B]" aria-hidden="true" />
                  Không mở khóa tính năng trả phí
                </span>
              </div>
            </section>

            {/* B. Donation Amount */}
            <section
              aria-labelledby="donation-amount-title"
              className="rounded-2xl border border-[#244B3B]/12 bg-white p-6 shadow-[0_8px_30px_-12px_rgba(36,75,59,0.1)] sm:p-8"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2
                  id="donation-amount-title"
                  className="font-display text-xl font-bold text-[#244B3B]"
                >
                  Chọn mức ủng hộ gợi ý
                </h2>
                <span className="text-xs font-medium text-[#769477]">
                  Mặc định gợi ý: 10.000đ
                </span>
              </div>
              <p className="mt-1.5 text-sm text-[#244B3B]/75">
                Các mức dưới đây chỉ mang tính gợi ý tự nguyện, không phải gói đăng ký hay giá bán
                sản phẩm.
              </p>

              <div
                className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2"
                role="radiogroup"
                aria-label="Mức ủng hộ gợi ý"
              >
                {DONATION_PRESETS.map((preset) => {
                  const isSelected = selectedPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => handleSelectPreset(preset)}
                      className={`flex flex-col items-start rounded-xl border p-4 text-left transition-all ${
                        isSelected
                          ? "border-[#244B3B] bg-[#244B3B] text-white shadow-sm"
                          : "border-[#244B3B]/15 bg-[#F5F1E8]/55 text-[#244B3B] hover:border-[#769477] hover:bg-[#F5F1E8]"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="font-display text-lg font-bold">{preset.label}</span>
                        <span
                          className={`flex size-5 items-center justify-center rounded-full border ${
                            isSelected
                              ? "border-[#D6AD72] bg-[#D6AD72] text-[#244B3B]"
                              : "border-[#244B3B]/25 bg-white"
                          }`}
                        >
                          {isSelected ? <Check className="size-3.5 stroke-[2.5]" aria-hidden="true" /> : null}
                        </span>
                      </div>
                      <span
                        className={`mt-1 text-sm ${
                          isSelected ? "text-white/85" : "text-[#244B3B]/75"
                        }`}
                      >
                        {preset.caption}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedPreset === "custom" ? (
                <div className="mt-4 rounded-xl border border-[#769477]/40 bg-[#F5F1E8]/60 p-4">
                  <label
                    htmlFor="custom-donation-amount"
                    className="block text-sm font-semibold text-[#244B3B]"
                  >
                    Nhập số tiền bạn muốn ủng hộ (VNĐ)
                  </label>
                  <div className="mt-2 flex items-center gap-2">
                    <Input
                      ref={customInputRef}
                      id="custom-donation-amount"
                      type="text"
                      inputMode="numeric"
                      value={customDigits}
                      onChange={handleCustomAmountChange}
                      placeholder="Ví dụ: 30000"
                      className="h-11 border-[#244B3B]/20 bg-white text-base font-semibold text-[#244B3B] focus-visible:ring-[#244B3B]"
                    />
                    <span className="shrink-0 rounded-lg border border-[#244B3B]/15 bg-white px-3.5 py-2.5 text-sm font-semibold text-[#244B3B]">
                      VNĐ
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[#244B3B]/75">
                    {effectiveAmount !== null
                      ? `Số tiền bạn đang chọn: ${formatVnd(effectiveAmount)}`
                      : "Bạn có thể nhập bất kỳ số tiền nào trong ứng dụng ngân hàng khi chuyển khoản."}
                  </p>
                </div>
              ) : null}
            </section>

            {/* E. Hướng dẫn ủng hộ */}
            <section
              aria-labelledby="donation-guide-title"
              className="rounded-2xl border border-[#244B3B]/12 bg-white p-6 shadow-[0_8px_30px_-12px_rgba(36,75,59,0.1)] sm:p-8"
            >
              <div className="flex items-center gap-2.5">
                <Smartphone className="size-5 text-[#244B3B]" aria-hidden="true" />
                <h2
                  id="donation-guide-title"
                  className="font-display text-xl font-bold text-[#244B3B]"
                >
                  Hướng dẫn ủng hộ trong 3 bước
                </h2>
              </div>

              <ol className="mt-5 space-y-4">
                {DONATION_STEPS.map((item) => (
                  <li
                    key={item.step}
                    className="flex items-start gap-3.5 rounded-xl border border-[#244B3B]/10 bg-[#F5F1E8]/50 p-4"
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#244B3B] font-display text-sm font-bold text-[#D6AD72]">
                      {item.step}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#244B3B] sm:text-base">
                        {item.title}
                      </p>
                      <p className="mt-1 text-sm leading-6 text-[#244B3B]/75">{item.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#769477]/30 bg-[#769477]/10 p-3.5 text-xs leading-5 text-[#244B3B]/85">
                <Info className="mt-0.5 size-4 shrink-0 text-[#244B3B]" aria-hidden="true" />
                <p>
                  Lưu ý minh bạch: VocabUp chưa tích hợp API ngân hàng hay webhook tự động xác nhận
                  giao dịch. Khoản ủng hộ được gửi trực tiếp qua ứng dụng ngân hàng của bạn và hoàn
                  toàn không ràng buộc quyền lợi tài khoản.
                </p>
              </div>
            </section>
          </div>

          {/* Right Column: QR Payment Section */}
          <aside className="lg:sticky lg:top-24 lg:col-span-5" aria-labelledby="qr-payment-title">
            <div className="rounded-2xl border border-[#244B3B]/15 bg-white p-5 shadow-[0_14px_40px_-16px_rgba(36,75,59,0.18)] sm:p-7">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="qr-payment-title"
                  className="font-display text-xl font-bold text-[#244B3B]"
                >
                  Quét mã QR BIDV
                </h2>
                <span className="rounded-full bg-[#F5F1E8] px-3 py-1 text-xs font-semibold text-[#244B3B]">
                  VietQR
                </span>
              </div>

              <p className="mt-1.5 text-sm text-[#244B3B]/75">
                Mở ứng dụng ngân hàng trên điện thoại và quét mã QR dưới đây.
              </p>

              {/* Official QR Card — Clean white frame, ample padding, zero cropping or overlays */}
              <div className="mt-5 rounded-2xl border border-[#244B3B]/12 bg-white p-4 shadow-xs sm:p-6">
                <img
                  src={QR_IMAGE_SRC}
                  alt="Mã QR BIDV chuyển khoản ủng hộ VocabUp - Chủ tài khoản VU VAN HA CONG - Số tài khoản 4880702985"
                  className="mx-auto block h-auto w-full max-w-[320px] select-none rounded-lg"
                />
              </div>

              {/* Selected amount reminder */}
              <div className="mt-4 flex items-center justify-between rounded-xl border border-[#D6AD72]/45 bg-[#F5F1E8] px-4 py-2.5 text-sm">
                <span className="text-[#244B3B]/80">Mức ủng hộ bạn đã chọn:</span>
                <strong className="font-display text-base font-bold text-[#244B3B]">
                  {effectiveAmount !== null ? formatVnd(effectiveAmount) : "Tùy tâm"}
                </strong>
              </div>

              {/* Bank Account Info */}
              <dl className="mt-4 space-y-2.5 rounded-xl border border-[#244B3B]/12 bg-[#F5F1E8]/45 p-4 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#244B3B]/70">Ngân hàng</dt>
                  <dd className="font-semibold text-[#244B3B]">{BANK_NAME}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#244B3B]/70">Chủ tài khoản</dt>
                  <dd className="text-right font-semibold text-[#244B3B]">{ACCOUNT_HOLDER}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-[#244B3B]/10 pt-2.5">
                  <dt className="text-[#244B3B]/70">Số tài khoản</dt>
                  <dd className="flex items-center gap-2 font-mono text-base font-bold tracking-wide text-[#244B3B]">
                    <span>{ACCOUNT_NUMBER}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopy("account", ACCOUNT_NUMBER, "số tài khoản")}
                      aria-label="Sao chép nhanh số tài khoản"
                      className="inline-flex size-7 items-center justify-center rounded-md border border-[#244B3B]/15 bg-white text-[#244B3B] transition-colors hover:bg-[#F5F1E8]"
                    >
                      {copiedField === "account" ? (
                        <Check className="size-3.5 text-[#244B3B]" aria-hidden="true" />
                      ) : (
                        <Copy className="size-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-[#244B3B]/10 pt-2.5">
                  <dt className="text-[#244B3B]/70">Nội dung gợi ý</dt>
                  <dd className="flex items-center gap-2 font-mono text-sm font-bold text-[#244B3B]">
                    <span>{TRANSFER_NOTE}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopy("note", TRANSFER_NOTE, "nội dung chuyển khoản")}
                      aria-label="Sao chép nhanh nội dung chuyển khoản"
                      className="inline-flex size-7 items-center justify-center rounded-md border border-[#244B3B]/15 bg-white text-[#244B3B] transition-colors hover:bg-[#F5F1E8]"
                    >
                      {copiedField === "note" ? (
                        <Check className="size-3.5 text-[#244B3B]" aria-hidden="true" />
                      ) : (
                        <Copy className="size-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </dd>
                </div>
              </dl>

              {/* Action Buttons */}
              <div className="mt-5 flex flex-col gap-2.5">
                <Button
                  type="button"
                  onClick={() => void handleDownloadQr()}
                  disabled={downloading}
                  className="h-11 w-full bg-[#244B3B] text-white hover:bg-[#1b3a2d]"
                >
                  <Download className="size-4" aria-hidden="true" />
                  <span>{downloading ? "Đang tải mã QR..." : "Tải mã QR"}</span>
                </Button>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleCopy("account", ACCOUNT_NUMBER, "số tài khoản")}
                    className="h-10 border-[#244B3B]/20 bg-white text-[#244B3B] hover:bg-[#F5F1E8]"
                  >
                    {copiedField === "account" ? (
                      <Check className="size-4" aria-hidden="true" />
                    ) : (
                      <Copy className="size-4" aria-hidden="true" />
                    )}
                    <span>
                      {copiedField === "account" ? "Đã chép STK" : "Sao chép số tài khoản"}
                    </span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleCopy("note", TRANSFER_NOTE, "nội dung chuyển khoản")}
                    className="h-10 border-[#244B3B]/20 bg-white text-[#244B3B] hover:bg-[#F5F1E8]"
                  >
                    {copiedField === "note" ? (
                      <Check className="size-4" aria-hidden="true" />
                    ) : (
                      <Copy className="size-4" aria-hidden="true" />
                    )}
                    <span>
                      {copiedField === "note" ? "Đã chép nội dung" : "Sao chép nội dung"}
                    </span>
                  </Button>
                </div>
              </div>
            </div>
          </aside>
        </div>

        {/* F. Thank You Section */}
        <section
          aria-labelledby="thank-you-title"
          className="mt-10 rounded-2xl border border-[#244B3B]/15 bg-[#244B3B] px-6 py-8 text-center text-white shadow-[0_14px_40px_-16px_rgba(36,75,59,0.28)] sm:mt-12 sm:px-10 sm:py-10"
        >
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-white/10 text-[#D6AD72] motion-safe:animate-pulse">
            <Heart className="size-7 fill-current" aria-hidden="true" />
          </div>
          <h2 id="thank-you-title" className="font-display text-2xl font-bold sm:text-3xl">
            Cảm ơn bạn đã đồng hành!
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-base leading-7 text-white/85">
            Mỗi sự ủng hộ, dù nhỏ, đều có ý nghĩa rất lớn và giúp VocabUp có thêm động lực để tiếp
            tục phát triển.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/vocabulary"
              className="inline-flex items-center gap-2 rounded-xl bg-[#D6AD72] px-5 py-2.5 text-sm font-bold text-[#244B3B] no-underline transition-opacity hover:opacity-95"
            >
              <span>Tiếp tục khám phá từ vựng</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white no-underline transition-colors hover:bg-white/15"
            >
              <span>Về trang chủ VocabUp</span>
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
