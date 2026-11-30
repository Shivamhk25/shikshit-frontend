import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';

const perms = (r: string, actions = ['view', 'create', 'edit', 'delete']) => actions.map((a) => `exm.${r}.${a}`);
const page = (items: unknown[]) => ({ items, page: { number: 1, size: 25, total: items.length } });

const scales = [
  { id: 'gs1', code: 'N9', name: 'Nine-point', description: null, bandCount: 1, status: 'active' },
  { id: 'gs2', code: 'P', name: 'Primary', description: null, bandCount: 0, status: 'active' },
  { id: 'gs3', code: 'OLD', name: 'Old scale', description: null, bandCount: 0, status: 'inactive' },
];
const types = [
  { id: 'et1', code: 'UT', name: 'Unit test', weightage: 1000, gradeScaleId: 'gs1', gradeScaleCode: 'N9', gradeScaleName: 'Nine-point', description: null, status: 'active' },
  { id: 'et2', code: 'HY', name: 'Half-yearly', weightage: 3000, gradeScaleId: 'gs3', gradeScaleCode: 'OLD', gradeScaleName: 'Old scale', description: null, status: 'active' },
];
const exam = (id: string, title: string, o: Record<string, unknown>) => ({
  id, title, examinationTypeId: 'et1', examinationTypeCode: 'UT', examinationTypeName: 'Unit test', termId: 't1', termTitle: 'Term 1', yearId: 'y1', yearName: '2026-27', classId: 'c5', className: 'Class 5',
  sectionId: 'sa', sectionName: 'A', subjectId: 's1', subjectName: 'Mathematics', teacherId: null, teacherName: null, examDate: '2026-12-04', startTime: null, endTime: null, maxMarks: 25, passingMarks: 9,
  gradeScaleId: null, gradeScaleCode: null, gradeScaleName: null, effectiveGradeScaleId: 'gs1', effectiveGradeScaleCode: 'N9', effectiveGradeScaleName: 'Nine-point', ...o,
});
const exams = [exam('x1', 'Maths UT1', {}), exam('x2', 'English UT1', { passingMarks: 32.5, maxMarks: 80, gradeScaleId: 'gs2', gradeScaleName: 'Primary', effectiveGradeScaleId: 'gs2', effectiveGradeScaleName: 'Primary' })];
const bands = [{ id: 'b1', scaleId: 'gs1', scaleName: 'Nine-point', grade: 'A1', minPercent: 9100, maxPercent: 10000, gradePoint: 10, color: null, remarks: 'Outstanding' }];
const options: Record<string, unknown[]> = {
  '/academic-terms': [{ id: 't1', title: 'Term 1', yearName: '2026-27' }, { id: 't2', title: 'Term 1', yearName: '2027-28' }],
  '/classes': [{ id: 'c5', name: 'Class 5' }],
  '/sections': [{ id: 'sa', name: 'A' }],
  '/subjects': [{ id: 's1', name: 'Mathematics' }],
};

/** A fake of the contract: session, /me/access with the given permissions, and the EXM lists. Records every call. */
function mount(permissions: string[], at: string, opts: { refuse?: { field: string; code: string; message: string }[]; withExams?: boolean } = {}) {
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
        workspace: { home: 'x', navigation: [{ screenId: 'home', label: 'Home', order: 1 }, { screenId: 'grade_scales', label: 'Grade scales', order: 2 }] },
        mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      }, { 'X-Access-Version': '1' });
    }
    if ((method === 'POST' || method === 'PUT') && opts.refuse) return json(400, { code: 'validation_failed', detail: 'Check the highlighted fields.', errors: opts.refuse });
    if (method === 'POST' && path !== '/auth/refresh') return json(201, { id: 'new', ...body });
    if (method === 'DELETE' && path === '/grade-scales/gs1') return json(409, { code: 'in_use', detail: 'Examination types or examinations use this grade scale. Choose another scale for them or make this one inactive.' });
    if (path === '/grade-scales') return json(200, page(scales.filter((x) => !url.searchParams.get('status') || x.status === url.searchParams.get('status'))));
    if (path === '/examination-types') return json(200, page(types));
    if (path === '/grade-scale-bands') return json(200, page(bands.filter((b) => !url.searchParams.get('scaleId') || b.scaleId === url.searchParams.get('scaleId'))));
    if (path === '/examinations') return json(200, page(opts.withExams ? exams : []));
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

describe('grade scales and their bands', () => {
  it('a view-only user sees scales and a Bands link, but no add, edit or delete', async () => {
    mount(perms('grade_scales', ['view']), '/grade-scales');
    expect(await screen.findByText('Nine-point')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bands Nine-point' })).toHaveAttribute('href', '/grade-scales/bands?scaleId=gs1');
    expect(screen.queryByRole('button', { name: 'Add grade scale' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument();
  });

  it('the bands list is not available without the grade scale view permission', async () => {
    const calls = mount(perms('examinations'), '/grade-scales/bands?scaleId=gs1');
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
    expect(calls.some((c) => c.path.startsWith('/grade-scale-bands'))).toBe(false);
  });

  it('a view-only user cannot add or change bands', async () => {
    mount(perms('grade_scales', ['view']), '/grade-scales/bands?scaleId=gs1');
    expect(await screen.findByText('Outstanding')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add band' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
  });

  it('opens the bands of one scale, adds a band to that scale and sends percent as basis points', async () => {
    const calls = mount(perms('grade_scales'), '/grade-scales');
    await userEvent.click(await screen.findByRole('link', { name: 'Bands Nine-point' }));
    expect(await screen.findByText('Outstanding')).toBeInTheDocument();
    expect(screen.getByText('91%')).toBeInTheDocument();
    // A fresh page: the bands' own sort and the scale filter, not the scales list's sort.
    expect(calls.some((c) => c.path.startsWith('/grade-scale-bands?') && c.path.includes('scaleId=gs1') && c.path.includes('sort=-minPercent'))).toBe(true);
    expect(calls.some((c) => c.path.startsWith('/grade-scale-bands?') && c.path.includes('sort=name'))).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: 'Add band' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add band' });
    await waitFor(() => expect(within(sheet).getByLabelText('Grade scale *')).toHaveValue('gs1'));
    await userEvent.type(within(sheet).getByLabelText('Grade *'), 'A2');
    await userEvent.type(within(sheet).getByLabelText('From (%) *'), '81');
    await userEvent.type(within(sheet).getByLabelText('To (%) *'), '90.5');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && !c.path.startsWith('/auth'))).toBe(true));
    expect(calls.find((c) => c.method === 'POST' && !c.path.startsWith('/auth'))).toMatchObject({ path: '/grade-scale-bands', body: { scaleId: 'gs1', grade: 'A2', minPercent: 8100, maxPercent: 9050, gradePoint: null } });
  });
});

describe('examinations', () => {
  it('a user without create rights sees no Add button', async () => {
    mount(perms('examinations', ['view']), '/examinations');
    expect(await screen.findByText(/No examinations yet/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add examination' })).not.toBeInTheDocument();
  });

  it('offers terms with their year, takes times, and sends the picks', async () => {
    const calls = mount(perms('examinations'), '/examinations');
    await userEvent.click(await screen.findByRole('button', { name: 'Add examination' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add examination' });
    const term = within(sheet).getByLabelText('Term *');
    await within(term).findByRole('option', { name: 'Term 1 (2027-28)' });
    await userEvent.type(within(sheet).getByLabelText('Title *'), 'Maths UT1');
    await userEvent.selectOptions(within(sheet).getByLabelText('Examination type *'), await within(sheet).findByRole('option', { name: 'Unit test (UT)' }));
    await userEvent.selectOptions(term, 't2');
    await userEvent.selectOptions(within(sheet).getByLabelText('Class *'), await within(sheet).findByRole('option', { name: 'Class 5' }));
    await userEvent.selectOptions(within(sheet).getByLabelText('Section *'), await within(sheet).findByRole('option', { name: 'A' }));
    await userEvent.selectOptions(within(sheet).getByLabelText('Subject *'), await within(sheet).findByRole('option', { name: 'Mathematics' }));
    await userEvent.type(within(sheet).getByLabelText('Date *'), '2026-12-04');
    const start = within(sheet).getByLabelText('Starts at');
    expect(start).toHaveAttribute('type', 'time');
    await userEvent.type(start, '09:30');
    await userEvent.type(within(sheet).getByLabelText('Maximum marks *'), '25');
    await userEvent.type(within(sheet).getByLabelText('Passing marks *'), '9');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && !c.path.startsWith('/auth'))).toBe(true));
    expect(calls.find((c) => c.method === 'POST' && !c.path.startsWith('/auth'))).toMatchObject({
      path: '/examinations',
      body: { title: 'Maths UT1', examinationTypeId: 'et1', termId: 't2', classId: 'c5', sectionId: 'sa', subjectId: 's1', teacherId: null, examDate: '2026-12-04', startTime: '09:30', endTime: null, maxMarks: 25, passingMarks: 9 },
    });
  });
});

const sent = (calls: ReturnType<typeof mount>, method: string) => calls.find((c) => c.method === method && !c.path.startsWith('/auth'));
// The Teacher after founder answer A-30 (a): view only on examination types and grade scales, examinations as before.
const teacher = [...perms('examination_types', ['view']), ...perms('grade_scales', ['view']), ...perms('examinations')];

describe('founder answer A-30', () => {
  it('(a) a Teacher sees examination types but cannot add, edit or delete them', async () => {
    mount(teacher, '/examination-types');
    expect(await screen.findByText('Half-yearly')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add examination type' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument();
  });

  it('(a) a Teacher sees grade scales and their bands but cannot add, edit or delete them', async () => {
    mount(teacher, '/grade-scales');
    expect(await screen.findByText('Nine-point')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bands Nine-point' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add grade scale' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument();
  });

  it('(a) a Teacher still adds examinations', async () => {
    mount(teacher, '/examinations');
    expect(await screen.findByRole('button', { name: 'Add examination' })).toBeInTheDocument();
  });

  it('(e) the type list names its scale; the picker offers active scales only and sends the pick', async () => {
    const calls = mount(perms('examination_types'), '/examination-types');
    expect(await screen.findByText('Nine-point')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add examination type' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add examination type' });
    const picker = within(sheet).getByLabelText('Grade scale');
    await within(picker).findByRole('option', { name: 'Primary (P)' });
    expect(within(picker).queryByRole('option', { name: /Old scale/ })).not.toBeInTheDocument();
    expect(calls.some((c) => c.path.startsWith('/grade-scales?') && c.path.includes('status=active'))).toBe(true);
    await userEvent.type(within(sheet).getByLabelText('Code *'), 'AN');
    await userEvent.type(within(sheet).getByLabelText('Name *'), 'Annual');
    await userEvent.type(within(sheet).getByLabelText('Weightage (%) *'), '60');
    await userEvent.selectOptions(picker, 'gs2');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent(calls, 'POST')).toBeDefined());
    expect(sent(calls, 'POST')).toMatchObject({ path: '/examination-types', body: { code: 'AN', weightage: 6000, gradeScaleId: 'gs2' } });
  });

  it('(e) editing a type that keeps a scale made inactive shows that scale, not another', async () => {
    const calls = mount(perms('examination_types'), '/examination-types');
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Half-yearly' }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit examination type' });
    const picker = within(sheet).getByLabelText('Grade scale');
    await within(picker).findByRole('option', { name: 'Primary (P)' });
    expect(picker).toHaveValue('gs3');
    expect(within(picker).getByRole('option', { name: 'Old scale' })).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent(calls, 'PUT')).toBeDefined());
    expect(sent(calls, 'PUT')?.body).toMatchObject({ gradeScaleId: 'gs3' });
  });

  it('(e) examinations show the scale that applies, marking one taken from the type', async () => {
    mount(perms('examinations'), '/examinations', { withExams: true });
    expect(await screen.findByText('Nine-point (from type)')).toBeInTheDocument();
    expect(screen.getByText('Primary')).toBeInTheDocument();
    expect(screen.getByText('32.5 / 80')).toBeInTheDocument();
  });

  it('(d, e) an examination is saved with half passing marks and its own scale', async () => {
    const calls = mount(perms('examinations'), '/examinations', { withExams: true });
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Maths UT1 (Class 5 A, Mathematics)' }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit examination' });
    const passing = within(sheet).getByLabelText('Passing marks *');
    expect(passing).toHaveAttribute('step', '0.01');
    await userEvent.clear(passing);
    await userEvent.type(passing, '12.5');
    await userEvent.selectOptions(within(sheet).getByLabelText('Grade scale'), await within(sheet).findByRole('option', { name: 'Primary (P)' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent(calls, 'PUT')).toBeDefined());
    expect(sent(calls, 'PUT')).toMatchObject({ path: '/examinations/x1', body: { passingMarks: 12.5, maxMarks: 25, gradeScaleId: 'gs2' } });
  });

  it('(d, e, f) shows the teacher, passing marks and grade scale refusals under their fields', async () => {
    const refuse = [
      { field: 'teacherId', code: 'not_assigned', message: 'This teacher is not assigned to this class section. Assign them under Class assignments first.' },
      { field: 'passingMarks', code: 'too_precise', message: 'Passing marks can have at most two decimals, for example 32.5.' },
      { field: 'gradeScaleId', code: 'inactive', message: 'This grade scale is inactive. Choose an active one.' },
    ];
    mount(perms('examinations'), '/examinations', { withExams: true, refuse });
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Maths UT1 (Class 5 A, Mathematics)' }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit examination' });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    for (const r of refuse) expect(await within(sheet).findByText(r.message)).toBeInTheDocument();
    expect(within(sheet).getByLabelText('Passing marks *')).toHaveAttribute('aria-invalid', 'true');
    expect(within(sheet).getByLabelText('Grade scale')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('dialog', { name: 'Edit examination' })).toBeInTheDocument();
  });

  it('(e) deleting a grade scale in use shows why it was refused, and keeps the scale', async () => {
    mount(perms('grade_scales'), '/grade-scales');
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Nine-point' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete grade scale?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Examination types or examinations use this grade scale.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Nine-point')).toBeInTheDocument();
    // another row's question starts clean
    await userEvent.click(screen.getByRole('button', { name: 'Delete Primary' }));
    const next = await screen.findByRole('alertdialog', { name: 'Delete grade scale?' });
    expect(within(next).queryByRole('alert')).not.toBeInTheDocument();
  });
});
