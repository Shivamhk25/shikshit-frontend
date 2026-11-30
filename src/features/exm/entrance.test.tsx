import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';

const perms = (r: string, actions = ['view', 'create', 'edit', 'delete']) => actions.map((a) => `exm.${r}.${a}`);
const page = (items: unknown[]) => ({ items, page: { number: 1, size: 25, total: items.length } });

const exams = [
  { id: 'ee1', code: 'EEX-000001', yearId: 'y2', yearName: '2027-28', title: 'Class 6 admission test', examDate: '2027-02-14', examCentre: 'Hall 2', startTime: '10:00', endTime: '11:30', maxMarks: 100, passingMarks: 40, instructions: null, classCount: 1 },
  { id: 'ee2', code: 'EEX-000002', yearId: 'y2', yearName: '2027-28', title: 'Class 9 scholarship test', examDate: '2027-02-21', examCentre: null, startTime: '09:00', endTime: '10:00', maxMarks: 50, passingMarks: 20, instructions: null, classCount: 0 },
];
const mappings = [
  { id: 'm1', entranceExamId: 'ee1', entranceExamCode: 'EEX-000001', entranceExamTitle: 'Class 6 admission test', yearId: 'y2', yearName: '2027-28', classId: 'c6', classCode: 'VI', className: 'Class 6', minAgeMonths: 42, maxAgeMonths: 53, ageOnDate: '2027-03-31' },
  { id: 'm2', entranceExamId: 'ee2', entranceExamCode: 'EEX-000002', entranceExamTitle: 'Class 9 scholarship test', yearId: 'y2', yearName: '2027-28', classId: 'c9', classCode: 'IX', className: 'Class 9', minAgeMonths: null, maxAgeMonths: null, ageOnDate: null },
];
const options: Record<string, unknown[]> = {
  '/academic-years': [{ id: 'y1', name: '2026-27' }, { id: 'y2', name: '2027-28' }],
  '/classes': [{ id: 'c6', name: 'Class 6' }, { id: 'c7', name: 'Class 7' }],
};

/** A fake of the contract: session, /me/access with the given permissions, and the entrance exam lists. Records every call. */
function mount(permissions: string[], at: string, opts: { refuse?: { field: string; message: string }; noMappings?: boolean; failList?: boolean } = {}) {
  const calls: { method: string; path: string; body?: Record<string, unknown> }[] = [];
  const json = (status: number, body: unknown, h: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...h } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const path = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    calls.push({ method, path: path + url.search, body });
    if (path === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (path === '/me/access') {
      return json(200, {
        user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: ['exm', 'aca'] }, permissions, scopes: {}, fieldMasks: {},
        workspace: { home: 'x', navigation: [{ screenId: 'home', label: 'Home', order: 1 }, { screenId: 'entrance_exams', label: 'Entrance exams', order: 2 }] },
        mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      }, { 'X-Access-Version': '1' });
    }
    if (opts.failList && (path === '/entrance-exams' || path === '/entrance-exam-mappings')) return json(500, { code: 'internal', detail: 'Something went wrong.' });
    if (method === 'POST' && opts.refuse) return json(400, { errors: [opts.refuse] });
    if (method === 'POST') return json(201, { id: 'new', ...body });
    if (path === '/entrance-exams') return json(200, page(exams));
    if (path === '/entrance-exam-mappings' && opts.noMappings) return json(200, page([]));
    if (path === '/entrance-exam-mappings') return json(200, page(mappings.filter((m) => !url.searchParams.get('entranceExamId') || m.entranceExamId === url.searchParams.get('entranceExamId'))));
    if (options[path]) return json(200, page(options[path]!));
    return json(200, page([]));
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={[at]}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}
const posted = (calls: ReturnType<typeof mount>) => calls.find((c) => c.method === 'POST' && !c.path.startsWith('/auth'));
const put = (calls: ReturnType<typeof mount>) => calls.find((c) => c.method === 'PUT');

/** Types an age into the Years and Months boxes of the "Youngest age" or "Oldest age" group. */
async function typeAge(sheet: HTMLElement, group: string, years: string, months: string) {
  const g = within(within(sheet).getByRole('group', { name: group }));
  if (years) await userEvent.type(g.getByLabelText('Years'), years);
  if (months) await userEvent.type(g.getByLabelText('Months'), months);
}
async function openAddMapping(at = '/entrance-exam-mapping?entranceExamId=ee1', opts: Parameters<typeof mount>[2] = {}) {
  const calls = mount(perms('entrance_exam_mapping'), at, opts);
  await userEvent.click(await screen.findByRole('button', { name: 'Add class mapping' }));
  const sheet = await screen.findByRole('dialog', { name: 'Add class mapping' });
  await waitFor(() => expect(within(sheet).getByLabelText('Entrance exam *')).toHaveValue('ee1'));
  await userEvent.selectOptions(within(sheet).getByLabelText('Class *'), await within(sheet).findByRole('option', { name: 'Class 7' }));
  return { calls, sheet };
}

async function fillExam(sheet: HTMLElement) {
  await userEvent.type(within(sheet).getByLabelText('Title *'), 'Class 7 admission test');
  await userEvent.selectOptions(within(sheet).getByLabelText('Academic year *'), await within(sheet).findByRole('option', { name: '2027-28' }));
  await userEvent.type(within(sheet).getByLabelText('Date *'), '2027-03-01');
  await userEvent.type(within(sheet).getByLabelText('Starts at *'), '10:00');
  await userEvent.type(within(sheet).getByLabelText('Ends at *'), '09:00');
  await userEvent.type(within(sheet).getByLabelText('Maximum marks *'), '100');
  await userEvent.type(within(sheet).getByLabelText('Passing marks *'), '35');
}

describe('entrance exams', () => {
  it('a view-only user sees the exams but no add, edit or delete, and no Classes link without the mapping permission', async () => {
    mount(perms('entrance_exams', ['view']), '/entrance-exams');
    expect(await screen.findByText('Class 6 admission test')).toBeInTheDocument();
    expect(screen.getByText('14 Feb 2027, 10:00–11:30')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add entrance exam' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Classes/ })).not.toBeInTheDocument();
  });

  it('the list is not available without the view permission, and is not fetched', async () => {
    const calls = mount(perms('entrance_exam_mapping'), '/entrance-exams');
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
    expect(calls.some((c) => c.path.startsWith('/entrance-exams'))).toBe(false);
  });

  it('adds an exam with times and sends blank optional text as null', async () => {
    const calls = mount(perms('entrance_exams'), '/entrance-exams');
    await userEvent.click(await screen.findByRole('button', { name: 'Add entrance exam' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add entrance exam' });
    expect(within(sheet).getByLabelText('Starts at *')).toHaveAttribute('type', 'time');
    await fillExam(sheet);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(posted(calls)).toBeDefined());
    expect(posted(calls)).toMatchObject({
      path: '/entrance-exams',
      body: { title: 'Class 7 admission test', yearId: 'y2', examDate: '2027-03-01', startTime: '10:00', endTime: '09:00', examCentre: null, maxMarks: 100, passingMarks: 35, instructions: null },
    });
  });

  it('shows the server’s reason under the field and keeps the form open', async () => {
    mount(perms('entrance_exams'), '/entrance-exams', { refuse: { field: 'endTime', message: 'The end time must be after the start time.' } });
    await userEvent.click(await screen.findByRole('button', { name: 'Add entrance exam' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add entrance exam' });
    await fillExam(sheet);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText('The end time must be after the start time.')).toBeInTheDocument();
    expect(within(sheet).getByLabelText('Ends at *')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('dialog', { name: 'Add entrance exam' })).toBeInTheDocument();
  });
});

describe('entrance exam mapping', () => {
  it('opens from an exam’s Classes link, filtered to that exam, and adds a class to it', async () => {
    const calls = mount([...perms('entrance_exams', ['view']), ...perms('entrance_exam_mapping')], '/entrance-exams');
    const link = await screen.findByRole('link', { name: 'Classes Class 6 admission test (EEX-000001)' });
    expect(link).toHaveAttribute('href', '/entrance-exam-mapping?entranceExamId=ee1');
    await userEvent.click(link);
    expect(await screen.findByText('Class 6', { selector: 'td' })).toBeInTheDocument();
    expect(calls.some((c) => c.path.startsWith('/entrance-exam-mappings?') && c.path.includes('entranceExamId=ee1') && c.path.includes('sort=className'))).toBe(true);

    await userEvent.click(screen.getByRole('button', { name: 'Add class mapping' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add class mapping' });
    await waitFor(() => expect(within(sheet).getByLabelText('Entrance exam *')).toHaveValue('ee1'));
    expect(within(sheet).getByRole('option', { name: 'Class 6 admission test (EEX-000001)' })).toBeInTheDocument();
    await userEvent.selectOptions(within(sheet).getByLabelText('Class *'), await within(sheet).findByRole('option', { name: 'Class 7' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(posted(calls)).toBeDefined());
    expect(posted(calls)).toMatchObject({ path: '/entrance-exam-mappings', body: { entranceExamId: 'ee1', classId: 'c7', minAgeMonths: null, maxAgeMonths: null, ageOnDate: null } });
  });

  it('shows a duplicate class refusal under the class', async () => {
    mount(perms('entrance_exam_mapping'), '/entrance-exam-mapping?entranceExamId=ee1', { refuse: { field: 'classId', message: 'This class is already mapped to this entrance exam.' } });
    await userEvent.click(await screen.findByRole('button', { name: 'Add class mapping' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add class mapping' });
    await waitFor(() => expect(within(sheet).getByLabelText('Entrance exam *')).toHaveValue('ee1'));
    await userEvent.selectOptions(within(sheet).getByLabelText('Class *'), await within(sheet).findByRole('option', { name: 'Class 6' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText('This class is already mapped to this entrance exam.')).toBeInTheDocument();
  });

  it('shows each class’s age band in the list', async () => {
    mount(perms('entrance_exam_mapping', ['view']), '/entrance-exam-mapping');
    expect(await screen.findByRole('columnheader', { name: 'Age' })).toBeInTheDocument();
    expect(screen.getByText('3 y 6 m – 4 y 5 m on 31 Mar 2027')).toBeInTheDocument();
    expect(screen.getByText('Any age')).toBeInTheDocument();
  });

  it('sends the youngest and oldest age as whole months with the date', async () => {
    const { calls, sheet } = await openAddMapping();
    expect(within(sheet).getByText('Age is counted in completed months on this date. Needed when an age is given.')).toBeInTheDocument();
    await typeAge(sheet, 'Youngest age', '3', '6');
    await typeAge(sheet, 'Oldest age', '4', '5');
    await userEvent.type(within(sheet).getByLabelText('Age on'), '2027-03-31');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(posted(calls)).toBeDefined());
    expect(posted(calls)?.body).toEqual({ entranceExamId: 'ee1', classId: 'c7', minAgeMonths: 42, maxAgeMonths: 53, ageOnDate: '2027-03-31' });
  });

  it('does not send an age whose months are above 11, and says why under that age', async () => {
    const { calls, sheet } = await openAddMapping();
    await typeAge(sheet, 'Oldest age', '4', '12');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    const oldest = within(sheet).getByRole('group', { name: 'Oldest age' });
    expect(await within(oldest).findByText('Months must be from 0 to 11.')).toBeInTheDocument();
    expect(within(oldest).getByLabelText('Months')).toHaveAttribute('aria-invalid', 'true');
    expect(posted(calls)).toBeUndefined();
  });

  it.each([
    ['ageOnDate', 'Give the date the age is measured on.'],
    ['maxAgeMonths', 'The oldest age must not be below the youngest age.'],
    ['minAgeMonths', 'An age must be between 0 and 360 months.'],
  ])('shows the server’s %s refusal on that field', async (field, message) => {
    const { sheet } = await openAddMapping(undefined, { refuse: { field, message } });
    await typeAge(sheet, 'Youngest age', '3', '6');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText(message)).toBeInTheDocument();
    if (field === 'ageOnDate') expect(within(sheet).getByLabelText('Age on')).toHaveAttribute('aria-invalid', 'true');
    else {
      const g = within(within(sheet).getByRole('group', { name: field === 'minAgeMonths' ? 'Youngest age' : 'Oldest age' }));
      expect(g.getByText(message)).toBeInTheDocument();
      expect(g.getByLabelText('Years')).toHaveAttribute('aria-invalid', 'true');
    }
  });

  it('editing shows the stored age as years and months and always sends all three age fields', async () => {
    const calls = mount(perms('entrance_exam_mapping'), '/entrance-exam-mapping');
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Class 6 for Class 6 admission test' }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit class mapping' });
    const youngest = within(within(sheet).getByRole('group', { name: 'Youngest age' }));
    expect(youngest.getByLabelText('Years')).toHaveValue(3);
    expect(youngest.getByLabelText('Months')).toHaveValue(6);
    // Clearing every age and the date means any age again: the server is told so with nulls.
    await userEvent.clear(youngest.getByLabelText('Years'));
    await userEvent.clear(youngest.getByLabelText('Months'));
    const oldest = within(within(sheet).getByRole('group', { name: 'Oldest age' }));
    await userEvent.clear(oldest.getByLabelText('Years'));
    await userEvent.clear(oldest.getByLabelText('Months'));
    await userEvent.clear(within(sheet).getByLabelText('Age on'));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(put(calls)).toBeDefined());
    expect(put(calls)).toMatchObject({ path: '/entrance-exam-mappings/m1', body: { entranceExamId: 'ee1', classId: 'c6', minAgeMonths: null, maxAgeMonths: null, ageOnDate: null } });
  });

  it('a Teacher (view only on entrance exams and the mapping) sees both screens with no add, edit or delete', async () => {
    mount([...perms('entrance_exams', ['view']), ...perms('entrance_exam_mapping', ['view'])], '/entrance-exams');
    expect(await screen.findByText('Class 6 admission test')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add entrance exam' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Edit|Delete)/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Classes Class 6 admission test (EEX-000001)' }));
    expect(await screen.findByText('3 y 6 m – 4 y 5 m on 31 Mar 2027')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add class mapping' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Edit|Delete)/ })).not.toBeInTheDocument();
  });

  it('a view-only user sees the mapping but cannot add or change it', async () => {
    mount(perms('entrance_exam_mapping', ['view']), '/entrance-exam-mapping');
    expect(await screen.findByText('Class 6', { selector: 'td' })).toBeInTheDocument();
    expect(screen.getByText('2 class mappings')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add class mapping' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument();
  });

  it('is not available without the mapping view permission, even with the exam permissions', async () => {
    const calls = mount(perms('entrance_exams'), '/entrance-exam-mapping?entranceExamId=ee1');
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
    expect(calls.some((c) => c.path.startsWith('/entrance-exam-mappings'))).toBe(false);
  });

  it('says plainly when an exam has no classes yet, and offers to add one', async () => {
    mount(perms('entrance_exam_mapping'), '/entrance-exam-mapping', { noMappings: true });
    expect(await screen.findByText(/No class mappings yet\./)).toHaveTextContent('Use “Add class mapping” to create the first one.');
  });

  it('shows an error with a retry when the list cannot be loaded', async () => {
    mount(perms('entrance_exams'), '/entrance-exams', { failList: true });
    expect(await screen.findByRole('button', { name: /try again/i })).toBeInTheDocument();
  });
});

describe('founder answer A-30 (d): half marks on entrance exams', () => {
  it('sends half passing marks as a number', async () => {
    const calls = mount(perms('entrance_exams'), '/entrance-exams');
    await userEvent.click(await screen.findByRole('button', { name: 'Add entrance exam' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add entrance exam' });
    await fillExam(sheet);
    await userEvent.clear(within(sheet).getByLabelText('Passing marks *'));
    await userEvent.type(within(sheet).getByLabelText('Passing marks *'), '32.5');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(posted(calls)).toBeDefined());
    expect(posted(calls)?.body).toMatchObject({ maxMarks: 100, passingMarks: 32.5 });
  });

  it('shows a refusal of more than two decimals under the passing marks', async () => {
    mount(perms('entrance_exams'), '/entrance-exams', { refuse: { field: 'passingMarks', message: 'Passing marks can have at most two decimals, for example 32.5.' } });
    await userEvent.click(await screen.findByRole('button', { name: 'Add entrance exam' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add entrance exam' });
    await fillExam(sheet);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText('Passing marks can have at most two decimals, for example 32.5.')).toBeInTheDocument();
    expect(within(sheet).getByLabelText('Passing marks *')).toHaveAttribute('aria-invalid', 'true');
  });
});
