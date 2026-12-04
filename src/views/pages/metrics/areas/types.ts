import type * as M from "../model";

/* What every area concept receives from Metrics. */
export type AreaProps = {
  a: M.Aspect;
  color: string;
  grid: M.Grid;
  series: { labels: string[]; cur: number[]; prev: number[] };
  openDrawer: () => void;
};

export const sum = (xs: number[]) => xs.reduce((t, x) => t + x, 0);
export const avg = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);
/* Places (yards, depots): the --loc-* data tokens in pulse.css, stepped for light and dark. */
export const LOC_COLORS = ["var(--loc-1)", "var(--loc-2)", "var(--loc-3)", "var(--loc-4)"];
