import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';

/** Test helper: every permission of one transport resource ("transport_stops"). */
export const allOf = (res: string) => ['view', 'create', 'edit', 'delete'].map((a) => `trn.${res}.${a}`);

const NAV = [
  { screenId: 'home', label: 'Home', order: 1 },
  { screenId: 'transport_stops', label: 'Transport stops', order: 66 },
  { screenId: 'transport_routes', label: 'Transport routes', order: 67 },
  { screenId: 'transport_vehicles', label: 'Transport vehicles', order: 68 },
  { screenId: 'transport_route_stop_mappings', label: 'Route stops', order: 69 },
  { screenId: 'transport_route_vehicle_mappings', label: 'Route vehicles', order: 69 },
];

export interface Call {
  method: string;
  path: string;
  /** The query string, "?routeId=r1&page=1…". */
  query?: string;
  body?: Record<string, unknown>;
}

/** A server answer to send instead of the fake's own, for one request (a 400 overlap, a 409 in use). */
export type Refusal = (call: Call) => { status: number; body: unknown } | undefined;

/**
 * Test helper: mounts the shell against a fake of the transport contract (/me/access and the list, create, replace
 * and delete endpoints of each transport resource). `data` maps an endpoint ("/transport-stops") to its rows. Like the
 * server, a switched-off trn module answers 404 (except /transport-fees, a fee resource). `refuse` can answer a request with
 * an error instead.
 */
export function mountTransport(at: string, permissions: string[], data: Record<string, { id: string }[]>, modules = ['trn'], refuse?: Refusal) {
  const calls: Call[] = [];
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const handle = (input: RequestInfo | URL, init?: RequestInit): Response => {
    const url = new URL(String(input), 'http://x');
    const path = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    calls.push({ method, path, query: url.search, body });
    if (path === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (path === '/me/access')
      return json(200, { user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules }, permissions, scopes: {}, fieldMasks: {}, workspace: { home: 'x', navigation: NAV }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1 });
    const base = Object.keys(data).find((k) => path === k || path.startsWith(`${k}/`));
    // Transport fee rates belong to the fee module and answer whether or not trn is on.
    if (!base || (!modules.includes('trn') && base !== '/transport-fees')) return json(404, { code: 'not_found' });
    const refused = refuse?.({ method, path, query: url.search, body });
    if (refused) return json(refused.status, refused.body);
    const rows = data[base];
    if (method === 'GET' && path !== base) {
      const one = rows.find((r) => path === `${base}/${r.id}`);
      return one ? json(200, one) : json(404, { code: 'not_found' });
    }
    if (method === 'GET') {
      // Like the server, ?status=active leaves out the rows with another status.
      const status = url.searchParams.get('status');
      const shown = status ? rows.filter((r) => !('status' in r) || (r as { status?: string }).status === status) : rows;
      return json(200, { items: shown, page: { number: 1, size: 25, total: shown.length } });
    }
    if (method === 'POST') {
      const r = { ...(body as object), id: `n${rows.length + 1}` };
      rows.push(r);
      return json(201, r);
    }
    if (method === 'PUT') {
      const i = rows.findIndex((r) => path.endsWith(`/${r.id}`));
      rows[i] = { ...rows[i], ...(body as object) } as { id: string };
      return json(200, rows[i]);
    }
    if (method === 'DELETE') {
      rows.splice(rows.findIndex((r) => path.endsWith(`/${r.id}`)), 1);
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
