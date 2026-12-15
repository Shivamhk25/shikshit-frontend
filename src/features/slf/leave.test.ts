import { describe, expect, it } from 'vitest';
import { formatDate } from './calendar';
import { BEFORE_FIRST_DAY, LeaveError, TOO_FAR_BACK, addDays, canWithdraw, createLeaveApi, earliestFirstDay, fieldProblems, leaveDays, leaveProblems, mergeLeave, type LeaveRequest } from './leave';

const req = (o: Partial<LeaveRequest>): LeaveRequest => ({
  id: 'l1', code: 'ABS-000001', studentId: 's1', studentName: 'Kabir Mehta', firstDayAway: '2026-11-10', lastDayAway: '2026-11-10',
  reason: 'Wedding', status: 'pending', decisionNote: null, requestedAt: '2026-11-01T05:00:00Z', decidedAt: null, ...o,
});

describe('SLF-08 leave dates', () => {
  it('moves calendar dates across month and year ends', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(earliestFirstDay('2026-11-25')).toBe('2026-11-18');
  });

  it('allows a first day exactly 7 days back and refuses the 8th (A-38)', () => {
    const base = { lastDayAway: '2026-11-25', reason: 'Fever' };
    expect(leaveProblems({ ...base, firstDayAway: '2026-11-18' }, '2026-11-25')).toEqual({});
    expect(leaveProblems({ ...base, firstDayAway: '2026-11-17' }, '2026-11-25').firstDayAway).toBe(TOO_FAR_BACK('2026-11-25'));
    expect(TOO_FAR_BACK('2026-11-25')).toContain('more than 7 days ago');
    expect(TOO_FAR_BACK('2026-11-25')).toContain(formatDate('2026-11-18'));
    // any future day is fine
    expect(leaveProblems({ firstDayAway: '2027-06-01', lastDayAway: '2027-06-03', reason: 'Trip' }, '2026-11-25')).toEqual({});
  });

  it('refuses a last day before the first, a one-day request is fine', () => {
    expect(leaveProblems({ firstDayAway: '2026-11-26', lastDayAway: '2026-11-25', reason: 'x' }, '2026-11-25')).toEqual({ lastDayAway: BEFORE_FIRST_DAY });
    expect(leaveProblems({ firstDayAway: '2026-11-26', lastDayAway: '2026-11-26', reason: 'x' }, '2026-11-25')).toEqual({});
  });

  it('needs both days and a reason of at most 500 characters', () => {
    const p = leaveProblems({ firstDayAway: '', lastDayAway: 'soon', reason: '  ' }, '2026-11-25');
    expect(Object.keys(p).sort()).toEqual(['firstDayAway', 'lastDayAway', 'reason']);
    expect(leaveProblems({ firstDayAway: '2026-11-25', lastDayAway: '2026-11-25', reason: 'a'.repeat(501) }, '2026-11-25').reason).toBeDefined();
    expect(leaveProblems({ firstDayAway: '2026-11-25', lastDayAway: '2026-11-25', reason: 'a'.repeat(500) }, '2026-11-25')).toEqual({});
  });

  it("puts the server's rule codes on the fields in the parent's words", () => {
    expect(
      fieldProblems(
        [
          { field: 'firstDayAway', code: 'too_far_back', message: 'Leave can be asked for at most 7 days back.' },
          { field: 'lastDayAway', code: 'before_first_day', message: 'x' },
          { field: 'reason', code: 'required', message: 'Enter the reason.' },
          { field: 'studentId', code: 'invalid', message: 'ignored' },
        ],
        '2026-11-25',
      ),
    ).toEqual({ firstDayAway: TOO_FAR_BACK('2026-11-25'), lastDayAway: BEFORE_FIRST_DAY, reason: 'Enter the reason.' });
  });
});

describe('SLF-08 leave status', () => {
  it('lets only a pending request be withdrawn', () => {
    expect(canWithdraw({ status: 'pending' })).toBe(true);
    for (const s of ['approved', 'rejected', 'withdrawn'] as const) expect(canWithdraw({ status: s })).toBe(false);
  });

  it("marks the month's days of waiting and approved leave; approved wins; others and other children mark nothing", () => {
    const m = leaveDays(
      [
        // approved first, so a later pending request over the same day must not replace it
        req({ id: 'b', firstDayAway: '2026-11-02', lastDayAway: '2026-11-03', status: 'approved' }),
        req({ id: 'a', firstDayAway: '2026-10-30', lastDayAway: '2026-11-02', status: 'pending' }),
        req({ id: 'c', firstDayAway: '2026-11-10', lastDayAway: '2026-11-10', status: 'rejected' }),
        req({ id: 'd', firstDayAway: '2026-11-11', lastDayAway: '2026-11-11', status: 'withdrawn' }),
        req({ id: 'e', firstDayAway: '2026-11-12', lastDayAway: '2026-11-12', studentId: 's2' }),
        req({ id: 'f', firstDayAway: '2026-11-29', lastDayAway: '2026-12-02', status: 'approved' }),
      ],
      's1',
      '2026-11',
    );
    expect([...m.entries()].sort()).toEqual([
      ['2026-11-01', 'pending'],
      ['2026-11-02', 'approved'],
      ['2026-11-03', 'approved'],
      ['2026-11-29', 'approved'],
      ['2026-11-30', 'approved'],
    ]);
  });

  it("adds the calendar's own leave marks without downgrading an approved day", () => {
    const merged = mergeLeave(
      [
        { date: '2026-11-04', leave: 'pending' },
        { date: '2026-11-05', leave: null },
        { date: '2026-11-06', leave: 'pending' },
      ],
      new Map([['2026-11-06', 'approved' as const]]),
    );
    expect([...merged.entries()].sort()).toEqual([
      ['2026-11-04', 'pending'],
      ['2026-11-06', 'approved'],
    ]);
  });
});

describe('SLF-08 leave api', () => {
  const api = (status: number, body: unknown) => {
    const calls: { method: string; path: string; body: unknown }[] = [];
    const session = {
      fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input), 'http://x');
        calls.push({ method: init?.method ?? 'GET', path: url.pathname.replace('/api/v1', '') + url.search, body: init?.body ? JSON.parse(String(init.body)) : undefined });
        return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
      }) as typeof fetch,
    };
    return { calls, leave: createLeaveApi(session) };
  };

  it('lists one child and posts a request and a withdrawal', async () => {
    const ok = api(200, { items: [req({})] });
    expect(await ok.leave.list('s1')).toHaveLength(1);
    await ok.leave.create({ studentId: 's1', firstDayAway: '2026-11-25', lastDayAway: '2026-11-26', reason: 'Fever' });
    await ok.leave.withdraw('l/1');
    expect(ok.calls.map((c) => `${c.method} ${c.path}`)).toEqual(['GET /me/leave-requests?studentId=s1', 'POST /me/leave-requests', 'POST /me/leave-requests/l%2F1/withdraw']);
    expect(ok.calls[1].body).toEqual({ studentId: 's1', firstDayAway: '2026-11-25', lastDayAway: '2026-11-26', reason: 'Fever' });
  });

  it('carries the field errors of a 400 and the code of a 409', async () => {
    const bad = api(400, { code: 'validation_failed', errors: [{ field: 'lastDayAway', code: 'before_first_day', message: 'x' }] });
    const e1 = await bad.leave.create({ studentId: 's1', firstDayAway: '2026-11-26', lastDayAway: '2026-11-25', reason: 'r' }).catch((e: unknown) => e);
    expect(e1).toBeInstanceOf(LeaveError);
    expect((e1 as LeaveError).fields).toEqual({ lastDayAway: BEFORE_FIRST_DAY });
    const clash = api(409, { code: 'overlaps', detail: 'These days overlap leave already asked for (ABS-000003).' });
    const e2 = (await clash.leave.create({ studentId: 's1', firstDayAway: '2026-11-26', lastDayAway: '2026-11-26', reason: 'r' }).catch((e: unknown) => e)) as LeaveError;
    expect([e2.status, e2.code, e2.message]).toEqual([409, 'overlaps', 'These days overlap leave already asked for (ABS-000003).']);
    const decided = (await api(409, { code: 'not_pending' }).leave.withdraw('l1').catch((e: unknown) => e)) as LeaveError;
    expect(decided.code).toBe('not_pending');
    expect(((await api(403, {}).leave.list('s1').catch((e: unknown) => e)) as LeaveError).status).toBe(403);
  });
});
