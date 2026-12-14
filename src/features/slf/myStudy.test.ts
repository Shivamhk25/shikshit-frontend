import { describe, expect, it } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import {
  addDays, canSubmit, createMyStudyApi, diaryDays, dueLabel, entryCount, formatWeek, homeworkBadges, isLate, isScored, periodLabel, scoreLabel, submitMessage, weekDays, weekStart,
  type MyAssignmentSummary, type MySubmission,
} from './myStudy';

const sub = (o: Partial<MySubmission> = {}): MySubmission => ({ status: 'submitted', submittedAt: '2026-11-20T05:00:00Z', late: false, score: null, maxScore: 10, feedback: null, text: 'My essay', ...o });
const hw = (o: Partial<MyAssignmentSummary> = {}): MyAssignmentSummary => ({ id: 'a1', title: 'Essay', subjectName: 'English', dueOn: '2026-11-25', allowLate: false, allowChanges: true, submission: null, ...o });

describe('SLF-04 diary week', () => {
  it('starts every week on Monday, Sunday belonging to the week before it', () => {
    expect(weekStart('2026-11-23')).toBe('2026-11-23'); // Monday
    expect(weekStart('2026-11-25')).toBe('2026-11-23'); // Wednesday
    expect(weekStart('2026-11-29')).toBe('2026-11-23'); // Sunday
    expect(weekStart('2026-11-30')).toBe('2026-11-30');
    expect(weekStart('2027-01-01')).toBe('2026-12-28'); // across a year
    expect(weekStart('2028-03-01')).toBe('2028-02-28'); // leap year
  });

  it('lists seven days Monday to Sunday and moves a week at a time', () => {
    expect(weekDays('2026-11-30')).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(addDays('2026-11-23', -7)).toBe('2026-11-16');
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
  });

  it('names the week by its first and last day', () => {
    expect(formatWeek('2026-11-23')).toBe('23 to 29 November 2026');
    expect(formatWeek('2026-11-30')).toBe('30 November to 6 December 2026');
    expect(formatWeek('2026-12-28')).toBe('28 December 2026 to 3 January 2027');
  });

  it('fills days the server left out and counts entries', () => {
    const e = { id: 'e1', subjectName: null, period: null, taught: null, homework: 'Read', homeworkDue: null, familyNote: null, teacherName: null };
    const week = { weekOf: '2026-11-23', days: [{ date: '2026-11-25', entries: [e] }] };
    const days = diaryDays(week);
    expect(days.map((d) => d.date)).toEqual(weekDays('2026-11-23'));
    expect(days[2].entries).toHaveLength(1);
    expect(entryCount(week)).toBe(1);
    expect(entryCount({ weekOf: '2026-11-23', days: [] })).toBe(0);
    expect(periodLabel(null)).toBe('All day');
    expect(periodLabel(3)).toBe('Period 3');
  });
});

describe('SLF-05 homework rules', () => {
  it('flags work as late only after the due date', () => {
    expect(isLate('2026-11-25', '2026-11-24')).toBe(false);
    expect(isLate('2026-11-25', '2026-11-25')).toBe(false);
    expect(isLate('2026-11-25', '2026-11-26')).toBe(true);
    expect(dueLabel('2026-11-25', '2026-11-25')).toBe('Due today');
    expect(dueLabel('2026-11-25', '2026-11-24')).toBe('Due tomorrow');
    expect(dueLabel('2026-11-25', '2026-11-27')).toBe('Was due on 25 November 2026');
  });

  it('takes new work until the due date, and after it only when late work is allowed, flagged late', () => {
    expect(canSubmit(hw(), '2026-11-25')).toEqual({ ok: true, replace: false, late: false });
    expect(canSubmit(hw(), '2026-11-26')).toEqual({ ok: false, reason: 'closed' });
    expect(canSubmit(hw({ allowLate: true }), '2026-11-26')).toEqual({ ok: true, replace: false, late: true });
  });

  it('replaces work only while unscored and when changes are allowed or it was returned', () => {
    expect(canSubmit(hw({ submission: sub() }), '2026-11-24')).toEqual({ ok: true, replace: true, late: false });
    expect(canSubmit(hw({ allowChanges: false, submission: sub() }), '2026-11-24')).toEqual({ ok: false, reason: 'changes_not_allowed' });
    expect(canSubmit(hw({ allowChanges: false, submission: sub({ status: 'returned' }) }), '2026-11-24')).toEqual({ ok: true, replace: true, late: false });
    expect(canSubmit(hw({ submission: sub({ score: 0 }) }), '2026-11-24')).toEqual({ ok: false, reason: 'already_scored' });
    expect(canSubmit(hw({ submission: sub({ status: 'reviewed' }) }), '2026-11-24')).toEqual({ ok: false, reason: 'already_scored' });
    // scored wins over returned and over a closed due date, as on the server
    expect(canSubmit(hw({ submission: sub({ status: 'returned', score: 4 }) }), '2026-11-30')).toEqual({ ok: false, reason: 'already_scored' });
    expect(isScored(null)).toBe(false);
  });

  it('shows where the work stands, late and the score', () => {
    expect(homeworkBadges(hw(), '2026-11-24').map((b) => b.label)).toEqual(['To do']);
    expect(homeworkBadges(hw(), '2026-11-26').map((b) => b.label)).toEqual(['Not submitted']);
    expect(homeworkBadges(hw({ allowLate: true }), '2026-11-26').map((b) => b.label)).toEqual(['Overdue']);
    expect(homeworkBadges(hw({ submission: sub({ late: true }) }), '2026-11-26').map((b) => b.label)).toEqual(['Submitted', 'Late']);
    expect(homeworkBadges(hw({ submission: sub({ status: 'reviewed', score: 8.5 }) }), '2026-11-26').map((b) => b.label)).toEqual(['Reviewed', 'Score 8.5 / 10']);
    expect(homeworkBadges(hw({ submission: sub({ status: 'returned' }) }), '2026-11-26').map((b) => b.label)).toEqual(['Returned to redo']);
    expect(scoreLabel(sub({ score: 7, maxScore: null }))).toBe('Score 7');
  });

  it('turns the server refusals into plain words', () => {
    expect(submitMessage(409, { code: 'already_scored' })).toMatch(/already scored/);
    expect(submitMessage(409, { code: 'closed' })).toMatch(/no longer takes work/);
    expect(submitMessage(409, { code: 'changes_not_allowed' })).toMatch(/cannot be changed/);
    expect(submitMessage(403, null)).toMatch(/not turned on/);
    expect(submitMessage(400, { errors: [{ field: 'text', message: 'Too long.' }] })).toBe('Too long.');
  });
});

describe('SLF-04, SLF-05 API client', () => {
  function api(status: number, body: unknown) {
    const calls: { method: string; path: string; body: unknown }[] = [];
    const json = (s: number, b: unknown) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } });
    const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://x');
      const p = url.pathname.replace('/api/v1', '');
      if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
      calls.push({ method: init?.method ?? 'GET', path: p + url.search, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      return json(status, body);
    }) as typeof fetch;
    return { api: createMyStudyApi(createWebSession(fetchFn)), calls };
  }

  it('asks for the week, the filtered list, one assignment and sends the work', async () => {
    const a = api(200, { items: [], weekOf: '2026-11-23', days: [] });
    await a.api.diary('s1', '2026-11-23');
    await a.api.assignments('s1', 'due');
    await a.api.assignment('s1', 'a 1');
    await a.api.submit('s1', 'a1', 'Done');
    expect(a.calls).toEqual([
      { method: 'GET', path: '/me/diary?studentId=s1&weekOf=2026-11-23', body: undefined },
      { method: 'GET', path: '/me/assignments?studentId=s1&status=due', body: undefined },
      { method: 'GET', path: '/me/assignments/a%201?studentId=s1', body: undefined },
      { method: 'PUT', path: '/me/assignments/a1/submission', body: { studentId: 's1', text: 'Done' } },
    ]);
  });

  it('keeps the status and the problem code of a refusal', async () => {
    const a = api(409, { code: 'closed', detail: 'This assignment no longer takes work.' });
    await expect(a.api.submit('s1', 'a1', 'x')).rejects.toMatchObject({ status: 409, code: 'closed', message: expect.stringMatching(/no longer takes work/) });
    const b = api(404, {});
    await expect(b.api.diary('s1', '2026-11-23')).rejects.toMatchObject({ status: 404 });
  });
});
