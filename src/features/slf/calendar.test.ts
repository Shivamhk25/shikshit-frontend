import { describe, expect, it } from 'vitest';
import { STAGE_LABELS, currentMonth, dayLabel, dayNote, formatMonth, formatRange, legend, monthGrid, monthNotes, moveFocus, parseDay, shiftMonth, summaryItems, textTone } from './calendar';
import type { MyAttendanceDay } from './myChild';

const day = (date: string, statusName: string, category: MyAttendanceDay['category'], extra: Partial<MyAttendanceDay> = {}): MyAttendanceDay => ({
  date, statusName, shortName: statusName[0], category, color: '#177D53', earlyCheckout: false, note: null, ...extra,
});

describe('SLF-03 calendar logic', () => {
  it('reads dates as calendar dates and refuses impossible ones', () => {
    expect(parseDay('2026-03-03')).toEqual({ year: 2026, month: 3, day: 3 });
    expect(parseDay('2026-02-30')).toBeNull();
    expect(parseDay('2026-3-3')).toBeNull();
    // 1 March stays 1 March whatever the browser's time zone (new Date('2026-03-01') would be UTC midnight).
    expect(dayLabel('2026-03-01', undefined)).toBe('1 March');
  });

  it('builds a Monday-first grid with padding', () => {
    // March 2026 starts on a Sunday: six blanks, then the 1st in the last column.
    const g = monthGrid('2026-03');
    expect(g[0].slice(0, 6)).toEqual([null, null, null, null, null, null]);
    expect(g[0][6]).toEqual({ iso: '2026-03-01', day: 1 });
    expect(g.flat().filter(Boolean)).toHaveLength(31);
    expect(g.every((w) => w.length === 7)).toBe(true);
    // June 2026 starts on a Monday: no leading blank.
    expect(monthGrid('2026-06')[0][0]).toEqual({ iso: '2026-06-01', day: 1 });
    expect(monthGrid('2028-02').flat().filter(Boolean)).toHaveLength(29);
  });

  it('moves between months and starts on the current month in India', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(currentMonth(new Date('2026-03-31T19:00:00Z'))).toBe('2026-04');
    expect(formatMonth('2026-03')).toBe('March 2026');
  });

  it('labels days, ranges and stages in plain words', () => {
    expect(dayLabel('2026-03-03', day('2026-03-03', 'Present', 'present'))).toBe('3 March, Present');
    expect(dayLabel('2026-03-04', day('2026-03-04', 'Present', 'present', { earlyCheckout: true }), true)).toBe('4 March, Present, left early, today');
    expect(dayLabel('2026-03-03', day('2026-03-03', 'Absent', 'absent', { note: '  Fever ' }))).toBe('3 March, Absent, note: Fever');
    expect(dayLabel('2026-03-03', day('2026-03-03', 'Absent', 'absent', { note: '   ' }))).toBe('3 March, Absent');
    expect(formatRange('2026-03-02', '2026-03-02')).toBe('2 March 2026');
    expect(formatRange('2026-03-02', '2026-03-04')).toBe('2 March 2026 to 4 March 2026');
    expect(STAGE_LABELS).toEqual({ reported: 'Reported', excused: 'Excused', not_excused: 'Not excused' });
  });

  it('lists the notes from school in date order and skips blank ones', () => {
    const days = [
      day('2026-03-05', 'Late', 'late', { note: 'Bus was late' }),
      day('2026-03-02', 'Present', 'present'),
      day('2026-03-03', 'Absent', 'absent', { note: 'Fever' }),
      day('2026-03-04', 'Present', 'present', { note: ' ' }),
    ];
    expect(monthNotes(days)).toEqual([{ date: '2026-03-03', note: 'Fever' }, { date: '2026-03-05', note: 'Bus was late' }]);
    expect(dayNote(undefined)).toBeNull();
    expect(monthNotes([day('2026-03-02', 'Present', 'present')])).toEqual([]);
  });

  it('lists each status once in a fixed order, and the counts', () => {
    const l = legend([day('2026-03-02', 'Absent', 'absent'), day('2026-03-03', 'Present', 'present'), day('2026-03-04', 'Present', 'present'), day('2026-03-05', 'Late', 'late')]);
    expect(l.map((x) => x.statusName)).toEqual(['Present', 'Late', 'Absent']);
    expect(summaryItems({ marked: 4, present: 2, absent: 1, late: 1, excused: 0, halfDay: 0, holiday: 0 }).map((s) => `${s.label} ${s.value}`)).toEqual([
      'Days marked 4', 'Present 2', 'Absent 1', 'Late 1', 'Excused 0', 'Half day 0', 'Holiday 0',
    ]);
  });

  it('picks readable text for any school colour', () => {
    expect(textTone('#FFF59D')).toBe('dark');
    expect(textTone('#CE272F')).toBe('light');
    expect(textTone('#1F3A5F')).toBe('light');
    expect(textTone('#22A974')).toBe('dark');
    expect(textTone('red')).toBeNull();
  });

  it('moves focus by day, week and to the week ends', () => {
    // offset 6: the 1st is a Sunday. Index 1 (the 2nd) is a Monday.
    expect(moveFocus(1, 'ArrowRight', 31, 6)).toBe(2);
    expect(moveFocus(0, 'ArrowLeft', 31, 6)).toBe(0);
    expect(moveFocus(1, 'ArrowDown', 31, 6)).toBe(8);
    expect(moveFocus(28, 'ArrowDown', 31, 6)).toBe(30);
    expect(moveFocus(3, 'Home', 31, 6)).toBe(1);
    expect(moveFocus(3, 'End', 31, 6)).toBe(7);
    expect(moveFocus(29, 'End', 31, 6)).toBe(30);
    expect(moveFocus(3, 'a', 31, 6)).toBeNull();
  });
});
