import { describe, expect, it } from 'vitest';
import { addPicked, decodePicked, encodePicked, movePicked, ordinal, removePicked } from './orderedList';

const a = { id: 'a', name: 'Asha' };
const b = { id: 'b', name: 'Bala' };
const c = { id: 'c', name: 'Chitra' };

describe('ordered list helpers', () => {
  it('writes ordinals, including the teens', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th']);
  });

  it('adds at the end and ignores someone already on the list', () => {
    expect(addPicked([a, b], c)).toEqual([a, b, c]);
    expect(addPicked([a, b], { id: 'a', name: 'Asha again' })).toEqual([a, b]);
  });

  it('moves a person one place and stops at the ends', () => {
    expect(movePicked([a, b, c], 'c', -1)).toEqual([a, c, b]);
    expect(movePicked([a, b, c], 'a', 1)).toEqual([b, a, c]);
    expect(movePicked([a, b, c], 'a', -1)).toEqual([a, b, c]);
    expect(movePicked([a, b, c], 'c', 1)).toEqual([a, b, c]);
  });

  it('removes a person and keeps the order of the rest', () => {
    expect(removePicked([a, b, c], 'b')).toEqual([a, c]);
  });

  it('round-trips through the form text, de-duplicating, and reads bad text as empty', () => {
    expect(decodePicked(encodePicked([a, b, a]))).toEqual([a, b]);
    expect(decodePicked('not json')).toEqual([]);
    expect(decodePicked('{"id":"a"}')).toEqual([]);
    expect(decodePicked(undefined)).toEqual([]);
  });
});
