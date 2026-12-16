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
