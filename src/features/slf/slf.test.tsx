import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import { currentMonth, formatDate, formatMonth, shiftMonth } from './calendar';
import { SELECTED_CHILD_KEY, type MyAttendanceCalendar, type MyChild, type MyChildProfile } from './myChild';

const kids: MyChild[] = [
  { studentId: 's1', name: 'Kabir Mehta', registrationCode: 'STU-000101', relation: 'mother' },
  { studentId: 's2', name: 'Meera Mehta', registrationCode: 'STU-000102', relation: 'mother' },
];
const profile = (c: MyChild): MyChildProfile => ({
  ...c, gender: 'male', dateOfBirth: '2016-03-01', admissionDate: '2021-04-05', status: 'active',
  enrollment: { yearName: '2026-27', className: 'Class 5', sectionName: 'A', rollNumber: '12' },
});
const month = currentMonth();
const calendar = (m: string): MyAttendanceCalendar => ({
  studentId: 's1', month: m,
  days: [
    { date: `${m}-02`, statusName: 'Present', shortName: 'P', category: 'present', color: '#177D53', earlyCheckout: false, note: null },
    { date: `${m}-03`, statusName: 'Absent', shortName: 'A', category: 'absent', color: '#CE272F', earlyCheckout: false, note: 'Fever' },
    { date: `${m}-04`, statusName: 'Present', shortName: 'P', category: 'present', color: '#177D53', earlyCheckout: true, note: null },
  ],
  absences: [{ code: 'ABS-000007', reason: 'Fever', firstDayAway: `${m}-03`, lastDayAway: `${m}-03`, stage: 'not_excused' }],
  summary: { marked: 3, present: 2, absent: 1, late: 0, excused: 0, halfDay: 0, holiday: 0 },
});

type Opts = {
  children?: MyChild[]; profile?: number; calendar?: number; empty?: boolean; noNotes?: boolean; days?: MyAttendanceCalendar['days'];
  /** Photo links handed out in order, then 404; or a status for every request. Default: no photo (404). */
  photos?: string[] | number;
  /** Extra fields on the /me/access user, e.g. a student account's person link. */
  user?: Record<string, unknown>;
};

const student = { name: 'Aarav Shah', personType: 'student', studentId: 'me1' };

function mount(path: string, o: Opts = {}) {
  const calls: string[] = [];
  const json = (status: number, body?: unknown) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://x');
    const p = url.pathname.replace('/api/v1', '');
    calls.push(p + url.search);
    if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (p === '/me/access')
      return json(200, {
        user: { id: 'u9', name: 'Priya Mehta', tier: 'tenant', ...o.user }, tenant: { id: 't1', name: 'School', brand: { primary: '#1F3A5F' }, modules: ['stu', 'att', 'iam'] }, permissions: [], scopes: {}, fieldMasks: {},
        workspace: { home: 'home', navigation: [{ screenId: 'home', label: 'Home', order: 1 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    if (p === '/me/children') return json(200, { items: o.children ?? kids });
    const prof = /^\/me\/children\/([^/]+)\/profile$/.exec(p);
    if (prof) return o.profile ? json(o.profile) : json(200, profile(kids.find((k) => k.studentId === prof[1]) ?? { studentId: prof[1], name: 'Aarav Shah', registrationCode: 'STU-000201', relation: 'other' }));
    if (/^\/me\/children\/[^/]+\/photo$/.test(p)) {
      if (typeof o.photos === 'number') return json(o.photos);
      const next = (o.photos ?? []).shift();
      return next ? json(200, { url: next, expiresAt: new Date(Date.now() + 3e5).toISOString() }) : json(404);
    }
    if (p === '/me/attendance-calendar') {
      if (o.calendar) return json(o.calendar);
      const m = url.searchParams.get('month') ?? month;
      if (o.empty) return json(200, { ...calendar(m), days: [], absences: [], summary: { marked: 0, present: 0, absent: 0, late: 0, excused: 0, halfDay: 0, holiday: 0 } });
      const c = calendar(m);
      return json(200, { ...c, days: o.days ?? (o.noNotes ? c.days.map((d) => ({ ...d, note: null })) : c.days) });
    }
    return json(200, { items: [], page: { number: 1, size: 25, total: 0 } });
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={[path]}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}

// The test setup replaces localStorage with stubs; back them with a map so the remembered child can be checked.
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.mocked(window.localStorage.getItem).mockImplementation((k) => store.get(k) ?? null);
  vi.mocked(window.localStorage.setItem).mockImplementation((k, v) => void store.set(k, v));
});
afterEach(() => {
  vi.mocked(window.localStorage.getItem).mockReset();
  vi.mocked(window.localStorage.setItem).mockReset();
});

describe('SLF-01 child switcher and profile', () => {
  it('shows the My child menu and switcher to a parent and remembers the chosen child', async () => {
    const calls = mount('/my-child');
    expect(await screen.findByRole('heading', { name: 'Kabir Mehta' })).toBeInTheDocument();
    expect(screen.getAllByText('Class 5 A').length).toBeGreaterThan(0);
    expect(screen.getAllByText(formatDate('2016-03-01')).length).toBe(1);
    expect(screen.getAllByRole('link', { name: /Attendance/ }).length).toBeGreaterThan(0);
    await userEvent.selectOptions(screen.getByLabelText('Child'), 's2');
    expect(await screen.findByRole('heading', { name: 'Meera Mehta' })).toBeInTheDocument();
    expect(store.get(SELECTED_CHILD_KEY)).toBe('s2');
    expect(calls).toContain('/me/children/s2/profile');
  });

  it('opens on the remembered child', async () => {
    store.set(SELECTED_CHILD_KEY, 's2');
    mount('/my-child');
    expect(await screen.findByRole('heading', { name: 'Meera Mehta' })).toBeInTheDocument();
  });

  it('falls back to the first child for an unknown remembered id', async () => {
    store.set(SELECTED_CHILD_KEY, 'gone');
    mount('/my-child');
    expect(await screen.findByRole('heading', { name: 'Kabir Mehta' })).toBeInTheDocument();
  });

  it('hides the parent screens and switcher from an account with no children', async () => {
    mount('/my-child', { children: [] });
    expect(await screen.findByText(/This page is for parents/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Child')).not.toBeInTheDocument();
    expect(screen.queryByText('My child', { selector: 'nav *' })).not.toBeInTheDocument();
  });

  it('says plainly when the details are not found', async () => {
    mount('/my-child', { profile: 404 });
    expect(await screen.findByText('Details not found')).toBeInTheDocument();
  });

  it('says calmly when the school turned the profile off for parents, without Try again', async () => {
    mount('/my-child', { profile: 403 });
    expect(await screen.findByText('Your school has not turned this on for parents.')).toBeInTheDocument();
    expect(screen.queryByText('Details not found')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('offers Try again when the profile fails', async () => {
    mount('/my-child', { profile: 500 });
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('SLF-03 attendance calendar', () => {
  it('shows the month grid with labelled days, the key, the counts and the absence reports', async () => {
    const calls = mount('/my-child/attendance');
    const grid = await screen.findByRole('grid', { name: formatMonth(month) });
    expect(within(grid).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(within(grid).getByRole('gridcell', { name: new RegExp(`^${formatDate(`${month}-03`, false)}, Absent, note: Fever`) })).toBeInTheDocument();
    expect(within(grid).getByRole('gridcell', { name: new RegExp(`^${formatDate(`${month}-04`, false)}, Present, left early`) })).toBeInTheDocument();
    const counts = screen.getByRole('heading', { name: 'This month' }).parentElement as HTMLElement;
    expect(within(counts).getByText('Days marked').nextSibling?.textContent).toBe('3');
    expect(screen.getByText('Left early')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Absence reports' })).getByText('Fever')).toBeInTheDocument();
    expect(screen.getByText('Not excused')).toBeInTheDocument();
    expect(calls).toContain(`/me/attendance-calendar?studentId=s1&month=${month}`);

    await userEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(await screen.findByRole('grid', { name: formatMonth(shiftMonth(month, -1)) })).toBeInTheDocument();
    expect(calls).toContain(`/me/attendance-calendar?studentId=s1&month=${shiftMonth(month, -1)}`);
  });

  it('marks a day with a note and lists the notes from school as plain text', async () => {
    const long = `<b>Called</b> ${'very-long-word'.repeat(20)}`;
    mount('/my-child/attendance', { days: [...calendar(month).days.slice(0, 2), { ...calendar(month).days[2], note: long }] });
    const grid = await screen.findByRole('grid');
    const noted = within(grid).getByRole('gridcell', { name: new RegExp(`^${formatDate(`${month}-03`, false)}, Absent, note: Fever`) });
    const plain = within(grid).getByRole('gridcell', { name: new RegExp(`^${formatDate(`${month}-02`, false)}, Present`) });
    expect(noted.querySelector('[data-slot="note-dot"]')).not.toBeNull();
    expect(plain.querySelector('[data-slot="note-dot"]')).toBeNull();
    expect(screen.getByText('Note from school')).toBeInTheDocument();
    const notes = screen.getByRole('region', { name: 'Notes from school' });
    const items = within(notes).getAllByRole('listitem');
    expect(items.map((li) => li.firstChild?.textContent)).toEqual([formatDate(`${month}-03`), formatDate(`${month}-04`)]);
    expect(within(items[0]).getByText('Fever')).toBeInTheDocument();
    // Shown as typed: the markup is text, not HTML.
    expect(within(items[1]).getByText(long)).toBeInTheDocument();
    expect(notes.querySelector('b')).toBeNull();
  });

  it('leaves out the notes list when no day has a note', async () => {
    mount('/my-child/attendance', { noNotes: true });
    const grid = await screen.findByRole('grid');
    expect(within(grid).getByRole('gridcell', { name: new RegExp(`^${formatDate(`${month}-03`, false)}, Absent$`) })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Notes from school' })).not.toBeInTheDocument();
    expect(screen.queryByText('Note from school')).not.toBeInTheDocument();
  });

  it('says calmly when the school turned the calendar off for parents, without Try again', async () => {
    mount('/my-child/attendance', { calendar: 403 });
    expect(await screen.findByText('Your school has not turned this on for parents.')).toBeInTheDocument();
    expect(screen.queryByText('Attendance is not available.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('moves between days with the arrow keys', async () => {
    mount('/my-child/attendance');
    const grid = await screen.findByRole('grid');
    const cells = within(grid).getAllByRole('gridcell').filter((c) => c.hasAttribute('tabindex'));
    const start = cells.findIndex((c) => c.tabIndex === 0);
    cells[start].focus();
    const key = start === cells.length - 1 ? '{ArrowLeft}' : '{ArrowRight}';
    await userEvent.keyboard(key);
    expect(document.activeElement).toBe(cells[start === cells.length - 1 ? start - 1 : start + 1]);
    expect(within(grid).getAllByRole('gridcell').filter((c) => c.tabIndex === 0)).toHaveLength(1);
  });

  it('says when nothing was recorded this month', async () => {
    mount('/my-child/attendance', { empty: true });
    expect(await screen.findByText('No attendance recorded this month.')).toBeInTheDocument();
    expect(screen.getByText('No absence reports this month.')).toBeInTheDocument();
  });

  it('shows a 404 as not available', async () => {
    mount('/my-child/attendance', { calendar: 404 });
    expect(await screen.findByText('Attendance is not available.')).toBeInTheDocument();
  });

  it('offers Try again when the calendar fails', async () => {
    mount('/my-child/attendance', { calendar: 500 });
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('SLF-01 child photo', () => {
  it('shows the photo from a fresh signed link, with the child named in the alt text', async () => {
    const calls = mount('/my-child', { photos: ['https://files.example/k1.jpg?sig=a'] });
    const img = await screen.findByRole('img', { name: 'Photo of Kabir Mehta' });
    expect(img).toHaveAttribute('src', 'https://files.example/k1.jpg?sig=a');
    expect(calls).toContain('/me/children/s1/photo');
  });

  it('shows the initials when there is no photo', async () => {
    mount('/my-child', { photos: 404 });
    const heading = await screen.findByRole('heading', { name: 'Kabir Mehta' });
    const card = heading.closest('[class*="overflow-hidden"]') as HTMLElement;
    await waitFor(() => expect(card.querySelector('[data-slot="initials"]')?.textContent).toBe('KM'));
    expect(screen.queryByRole('img', { name: /Photo of/ })).not.toBeInTheDocument();
  });

  it('asks for a new link once when the image fails, then falls back to the initials', async () => {
    const calls = mount('/my-child', { photos: ['https://files.example/old.jpg', 'https://files.example/new.jpg', 'https://files.example/third.jpg'] });
    const first = await screen.findByRole('img', { name: 'Photo of Kabir Mehta' });
    fireEvent.error(first);
    await waitFor(() => expect(screen.getByRole('img', { name: 'Photo of Kabir Mehta' })).toHaveAttribute('src', 'https://files.example/new.jpg'));
    fireEvent.error(screen.getByRole('img', { name: 'Photo of Kabir Mehta' }));
    await waitFor(() => expect(screen.queryByRole('img', { name: /Photo of/ })).not.toBeInTheDocument());
    expect(document.querySelector('[data-slot="initials"]')?.textContent).toBe('KM');
    expect(calls.filter((c) => c === '/me/children/s1/photo')).toHaveLength(2);
  });

  it('keeps the profile when the photo is refused', async () => {
    mount('/my-child', { photos: 403 });
    expect(await screen.findByRole('heading', { name: 'Kabir Mehta' })).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector('[data-slot="initials"]')).not.toBeNull());
    expect(screen.queryByText(/has not turned this on/)).not.toBeInTheDocument();
  });
});

describe('SLF follow-ups: a student account sees its own record', () => {
  it('shows My profile with its own id, a Me menu and no child switcher, without asking for children', async () => {
    const calls = mount('/my-child', { user: student, photos: ['https://files.example/me1.jpg'] });
    expect(await screen.findByRole('heading', { name: 'My profile' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Aarav Shah' })).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: 'Photo of Aarav Shah' })).toBeInTheDocument();
    const nav = screen.getAllByRole('navigation', { name: 'Main navigation' })[0];
    expect(within(nav).getByRole('link', { name: 'My profile' })).toHaveAttribute('href', '/my-child');
    expect(within(nav).getByRole('link', { name: 'My attendance' })).toHaveAttribute('href', '/my-child/attendance');
    expect(within(nav).queryByRole('link', { name: 'Child profile' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Child')).not.toBeInTheDocument();
    expect(screen.queryByText(/you are listed as/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /See my attendance/ })).toBeInTheDocument();
    expect(calls).toContain('/me/children/me1/profile');
    expect(calls).toContain('/me/children/me1/photo');
    expect(calls).not.toContain('/me/children');
    expect(calls.some((c) => c.includes('/s1/'))).toBe(false);
  });

  it('shows My attendance for its own id, even when another child id is remembered', async () => {
    store.set(SELECTED_CHILD_KEY, 's2');
    const calls = mount('/my-child/attendance', { user: student });
    expect(await screen.findByRole('heading', { name: 'My attendance', level: 1 })).toBeInTheDocument();
    await screen.findByRole('grid');
    expect(calls).toContain(`/me/attendance-calendar?studentId=me1&month=${month}`);
    expect(calls.some((c) => c.includes('studentId=s'))).toBe(false);
  });

  it('says the school has not turned this on for students on a 403', async () => {
    mount('/my-child', { user: student, profile: 403 });
    expect(await screen.findByText('Your school has not turned this on for students.')).toBeInTheDocument();
    expect(screen.queryByText('Your school has not turned this on for parents.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('says the same on the attendance page', async () => {
    mount('/my-child/attendance', { user: student, calendar: 403 });
    expect(await screen.findByText('Your school has not turned this on for students.')).toBeInTheDocument();
  });

  it('treats a guardian or staff person link as before: the parent pages with the child switcher', async () => {
    mount('/my-child', { user: { personType: 'guardian', studentId: null } });
    expect(await screen.findByRole('heading', { name: 'Kabir Mehta' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Profile', level: 1 })).toBeInTheDocument();
    expect(screen.getByLabelText('Child')).toBeInTheDocument();
    const nav = screen.getAllByRole('navigation', { name: 'Main navigation' })[0];
    expect(within(nav).getByRole('link', { name: 'Child profile' })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'My profile' })).not.toBeInTheDocument();
    expect(screen.getByText(/you are listed as mother/)).toBeInTheDocument();
  });
});
