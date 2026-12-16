import { describe, expect, it } from 'vitest';
import { IsoDayPipe, MoneyPipe, formatDay, formatMoney, todayIso } from './format';

describe('formatMoney', () => {
  it('shows rupees with two decimals and grouping', () => {
    expect(formatMoney(1234.5)).toMatch(/^₹\s?1,234\.50$/);
    expect(formatMoney(0)).toMatch(/^₹\s?0\.00$/);
  });

  it('uses lakh grouping for large amounts', () => {
    expect(formatMoney(1234567.8)).toMatch(/12,34,567\.80/);
  });

  it('treats missing amounts as zero', () => {
    expect(formatMoney(null)).toBe(formatMoney(0));
    expect(formatMoney(undefined)).toBe(formatMoney(0));
  });

  it('keeps negative amounts readable', () => {
    expect(formatMoney(-50)).toMatch(/-.*50\.00/);
  });
});

describe('formatDay', () => {
  it('shows a yyyy-MM-dd date as day, short month, year', () => {
    expect(formatDay('2026-12-01')).toBe('01 Dec 2026');
    expect(formatDay('2026-01-31')).toBe('31 Jan 2026');
  });

  it('does not shift the day, whatever the time zone', () => {
    expect(formatDay('2026-03-01')).toBe('01 Mar 2026'); // new Date('2026-03-01') is the 28th of Feb in negative offsets
  });

  it('ignores a time part and returns odd input unchanged', () => {
    expect(formatDay('2026-12-01T10:00:00Z')).toBe('01 Dec 2026');
    expect(formatDay('not a date')).toBe('not a date');
    expect(formatDay(null)).toBe('');
    expect(formatDay(undefined)).toBe('');
  });
});

describe('todayIso', () => {
  it('formats the local date with zero padding', () => {
    expect(todayIso(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(todayIso(new Date(2026, 11, 31, 0, 0))).toBe('2026-12-31');
  });
});

describe('pipes', () => {
  it('money and isoDay delegate to the functions', () => {
    expect(new MoneyPipe().transform(10)).toBe(formatMoney(10));
    expect(new IsoDayPipe().transform('2026-12-01')).toBe('01 Dec 2026');
  });
});
