/**
 * Colours for chart slices, in the order they are used. They stay distinguishable from each other
 * and from the white card behind them; the legend next to a chart always repeats the names and
 * numbers, so colour is never the only way to read it.
 */
export const CHART_COLORS = [
  '#4338ca', // indigo
  '#0e9f6e', // green
  '#e8590c', // orange
  '#0891b2', // cyan
  '#c026d3', // magenta
  '#ca8a04', // amber
  '#2563eb', // blue
  '#be123c', // crimson
] as const;

/** Used for the "everything else" slice. */
export const OTHER_COLOR = '#8a93a6';

export const TREND_COLOR = '#4338ca';
