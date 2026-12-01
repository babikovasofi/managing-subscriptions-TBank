import type { SubscriptionStatus } from "@/lib/types";

const MONTHS_LONG = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
const MONTHS_SHORT = ["Янв","Фев","Мар","Апр","Май","Июн","Июл","Авг","Сен","Окт","Ноя","Дек"];

export function formatRub(amount: number): string {
  const fractional = !Number.isInteger(amount);
  return `${amount.toLocaleString("ru-RU", { minimumFractionDigits: fractional ? 2 : 0, maximumFractionDigits: 2 })} ₽`;
}

const DAYS_PER_MONTH = 30.44;

export function unroundedMonthlyAmount(amount: number, periodDays: number): number {
  return amount * (DAYS_PER_MONTH / Math.max(periodDays, 1));
}

export function daysUntil(targetDate: string, fromDate: string): number {
  const from = new Date(fromDate + "T00:00:00");
  const to = new Date(targetDate + "T00:00:00");
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

export function isCurrentTrial(status: SubscriptionStatus, nextDate: string, today: string): boolean {
  const days = daysUntil(nextDate, today);
  return status === "trial_ending" && days >= 0 && days <= 7;
}

export function formatDateRu(isoDate: string): string {
  const d = new Date(isoDate + "T00:00:00");
  return `${d.getDate()} ${MONTHS_LONG[d.getMonth()]}`;
}

export function shortMonthFromYYYYMM(yyyymm: string): string {
  const m = parseInt(yyyymm.slice(5, 7), 10) - 1;
  return MONTHS_SHORT[m] ?? "";
}

export function daysLabel(days: number): string {
  if (days < 0) return "дата прошла";
  if (days === 0) return "сегодня";
  if (days === 1) return "завтра";
  const mod10 = days % 10;
  const mod100 = days % 100;
  const word = mod10 === 1 && mod100 !== 11 ? "день"
    : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? "дня"
    : "дней";
  return `через ${days} ${word}`;
}

export function notifGroupLabel(notifDate: string, simToday: string): string {
  const diff = daysUntil(notifDate, simToday);
  if (diff === 0) return "Сегодня";
  if (diff === -1) return "Вчера";
  return formatDateRu(notifDate);
}

const ISO_DATE_LENGTH = 10; // "YYYY-MM-DD"
const PROBABILITY_MIN = 0;
const PROBABILITY_MAX = 1;
const PERCENT_SCALE = 100;

export function formatConfidencePct(probability: number): string {
  const safe = Number.isFinite(probability) ? probability : PROBABILITY_MIN;
  const clamped = Math.min(PROBABILITY_MAX, Math.max(PROBABILITY_MIN, safe));
  return `${Math.round(clamped * PERCENT_SCALE)}%`;
}

export interface PaymentPoint {
  date: string;
  amount: number;
  daysSincePrev: number | null;
}

export function paymentIntervals(
  history: ReadonlyArray<{ date: string; amount: number }>,
): PaymentPoint[] {
  const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map((entry, i) => {
    const date = entry.date.slice(0, ISO_DATE_LENGTH);
    const prev = i > 0 ? sorted[i - 1].date.slice(0, ISO_DATE_LENGTH) : null;
    return {
      date,
      amount: entry.amount,
      daysSincePrev: prev === null ? null : daysUntil(date, prev),
    };
  });
}

export function clientInitials(label: string): string {
  const parts = label.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return label.slice(0, 2).toUpperCase();
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
