import { CHART_COLORS, OTHER_COLOR } from '../../core/charts/palette';
import { addMonths, currentMonth, todayIso } from '../../core/format/format';
import { CategoryTotal, Summary } from '../../core/models/report.models';

export type Period = 'month' | '3months' | 'custom';

export const MAX_RANGE_DAYS = 366 * 5;

export interface DateRange {
  from: string;
  to: string;
}

const lastDayOf = (month: string) => {
  const day = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  return `${month}-${String(day).padStart(2, '0')}`;
};

/** The dates a period covers. Custom uses the dates the user chose. */
export function periodRange(period: Period, custom: DateRange | null, now = new Date()): DateRange {
  const month = currentMonth(now);
  if (period === 'custom' && custom) {
    return custom;
  }
  if (period === '3months') {
    // This month and the two before it, up to today.
    return { from: `${addMonths(month, -2)}-01`, to: todayIso(now) };
  }
  return { from: `${month}-01`, to: lastDayOf(month) };
}

const isDate = (value: string | null | undefined): value is string =>
  /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') && !Number.isNaN(Date.parse(value as string));

/** Reads ?period=&from=&to= from the URL. Anything unusable means "this month". */
export function parsePeriod(params: { get(name: string): string | null }): { period: Period; custom: DateRange | null } {
  const period = params.get('period');
  if (period === '3months') {
    return { period, custom: null };
  }
  const from = params.get('from');
  const to = params.get('to');
  if (period === 'custom' && isDate(from) && isDate(to) && from <= to) {
    return { period, custom: { from, to } };
  }
  return { period: 'month', custom: null };
}

/** Days between two yyyy-MM-dd dates. */
export const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

export interface Slice {
  label: string;
  value: number;
  percent: number;
  count: number;
  color: string;
}

/**
 * Turns the category list into chart slices. More than `max` categories make an unreadable donut,
 * so the smallest ones are folded into one "Everything else" slice.
 */
export function toSlices(items: CategoryTotal[], max = CHART_COLORS.length): Slice[] {
  const slice = (c: CategoryTotal, i: number): Slice => ({
    label: c.categoryName, value: c.total, percent: c.percent, count: c.count, color: CHART_COLORS[i % CHART_COLORS.length],
  });
  if (items.length <= max) {
    return items.map(slice);
  }
  const shown = items.slice(0, max - 1).map(slice);
  const rest = items.slice(max - 1);
  return [
    ...shown,
    {
      label: 'Everything else',
      value: rest.reduce((s, c) => s + c.total, 0),
      percent: Math.round(rest.reduce((s, c) => s + c.percent, 0) * 10) / 10,
      count: rest.reduce((s, c) => s + c.count, 0),
      color: OTHER_COLOR,
    },
  ];
}

export type ChangeDirection = 'up' | 'down' | 'flat' | 'none';

/** Words for "this month against last month". More spending is shown as "up", never hidden in colour only. */
export function describeChange(summary: Pick<Summary, 'changePercent'>): { direction: ChangeDirection; text: string } {
  const change = summary.changePercent;
  if (change === null) return { direction: 'none', text: 'No spending last month to compare with' };
  if (change === 0) return { direction: 'flat', text: 'Same as last month' };
  const size = `${Math.abs(change)}%`;
  return change > 0
    ? { direction: 'up', text: `${size} higher than last month` }
    : { direction: 'down', text: `${size} lower than last month` };
}
