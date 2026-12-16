import { describe, expect, it } from 'vitest';
import { CHART_COLORS, OTHER_COLOR } from '../../core/charts/palette';
import { CategoryTotal } from '../../core/models/report.models';
import { daysBetween, describeChange, parsePeriod, periodRange, toSlices } from './dashboard.logic';

const params = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });

describe('periodRange', () => {
  it('this month runs from the 1st to the last day', () => {
    expect(periodRange('month', null, new Date(2026, 11, 16))).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(periodRange('month', null, new Date(2026, 3, 2))).toEqual({ from: '2026-04-01', to: '2026-04-30' });
  });

  it('knows leap years', () => {
    expect(periodRange('month', null, new Date(2028, 1, 10)).to).toBe('2028-02-29');
    expect(periodRange('month', null, new Date(2027, 1, 10)).to).toBe('2027-02-28');
  });

  it('last 3 months is this month and the two before, up to today', () => {
    expect(periodRange('3months', null, new Date(2026, 11, 16))).toEqual({ from: '2026-10-01', to: '2026-12-16' });
  });

  it('last 3 months crosses the year boundary', () => {
    expect(periodRange('3months', null, new Date(2027, 0, 5))).toEqual({ from: '2026-11-01', to: '2027-01-05' });
  });

  it('custom uses the chosen dates, and falls back to this month without them', () => {
    expect(periodRange('custom', { from: '2026-01-10', to: '2026-02-20' })).toEqual({ from: '2026-01-10', to: '2026-02-20' });
    expect(periodRange('custom', null, new Date(2026, 11, 16))).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
});

describe('parsePeriod', () => {
  it('defaults to this month', () => {
    expect(parsePeriod(params({}))).toEqual({ period: 'month', custom: null });
  });

  it('reads the 3 month preset', () => {
    expect(parsePeriod(params({ period: '3months' }))).toEqual({ period: '3months', custom: null });
  });

  it('reads a custom range', () => {
    expect(parsePeriod(params({ period: 'custom', from: '2026-01-01', to: '2026-03-31' }))).toEqual({
      period: 'custom', custom: { from: '2026-01-01', to: '2026-03-31' },
    });
    expect(parsePeriod(params({ period: 'custom', from: '2026-05-05', to: '2026-05-05' })).period).toBe('custom');
  });

  it.each([
    [{ period: 'custom' }],
    [{ period: 'custom', from: '2026-01-01' }],
    [{ period: 'custom', from: 'soon', to: 'later' }],
    [{ period: 'custom', from: '2026-03-31', to: '2026-01-01' }],     // reversed
    [{ period: 'custom', from: '2026-13-45', to: '2026-14-01' }],     // not real dates
    [{ period: 'forever' }],
    [{ from: '2026-01-01', to: '2026-02-01' }],                        // dates without the period
  ])('falls back to this month for hand-edited junk %j', (o) => {
    expect(parsePeriod(params(o))).toEqual({ period: 'month', custom: null });
  });
});

describe('daysBetween', () => {
  it('counts days', () => {
    expect(daysBetween('2026-12-01', '2026-12-01')).toBe(0);
    expect(daysBetween('2026-12-01', '2026-12-31')).toBe(30);
    expect(daysBetween('2026-01-01', '2027-01-01')).toBe(365);
  });
});

describe('toSlices', () => {
  const cat = (n: number, total: number, percent: number, count = 1): CategoryTotal => ({
    categoryId: `c${n}`, categoryName: `Cat ${n}`, total, count, percent,
  });

  it('gives an empty list for no spending', () => {
    expect(toSlices([])).toEqual([]);
  });

  it('keeps the order and gives every slice its own colour', () => {
    const slices = toSlices([cat(1, 600, 60), cat(2, 400, 40)]);
    expect(slices.map((s) => [s.label, s.value, s.percent])).toEqual([['Cat 1', 600, 60], ['Cat 2', 400, 40]]);
    expect(slices[0].color).toBe(CHART_COLORS[0]);
    expect(new Set(slices.map((s) => s.color)).size).toBe(2);
  });

  it('shows up to 8 categories as they are', () => {
    const items = Array.from({ length: 8 }, (_, i) => cat(i + 1, 100, 12.5));
    const slices = toSlices(items);
    expect(slices).toHaveLength(8);
    expect(slices.some((s) => s.label === 'Everything else')).toBe(false);
    expect(new Set(slices.map((s) => s.color)).size).toBe(8);
  });

  it('folds the smallest categories into "Everything else" when there are more than 8', () => {
    const items = [cat(1, 500, 50, 5), cat(2, 100, 10, 1), cat(3, 90, 9, 1), cat(4, 80, 8, 2), cat(5, 70, 7, 1),
                   cat(6, 60, 6, 1), cat(7, 50, 5, 1), cat(8, 30, 3, 1), cat(9, 20, 2, 3)];
    const slices = toSlices(items);

    expect(slices).toHaveLength(8);
    expect(slices.slice(0, 7).map((s) => s.label)).toEqual(['Cat 1', 'Cat 2', 'Cat 3', 'Cat 4', 'Cat 5', 'Cat 6', 'Cat 7']);
    const rest = slices[7];
    expect(rest).toMatchObject({ label: 'Everything else', value: 50, percent: 5, count: 4, color: OTHER_COLOR });
    expect(slices.reduce((s, x) => s + x.value, 0)).toBe(1000);   // nothing is lost
  });

  it('adds the folded percentages without floating point noise', () => {
    const items = [...Array.from({ length: 7 }, (_, i) => cat(i + 1, 100, 10)), cat(8, 10, 0.1), cat(9, 20, 0.2)];
    expect(toSlices(items)[7].percent).toBe(0.3);
  });
});

describe('describeChange', () => {
  it('says when there is nothing to compare with', () => {
    expect(describeChange({ changePercent: null })).toEqual({ direction: 'none', text: 'No spending last month to compare with' });
  });

  it('says when spending is the same', () => {
    expect(describeChange({ changePercent: 0 })).toEqual({ direction: 'flat', text: 'Same as last month' });
  });

  it('says higher or lower in words', () => {
    expect(describeChange({ changePercent: 12.5 })).toEqual({ direction: 'up', text: '12.5% higher than last month' });
    expect(describeChange({ changePercent: -30 })).toEqual({ direction: 'down', text: '30% lower than last month' });
  });
});
