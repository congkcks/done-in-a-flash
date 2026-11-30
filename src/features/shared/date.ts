const WEEKDAY_NAMES_VI = [
  "Chủ Nhật",
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
] as const;

const SHORT_DAY_NAMES_VI = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"] as const;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Returns a YYYY-MM-DD key in the user's local timezone so daily goals,
 * streaks, and charts share a single consistent calendar day boundary.
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
}

export function addDaysToDateKey(dateKey: string, offsetDays: number): string {
  const date = parseLocalDateKey(dateKey);
  date.setDate(date.getDate() + offsetDays);
  return getLocalDateKey(date);
}

export function parseLocalDateKey(dateKey: string): Date {
  const [yearStr, monthStr, dayStr] = dateKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return new Date();
  }
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function formatVietnameseHeaderDate(date: Date = new Date()): string {
  const weekday = WEEKDAY_NAMES_VI[date.getDay()] ?? "Hôm nay";
  return `${weekday}, ${date.getDate()} tháng ${date.getMonth() + 1}, ${date.getFullYear()}`;
}

export function getShortWeekdayLabel(dateKey: string): string {
  const date = parseLocalDateKey(dateKey);
  return SHORT_DAY_NAMES_VI[date.getDay()] ?? "";
}

export function formatShortDateVi(isoOrDateKey: string | null): string {
  if (!isoOrDateKey) return "Chưa có";
  const parsed =
    isoOrDateKey.length === 10 ? parseLocalDateKey(isoOrDateKey) : new Date(isoOrDateKey);
  if (Number.isNaN(parsed.getTime())) return "Không xác định";
  return `${pad2(parsed.getDate())}/${pad2(parsed.getMonth() + 1)}/${parsed.getFullYear()}`;
}

export function formatRelativeScheduleVi(
  nextReviewAt: string | null,
  now: Date = new Date(),
): string {
  if (!nextReviewAt) return "Chưa lên lịch";
  const target = new Date(nextReviewAt);
  if (Number.isNaN(target.getTime())) return "Chưa lên lịch";
  const diffMs = target.getTime() - now.getTime();
  if (diffMs <= 0) return "Đến hạn ngay";
  const diffMinutes = Math.round(diffMs / 60_000);
  if (diffMinutes < 60) return `Sau ${diffMinutes} phút`;
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `Sau ${diffHours} giờ`;
  const diffDays = Math.round(diffHours / 24);
  return `Sau ${diffDays} ngày`;
}
