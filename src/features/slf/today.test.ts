import { describe, expect, it } from 'vitest';
import { formatDate } from './calendar';
import { allCardsOff, feeHeadline, unreadLine, whenLabel, type MyToday } from './today';

const base: MyToday = { date: '2026-11-25', student: { id: 's1', name: 'Kabir Mehta', className: 'Class 5 A' }, attendance: null, fees: null, notices: null, events: null };

describe('SLF-02 Today logic', () => {
  it('names today and tomorrow, then the date', () => {
    expect(whenLabel('2026-11-25', '2026-11-25')).toBe('Today');
    expect(whenLabel('2026-11-26', '2026-11-25')).toBe('Tomorrow');
    expect(whenLabel('2026-12-01', '2026-11-30')).toBe('Tomorrow');
    expect(whenLabel('2026-11-27', '2026-11-25')).toBe(formatDate('2026-11-27', false));
  });

  it('leads the fee card with overdue money, then the next amount due, else nothing owed', () => {
    const next = { scheduleName: 'Term 3', dueOn: '2026-12-10', amount: 500000 };
    expect(feeHeadline({ currency: 'INR', overdueTotal: 1, nextDue: next })).toBe('overdue');
    expect(feeHeadline({ currency: 'INR', overdueTotal: 0, nextDue: next })).toBe('next');
    expect(feeHeadline({ currency: 'INR', overdueTotal: 0, nextDue: { ...next, amount: 0 } })).toBe('clear');
    expect(feeHeadline({ currency: 'INR', overdueTotal: 0, nextDue: null })).toBe('clear');
  });

  it('knows when every card is off; an empty events list is still a card', () => {
    expect(allCardsOff(base)).toBe(true);
    expect(allCardsOff({ ...base, events: [] })).toBe(false);
    expect(allCardsOff({ ...base, notices: { unread: 0, latest: [] } })).toBe(false);
  });

  it('counts unread notices in words', () => {
    expect([0, 1, 4].map(unreadLine)).toEqual(['No unread notices.', '1 unread notice.', '4 unread notices.']);
  });
});
