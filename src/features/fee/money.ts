/**
 * Money on the wire is integer paise (currency INR) and a percentage is integer basis points (12.5% = 1250). People type
 * rupees or percent; both are the stored number divided by 100.
 */

/** "125.5" (rupees or percent) to 12550 (paise or basis points); NaN when it is not a number. */
export function toHundredths(v: string | number | boolean | undefined): number {
  const n = Number(String(v ?? '').trim());
  return String(v ?? '').trim() === '' || !Number.isFinite(n) ? Number.NaN : Math.round(n * 100);
}

/** 12550 to "125.5"; whole numbers without decimals. */
export function fromHundredths(n: number | null | undefined): string {
  return n === null || n === undefined ? '' : String(n / 100);
}

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 });

/** Paise as rupees, for example ₹1,250.50. */
export function formatPaise(n: number | null | undefined): string {
  return n === null || n === undefined ? '—' : rupees.format(n / 100);
}

/** A fixed amount (paise) or a percentage (basis points), as people read it. */
export function formatValue(valueType: string, n: number): string {
  return valueType === 'percentage' ? `${(n / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}%` : formatPaise(n);
}
