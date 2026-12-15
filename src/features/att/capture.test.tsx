import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import { NAV_ICONS } from '../../shell/navIcons';
import { registry } from '../../shell/registry';
import { countByStatus, lockWords, markAll, rowsToSave, saveSummary, todayInIndia, type CaptureSheet } from './capture';

const P = { id: 'p', code: 'P', name: 'Present', category: 'present' as const, color: '#2E7D32', isDefault: true };
const A = { id: 'a', code: 'A', name: 'Absent', category: 'absent' as const, color: '#C62828', isDefault: false };
const base = (marked: boolean): CaptureSheet => ({
  year: { id: 'y1', name: '2026-27' }, class: { id: 'c5', name: 'Class 5' }, section: { id: 'sa', name: 'A' }, date: '2026-07-01',
  register: marked ? { id: 'r1', code: 'ATR-000001' } : null, statuses: [P, A], locked: false, locksAt: '2026-07-01T18:29:00Z', editable: true,
  students: [
    { studentId: 's1', name: 'Asha Rao', registrationCode: 'R-1', rollNumber: '1', statusId: 'p', marked, earlyCheckout: false, note: null },
    { studentId: 's2', name: 'Kabir Mehta', registrationCode: 'R-2', rollNumber: '2', statusId: marked ? 'a' : 'p', marked, earlyCheckout: false, note: null },
  ],
});

describe('capture attendance helpers', () => {
  it('sends every student on the first save of a day, so the defaults are recorded', () => {
    expect(rowsToSave(base(false), {}).map((r) => [r.studentId, r.statusId])).toEqual([['s1', 'p'], ['s2', 'p']]);
    expect(rowsToSave(base(false), { s2: { statusId: 'a' } }).map((r) => r.statusId)).toEqual(['p', 'a']);
  });
  it('sends only the changed students once the day is saved', () => {
    expect(rowsToSave(base(true), {})).toEqual([]);
    expect(rowsToSave(base(true), { s1: { statusId: 'p' } })).toEqual([]);
    expect(rowsToSave(base(true), { s1: { earlyCheckout: true } })).toEqual([{ studentId: 's1', statusId: 'p', earlyCheckout: true, note: null }]);
  });
  it('counts and marks everyone', () => {
    expect(countByStatus(base(true), {})).toEqual({ p: 1, a: 1 });
    expect(countByStatus(base(true), markAll(base(true), {}, 'p'))).toEqual({ p: 2 });
  });
  it('words the result and knows the date in India', () => {
    expect(saveSummary({ registerId: 'r1', registerCode: 'ATR-000001', created: 2, updated: 1, unchanged: 0, notified: 2 })).toBe('Attendance saved (ATR-000001): 2 marked, 1 changed, 2 parents told of an absence.');
    expect(todayInIndia(new Date('2026-07-01T20:00:00Z'))).toBe('2026-07-02');
    expect(lockWords({ locked: false, locksAt: '2026-07-01T18:29:00Z' })).toBe('Locks at 1 Jul, 23:59');
    expect(lockWords({ locked: true, locksAt: '2026-07-01T18:29:00Z' })).toBe('Locked since 1 Jul, 23:59');
  });
  it('is registered with its permission, path and icon', () => {
    expect(registry.capture_attendance?.permission).toBe('att.capture_attendance.view');
    expect(registry.capture_attendance?.web?.path).toBe('/capture-attendance');
    expect(NAV_ICONS.capture_attendance).toBeDefined();
  });
});

function mount(permissions: string[], over: Partial<CaptureSheet> = {}) {
  const calls: { method: string; path: string; body?: Record<string, unknown> }[] = [];
  const json = (status: number, body?: unknown) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const p = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    calls.push({ method, path: p + url.search, body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined });
    if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (p === '/me/access')
      return json(200, {
        user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: ['att'] }, permissions, scopes: {}, fieldMasks: {},
        workspace: { home: 'x', navigation: [{ screenId: 'capture_attendance', label: 'Capture attendance', order: 49 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    if (p === '/academic-years') return json(200, { items: [{ id: 'y1', name: '2026-27' }], page: { number: 1, size: 200, total: 1 } });
    if (p === '/classes') return json(200, { items: [{ id: 'c5', name: 'Class 5' }], page: { number: 1, size: 200, total: 1 } });
    if (p === '/class-section-mappings') return json(200, { items: [{ classId: 'c5', yearId: 'y1', sectionId: 'sa', sectionName: 'A' }], page: { number: 1, size: 200, total: 1 } });
    if (p === '/capture-attendance' && method === 'PUT') return json(200, { registerId: 'r1', registerCode: 'ATR-000001', created: 2, updated: 0, unchanged: 0, notified: 1 });
    if (p === '/capture-attendance') return json(200, { ...base(false), ...over });
    if (p === '/attendance-settings' && method === 'PUT') return json(200, { cutoffTime: '11:00', lockAfterDays: 2, updatedAt: null });
    if (p === '/attendance-settings') return json(200, { cutoffTime: '23:59', lockAfterDays: 0, updatedAt: null });
    return json(404, {});
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={['/capture-attendance']}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}

async function openSheet() {
  const user = userEvent.setup();
  await screen.findByRole('option', { name: '2026-27' });
  await screen.findByRole('option', { name: 'Class 5' });
  await user.selectOptions(screen.getByLabelText('Academic year'), 'y1');
  await user.selectOptions(screen.getByLabelText('Class'), 'c5');
  await waitFor(() => expect(within(screen.getByLabelText('Section')).getAllByRole('option')).toHaveLength(2));
  await user.selectOptions(screen.getByLabelText('Section'), 'sa');
  await user.clear(screen.getByLabelText('Date'));
  await user.type(screen.getByLabelText('Date'), '2026-07-01');
  await user.click(screen.getByRole('button', { name: 'Show students' }));
  await screen.findByText('Kabir Mehta');
  return user;
}

describe('CaptureAttendancePage', () => {
  it('starts everyone at the default, marks one absent and saves the whole class', async () => {
    const calls = mount(['att.capture_attendance.view', 'att.capture_attendance.create']);
    const user = await openSheet();
    await user.click(within(screen.getByRole('radiogroup', { name: 'Mark for Kabir Mehta' })).getByRole('radio', { name: 'Absent' }));
    await user.click(screen.getByRole('button', { name: 'Save attendance' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true));
    const put = calls.find((c) => c.method === 'PUT');
    expect(put?.body).toMatchObject({ yearId: 'y1', classId: 'c5', sectionId: 'sa', date: '2026-07-01', rows: [{ studentId: 's1', statusId: 'p' }, { studentId: 's2', statusId: 'a' }] });
  });
  it('shows a locked day read-only to someone the server says cannot change it', async () => {
    mount(['att.capture_attendance.view', 'att.capture_attendance.create'], { locked: true, editable: false });
    await openSheet();
    expect(screen.queryByRole('button', { name: 'Save attendance' })).toBeNull();
    expect(screen.getByText('This day is locked. Ask the principal to change it.')).toBeInTheDocument();
    expect(screen.queryByText('When attendance locks')).toBeNull();
  });
  it('lets an editor change when attendance locks', async () => {
    const calls = mount(['att.capture_attendance.view', 'att.capture_attendance.create', 'att.capture_attendance.edit']);
    const user = userEvent.setup();
    await screen.findByText('When attendance locks');
    await waitFor(() => expect(calls.some((c) => c.path === '/attendance-settings')).toBe(true));
    const days = screen.getByLabelText('Days after the day');
    await user.clear(days);
    await user.type(days, '2');
    await user.click(screen.getByRole('button', { name: 'Save lock time' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT' && c.path === '/attendance-settings')?.body).toMatchObject({ cutoffTime: '23:59', lockAfterDays: 2 }));
  });
  it('shows "On approved leave" only on rows the server flags, and the mark stays the teacher\'s', async () => {
    const students = base(false).students.map((x) => ({ ...x, onApprovedLeave: x.studentId === 's2' }));
    mount(['att.capture_attendance.view', 'att.capture_attendance.create'], { students });
    await openSheet();
    const kabir = screen.getByRole('radiogroup', { name: 'Mark for Kabir Mehta' }).closest('tr') as HTMLElement;
    expect(within(kabir).getByText('On approved leave')).toBeInTheDocument();
    expect(screen.getAllByText('On approved leave')).toHaveLength(1);
    expect(within(kabir).getByRole('radio', { name: 'Present' })).toBeEnabled();
  });
  it('lets a view-only role look but not mark or save', async () => {
    mount(['att.capture_attendance.view'], { editable: false });
    await openSheet();
    expect(screen.queryByRole('button', { name: 'Save attendance' })).toBeNull();
    expect(within(screen.getByRole('radiogroup', { name: 'Mark for Asha Rao' })).getByRole('radio', { name: 'Present' })).toBeDisabled();
    expect(screen.getByText('You can look at this attendance but not change it.')).toBeInTheDocument();
  });
});
