import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';

/** Test helper: every permission of one duty resource ("duty_types"). */
export const allOf = (res: string) => ['view', 'create', 'edit', 'delete'].map((a) => `aca.${res}.${a}`);

const NAV = [
  { screenId: 'home', label: 'Home', order: 1 },
  { screenId: 'duty_types', label: 'Duty types', order: 34 },
  { screenId: 'duty_rosters', label: 'Duty rosters', order: 34 },
  { screenId: 'duty_assignments', label: 'Duty assignments', order: 34 },
];

/** The colleagues lookup (backend iam-colleagues.yaml): a name and a role label, never contact details. */
const COLLEAGUES = [
  { id: 'u2', displayName: 'Ravi Nair', label: 'Teacher' },
  { id: 'u5', displayName: 'Kavita Rao', label: 'Teacher, Head of Department' },
  { id: 'u6', displayName: 'Priya Sharma', label: 'Registrar' },
];

export interface Call {
  method: string;
  path: string;
  query: URLSearchParams;
  body?: Record<string, unknown>;
}

/**
 * A write the fake server refuses with field errors, like the real 400: `{ endpoint: '/duty-rosters', fields: { staffUserIds: 'message' } }`.
 */
export interface Refusal {
  endpoint: string;
  fields: Record<string, string>;
}

/**
 * Test helper: mounts the shell against a fake of the duty contract (backend api/openapi/modules/aca-duty*.yaml):
 * /me/access, the list, create and replace endpoints of each duty resource, and GET /colleagues with its `q` search.
 * `data` maps an endpoint ("/duty-types") to its rows. Like the server, a switched-off aca module answers 404.
 */
export function mountDuty(at: string, permissions: string[], data: Record<string, { id: string }[]>, modules = ['aca'], refuse?: Refusal) {
  const calls: Call[] = [];
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const page = (rows: unknown[]) => json(200, { items: rows, page: { number: 1, size: 25, total: rows.length } });
  const handle = (input: RequestInfo | URL, init?: RequestInit): Response => {
    const url = new URL(String(input), 'http://x');
    const path = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    calls.push({ method, path, query: url.searchParams, body });
    if (path === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (path === '/me/access')
      return json(200, { user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules }, permissions, scopes: {}, fieldMasks: {}, workspace: { home: 'x', navigation: NAV }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1 });
    if (path === '/colleagues') {
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      return page(COLLEAGUES.filter((c) => c.displayName.toLowerCase().includes(q)));
    }
    const base = Object.keys(data).find((k) => path === k || path.startsWith(`${k}/`));
    if (!base || !modules.includes('aca')) return json(404, { code: 'not_found' });
    const rows = data[base];
    if (method !== 'GET' && refuse && refuse.endpoint === base) return json(400, { code: 'validation_failed', detail: 'Check the form.', errors: Object.entries(refuse.fields).map(([field, message]) => ({ field, message })) });
    // Like the server: a roster's `staffUserIds` come back as `staff` with 1-based positions; list filters narrow the rows.
    const withStaff = (b: Record<string, unknown>) => (base === '/duty-rosters' ? { ...b, staff: ((b.staffUserIds as string[] | undefined) ?? []).map((id, i) => ({ userId: id, name: COLLEAGUES.find((c) => c.id === id)?.displayName ?? id, position: i + 1 })) } : b);
    if (method === 'GET') {
      const rosterId = url.searchParams.get('rosterId');
      return page(rosterId ? rows.filter((r) => (r as { rosterId?: string }).rosterId === rosterId) : rows);
    }
    if (method === 'POST') {
      const r = { ...withStaff(body as Record<string, unknown>), id: `n${rows.length + 1}` };
      rows.push(r);
      return json(201, r);
    }
    if (method === 'PUT') {
      const i = rows.findIndex((r) => path.endsWith(`/${r.id}`));
      rows[i] = { ...rows[i], ...withStaff(body as Record<string, unknown>) } as { id: string };
      return json(200, rows[i]);
    }
    return json(404, {});
  };
  const fetchFn = ((input: RequestInfo | URL, init?: RequestInit) => Promise.resolve(handle(input, init))) as typeof fetch;
  render(
    <MemoryRouter initialEntries={[at]}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return { calls };
}
