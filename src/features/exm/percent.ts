/**
 * Percentages on the wire are integer basis points (91% = 9100, 12.5% = 1250); people read and type percent. Both
 * directions keep two decimals, the most a basis point can hold.
 */

/** "12.5" (percent) to 1250 (basis points); NaN when blank or not a number, so the server answers "required". */
export function percentToBps(v: string | number | boolean | undefined): number {
  const s = String(v ?? '').trim();
  const n = Number(s);
  return s === '' || !Number.isFinite(n) ? Number.NaN : Math.round(n * 100);
}

/** 1250 to "12.5" for a form field; whole percentages without decimals. */
export function bpsToPercent(n: number | null | undefined): string {
  return n === null || n === undefined ? '' : String(n / 100);
}

/** 1250 as "12.5%" for a table cell. */
export function formatBps(n: number | null | undefined): string {
  return n === null || n === undefined ? '—' : `${(n / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;
}
