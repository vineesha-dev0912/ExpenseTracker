import { Pipe, PipeTransform } from '@angular/core';

/** The app shows one currency (multi-currency is out of scope). Change it here. */
export const CURRENCY = { locale: 'en-IN', code: 'INR' } as const;

const money = new Intl.NumberFormat(CURRENCY.locale, { style: 'currency', currency: CURRENCY.code });
const day = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

export function formatMoney(amount: number | null | undefined): string {
  return money.format(amount ?? 0);
}

/**
 * Shows a yyyy-MM-dd date as "01 Dec 2026". The parts are read by hand because
 * new Date('2026-12-01') is midnight UTC and can show the day before in some time zones.
 */
export function formatDay(iso: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  if (!match) {
    return iso ?? '';
  }
  return day.format(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

/** Today in the user's own time zone, as yyyy-MM-dd (what <input type="date"> uses). */
export function todayIso(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });

/** Current month as "yyyy-MM" (the value of <input type="month">). */
export function currentMonth(now = new Date()): string {
  return todayIso(now).slice(0, 7);
}

/** True for a real "yyyy-MM" month. */
export function isMonth(value: string | null | undefined): value is string {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value ?? '') && Number((value as string).slice(0, 4)) >= 2000;
}

/** "2026-12" plus or minus a number of months, as "yyyy-MM". */
export function addMonths(month: string, delta: number): string {
  const index = Number(month.slice(0, 4)) * 12 + (Number(month.slice(5, 7)) - 1) + delta;
  const year = Math.floor(index / 12);
  return `${String(year).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}`;
}

const shortMonthName = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' });
const compactMoney = new Intl.NumberFormat(CURRENCY.locale, { style: 'currency', currency: CURRENCY.code, notation: 'compact', maximumFractionDigits: 1 });

/** "2026-12" as "Dec 2026" (for chart labels). */
export function formatMonthShort(month: string): string {
  return shortMonthName.format(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1));
}

/** 125000 as "₹1.3L" style short money, for chart axes. */
export function formatCompactMoney(amount: number): string {
  return compactMoney.format(amount);
}

/** "2026-12" as "December 2026". */
export function formatMonth(month: string): string {
  return monthName.format(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1));
}

@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    return formatMoney(value);
  }
}

@Pipe({ name: 'isoDay' })
export class IsoDayPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return formatDay(value);
  }
}
