import { describe, expect, it } from 'vitest';
import { bpsToPercent, formatBps, percentToBps } from './percent';

describe('percent and basis points', () => {
  it('turns typed percent into basis points', () => {
    expect(percentToBps('25')).toBe(2500);
    expect(percentToBps('12.5')).toBe(1250);
    expect(percentToBps(' 90.5 ')).toBe(9050);
    expect(percentToBps('100')).toBe(10000);
    expect(percentToBps('0')).toBe(0);
    expect(percentToBps(33.333)).toBe(3333);
    expect(percentToBps('0.015')).toBe(2);
  });
  it('leaves a blank or non-number as NaN, never 0, so the server asks for it', () => {
    expect(Number.isNaN(percentToBps(''))).toBe(true);
    expect(Number.isNaN(percentToBps('   '))).toBe(true);
    expect(Number.isNaN(percentToBps('abc'))).toBe(true);
    expect(Number.isNaN(percentToBps(undefined))).toBe(true);
  });
  it('turns basis points back into percent for the form and the table', () => {
    expect(bpsToPercent(9100)).toBe('91');
    expect(bpsToPercent(1250)).toBe('12.5');
    expect(bpsToPercent(0)).toBe('0');
    expect(bpsToPercent(null)).toBe('');
    expect(formatBps(9050)).toBe('90.5%');
    expect(formatBps(10000)).toBe('100%');
    expect(formatBps(0)).toBe('0%');
    expect(formatBps(null)).toBe('—');
  });
  it('round-trips every two-decimal percentage', () => {
    for (let bps = 0; bps <= 10000; bps += 7) expect(percentToBps(bpsToPercent(bps))).toBe(bps);
  });
});
