import { describe, expect, it } from 'vitest';
import { ApiError } from '../../crud/client';
import { distanceProblem, formatKm, kmToMetres, metresToKm } from './distance';
import { transportRoutesDescriptor as d, type TransportRoute } from './transportRoutes';

describe('route distance in kilometres and metres', () => {
  it('turns typed kilometres into exact whole metres', () => {
    expect(kmToMetres('12.5')).toBe(12500);
    expect(kmToMetres('0.1')).toBe(100);
    expect(kmToMetres('12.3')).toBe(12300);
    expect(kmToMetres('16.1')).toBe(16100); // 16.1 * 1000 is 16100.000000000002 in floating point
    expect(kmToMetres('32.3')).toBe(32300);
    expect(kmToMetres('8')).toBe(8000);
    expect(kmToMetres(' 7. ')).toBe(7000);
    expect(kmToMetres('.5')).toBe(500);
    expect(kmToMetres('12.50')).toBe(12500);
    expect(kmToMetres('500')).toBe(500000);
  });

  it('is exact for every value from 0.1 to 500 km', () => {
    for (let tenths = 1; tenths <= 5000; tenths++) expect(kmToMetres(`${Math.floor(tenths / 10)}.${tenths % 10}`)).toBe(tenths * 100);
  });

  it('refuses anything that is not kilometres with at most one decimal', () => {
    for (const bad of ['', '.', '12.55', '-3', '1e3', 'abc', '12,5', '1.2.3']) expect(kmToMetres(bad)).toBeNull();
  });

  it('puts the exact kilometres in the form, so an unchanged save keeps the length', () => {
    expect(metresToKm(12500)).toBe('12.5');
    expect(metresToKm(8000)).toBe('8');
    expect(metresToKm(100)).toBe('0.1');
    expect(metresToKm(12345)).toBe('12.345');
    expect(metresToKm(1)).toBe('0.001');
    for (const m of [100, 900, 1000, 12300, 49900, 500000]) expect(kmToMetres(metresToKm(m))).toBe(m);
  });

  it('shows kilometres rounded to one decimal in the list', () => {
    expect(formatKm(12500)).toBe('12.5 km');
    expect(formatKm(8000)).toBe('8 km');
    expect(formatKm(12345)).toBe('12.3 km');
    expect(formatKm(12350)).toBe('12.4 km');
    expect(formatKm(30)).toBe('Under 0.1 km');
    expect(formatKm(500000)).toBe('500 km');
  });

  it('explains a distance that cannot be sent', () => {
    expect(distanceProblem('')).toBe('Enter the distance in kilometres.');
    expect(distanceProblem('12.55')).toMatch(/at most one decimal/);
    expect(distanceProblem('0')).toBe('Enter a distance from 0.1 to 500 km.');
    expect(distanceProblem('500.1')).toBe('Enter a distance from 0.1 to 500 km.');
    expect(distanceProblem('0.1')).toBeNull();
    expect(distanceProblem('500')).toBeNull();
  });

  it('the route form sends metres and stops a bad distance at the field', () => {
    const row: TransportRoute = { id: 'r1', code: 'R-01', name: 'Loop', runs: 'both', origin: 'A', destination: 'B', distanceMeters: 12300, estimatedMinutes: 40, description: null, status: 'active' };
    const form = d.toForm(row);
    expect(form.distanceMeters).toBe('12.3');
    expect(d.toInput(form).distanceMeters).toBe(12300);
    expect(d.toInput({ ...form, distanceMeters: '0.7' }).distanceMeters).toBe(700);
    let err: unknown;
    try {
      d.toInput({ ...form, distanceMeters: '12.34' });
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).fields).toEqual({ distanceMeters: 'Enter kilometres with at most one decimal, for example 12.5.' });
    expect(d.columns.find((c) => c.key === 'distanceMeters')!.render!(row)).toBe('12.3 km');
  });
});
