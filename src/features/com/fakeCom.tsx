import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';

/** Test helper: every permission of one com resource ("circulars"). */
export const allOf = (res: string) => ['view', 'create', 'edit', 'delete'].map((a) => `com.${res}.${a}`);

export const NAV = [
  { screenId: 'home', label: 'Home', order: 1 },
  { screenId: 'circulars', label: 'Circulars', order: 72 },
  { screenId: 'instant_messages', label: 'Instant messages', order: 73 },
  { screenId: 'albums', label: 'Albums', order: 74 },
  { screenId: 'gallery', label: 'Gallery', order: 75 },
];

export const ROLES = [
  { id: 'r1', code: 'teacher', name: 'Teacher' },
  { id: 'r2', code: 'registrar', name: 'Registrar' },
];
export const SECTIONS = [
  { id: 'cs1', className: 'Class 5', sectionName: 'A', yearName: '2026-27' },
  { id: 'cs2', className: 'Class 5', sectionName: 'B', yearName: '2026-27' },
];
export const CLASSES = [
  { id: 'c1', name: 'Class 5' },
  { id: 'c2', name: 'Class 6' },
];

export interface Call {
  method: string;
  path: string;
  query: URLSearchParams;
  body?: Record<string, unknown>;
}

/** What the fake server refuses with: a status and problem code for a write to a path that ends with `suffix`. */
export interface Refusal {
  suffix: string;
  status: number;
  code: string;
  fields?: Record<string, string>;
}

interface Options {
  permissions: string[];
  data: Record<string, { id: string }[]>;
  /** Channels answer: email off by default, like a school without a mail server. */
  channels?: { code: string; label: string; available: boolean }[];
  refuse?: Refusal;
  /** What publishing answers (the row changes to this). */
  published?: Record<string, unknown>;
  /** Extra routes: return a Response to answer, undefined to fall through. */
  extra?: (path: string, method: string, body: Record<string, unknown> | undefined, query: URLSearchParams) => Response | undefined;
  modules?: string[];
  /** Make every request to these paths fail with 500. */
  fail?: string[];
}

export const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/**
 * Test helper: mounts the shell against a fake of the COM contract (backend api/openapi/modules/com-*.yaml): /me/access,
 * list/create/replace/delete of each resource in `data`, `GET {resource}/channels`, `POST {resource}/{id}/publish`,
 * and the /roles and /class-section-mappings lookups. Like the server, a switched-off com module answers 404.
 */
export function mountCom(at: string, o: Options) {
  const calls: Call[] = [];
  const modules = o.modules ?? ['com'];
  const channels = o.channels ?? [
    { code: 'in_app', label: 'In the app', available: true },
    { code: 'email', label: 'Email', available: false },
  ];
  const page = (rows: unknown[]) => json(200, { items: rows, page: { number: 1, size: 25, total: rows.length } });
  const handle = (input: RequestInfo | URL, init?: RequestInit): Response => {
    const url = new URL(String(input), 'http://x');
    const path = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    const body = init?.body && typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : undefined;
    calls.push({ method, path, query: url.searchParams, body });
    if (path === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (path === '/me/access')
      return json(200, { user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules }, permissions: o.permissions, scopes: {}, fieldMasks: {}, workspace: { home: 'x', navigation: NAV }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1 });
    if (o.fail?.includes(path)) return json(500, { code: 'internal', detail: 'Something went wrong.' });
    if (path === '/roles') return page(ROLES);
    if (path === '/class-section-mappings') return page(SECTIONS);
    if (path === '/classes') return page(CLASSES);
    const extra = o.extra?.(path, method, body, url.searchParams);
    if (extra) return extra;
    const base = Object.keys(o.data).find((k) => path === k || path.startsWith(`${k}/`));
    if (!base || !modules.includes('com')) return json(404, { code: 'not_found' });
    if (path === `${base}/channels`) return json(200, { items: channels });
    if (method !== 'GET' && o.refuse && path.endsWith(o.refuse.suffix)) {
      const r = o.refuse;
      return json(r.status, { code: r.code, detail: 'Refused.', errors: Object.entries(r.fields ?? {}).map(([field, message]) => ({ field, message })) });
    }
    const rows = o.data[base];
    const id = path.slice(base.length + 1).split('/')[0];
    if (method === 'GET') return page(rows);
    if (method === 'POST' && path.endsWith('/publish')) {
      const i = rows.findIndex((r) => r.id === id);
      rows[i] = { ...rows[i], ...(o.published ?? { status: 'sent', reachedCount: 12 }) };
      return json(200, rows[i]);
    }
    if (method === 'POST') {
      const r = { classNames: [], photoCount: 0, liveOn: null, code: 'ALB-000099', ...(body as Record<string, unknown>), id: `n${rows.length + 1}`, status: 'draft', reachedCount: 0, sentAt: null };
      rows.push(r);
      return json(201, r);
    }
    if (method === 'PUT') {
      const i = rows.findIndex((r) => r.id === id);
      rows[i] = { ...rows[i], classNames: [], ...(body as Record<string, unknown>) } as { id: string };
      return json(200, rows[i]);
    }
    if (method === 'DELETE') {
      removeRow(rows, id);
      return new Response(null, { status: 204 });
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

function removeRow(rows: { id: string }[], id: string) {
  const i = rows.findIndex((r) => r.id === id);
  if (i >= 0) rows.splice(i, 1);
}
