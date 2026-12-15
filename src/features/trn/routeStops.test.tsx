import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../crud/client';
import { blankValues } from '../../crud/descriptor';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { formatStopDistance, kmToMetres, metresToKm, stopDistanceProblem } from './distance';
import { allOf, mountTransport } from './fakeTransport';
import { routeStopsDescriptor as d, timeSpan, type RouteStop } from './routeStops';
import type { TransportRoute } from './transportRoutes';

const route: TransportRoute = { id: 'r1', code: 'R-01', name: 'East Delhi loop', runs: 'both', origin: 'Laxmi Nagar', destination: 'School', distanceMeters: 12500, estimatedMinutes: 45, description: null, status: 'active' };
const stop: RouteStop = {
  id: 'm1', routeId: 'r1', routeCode: 'R-01', routeName: 'East Delhi loop', stopId: 's1', stopCode: 'ST-01', stopName: 'Laxmi Nagar Chowk',
  stopNumber: 1, stopType: 'both', pickupArrival: '07:10', pickupDeparture: '07:12', dropArrival: '14:20', dropDeparture: null,
  distanceFromPreviousMeters: 350, remarks: null, status: 'active',
};
const data = () => ({ '/transport-routes': [{ ...route }], '/transport-route-stop-mappings': [{ ...stop }] });
const perms = [...allOf('transport_route_stop_mappings'), 'trn.transport_routes.view'];

describe('stop distances in whole metres', () => {
  it('reads kilometres with up to three decimals as exact metres', () => {
    expect(kmToMetres('0.35', 3)).toBe(350);
    expect(kmToMetres('1.2', 3)).toBe(1200);
    expect(kmToMetres('0.001', 3)).toBe(1);
    expect(kmToMetres('2.345', 3)).toBe(2345);
    expect(kmToMetres('0', 3)).toBe(0);
    expect(kmToMetres('1.2340', 3)).toBe(1234);
    for (const bad of ['1.2345', '-1', 'abc', '.', '1,5']) expect(kmToMetres(bad, 3)).toBeNull();
    for (let m = 0; m <= 3000; m++) expect(kmToMetres(metresToKm(m), 3)).toBe(m);
  });

  it('keeps one decimal for route lengths', () => {
    expect(kmToMetres('0.35')).toBeNull();
    expect(kmToMetres('12.5')).toBe(12500);
  });

  it('explains a gap that cannot be sent, and accepts blank and 0', () => {
    expect(stopDistanceProblem('')).toBeNull();
    expect(stopDistanceProblem('0')).toBeNull();
    expect(stopDistanceProblem('500')).toBeNull();
    expect(stopDistanceProblem('0.0005')).toMatch(/three decimals/);
    expect(stopDistanceProblem('500.001')).toBe('Enter a distance up to 500 km.');
  });

  it('lists short gaps in metres and longer ones in kilometres', () => {
    expect(formatStopDistance(null)).toBe('—');
    expect(formatStopDistance(0)).toBe('0\u00a0m');
    expect(formatStopDistance(350)).toBe('350\u00a0m');
    expect(formatStopDistance(999)).toBe('999\u00a0m');
    expect(formatStopDistance(1000)).toBe('1\u00a0km');
    expect(formatStopDistance(1200)).toBe('1.2\u00a0km');
    expect(formatStopDistance(2350)).toBe('2.35\u00a0km');
    expect(formatStopDistance(12000)).toBe('12\u00a0km');
  });
});

describe('route stops descriptor', () => {
  it('uses the trn.transport_route_stop_mappings permissions and endpoint, and is registered', () => {
    expect(d.endpoint).toBe('/transport-route-stop-mappings');
    expect(Object.values(d.permissions)).toEqual(['view', 'create', 'edit', 'delete'].map((a) => `trn.transport_route_stop_mappings.${a}`));
    expect(registry.transport_route_stop_mappings?.web?.path).toBe('/transport-route-stop-mappings');
    expect(registry.transport_route_stop_mappings?.permission).toBe('trn.transport_route_stop_mappings.view');
    expect(NAV_ICONS.transport_route_stop_mappings).toBeDefined();
  });

  it('round-trips a row through the form with the same metres and times', () => {
    const keys = d.fields.map((f) => f.key).sort();
    expect(Object.keys(d.toForm(stop)).sort()).toEqual(keys);
    expect(d.toForm(stop).distanceFromPreviousMeters).toBe('0.35');
    expect(d.toInput(d.toForm(stop))).toEqual({
      routeId: 'r1', stopId: 's1', stopNumber: 1, stopType: 'both', pickupArrival: '07:10', pickupDeparture: '07:12', dropArrival: '14:20', dropDeparture: null,
      distanceFromPreviousMeters: 350, remarks: null, status: 'active',
    });
  });

  it('sends a new stop at the end (0) with no distance when those are left as they are', () => {
    const input = d.toInput({ ...blankValues(d.fields), routeId: 'r1', stopId: 's2' });
    expect(input).toMatchObject({ stopNumber: 0, stopType: 'both', distanceFromPreviousMeters: null, pickupArrival: null, status: 'active' });
    expect(d.toInput({ ...blankValues(d.fields), stopNumber: '' }).stopNumber).toBe(0);
  });

  it('stops a bad distance at its field', () => {
    let err: unknown;
    try {
      d.toInput({ ...d.toForm(stop), distanceFromPreviousMeters: '0.0005' });
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(ApiError);
    expect(Object.keys((err as ApiError).fields)).toEqual(['distanceFromPreviousMeters']);
  });

  it('shows a time span, one time, or a dash', () => {
    expect(timeSpan('07:10', '07:12')).toBe('07:10\u201307:12');
    expect(timeSpan('07:10', '07:10')).toBe('07:10');
    expect(timeSpan(null, '07:12')).toBe('07:12');
    expect(timeSpan(null, null)).toBe('—');
  });
});

describe('route stops screen', () => {
  it('opens from a route row on that route, in stop-number order', async () => {
    const { calls } = mountTransport('/transport-routes', [...allOf('transport_routes'), 'trn.transport_route_stop_mappings.view'], data());
    await userEvent.click(await screen.findByRole('link', { name: 'Stops East Delhi loop' }));
    expect(await screen.findByText('Laxmi Nagar Chowk (ST-01)')).toBeInTheDocument();
    const list = calls.filter((c) => c.method === 'GET' && c.path === '/transport-route-stop-mappings');
    expect(list.length).toBeGreaterThan(0);
    const q = new URLSearchParams(list[list.length - 1].query);
    expect(q.get('routeId')).toBe('r1');
    expect(q.get('sort')).toBe('routeName,stopNumber');
    expect(screen.getByText('350 m')).toBeInTheDocument();
    expect(screen.getByText('07:10\u201307:12')).toBeInTheDocument();
  });

  it('hides the route row link from people who cannot see route stops', async () => {
    mountTransport('/transport-routes', allOf('transport_routes'), data());
    expect(await screen.findByText('East Delhi loop')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Stops East Delhi loop' })).not.toBeInTheDocument();
  });

  it('says in the form that stop number 0 adds the stop at the end', async () => {
    mountTransport('/transport-route-stop-mappings', perms, data());
    await userEvent.click(await screen.findByRole('button', { name: 'Add route stop' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add route stop' });
    const n = within(sheet).getByLabelText('Stop number (0 = at the end)');
    expect(n).toHaveValue(0);
    expect(within(sheet).getByText(/Leave 0 to add the stop at the end/)).toBeInTheDocument();
  });

  it('sends the edited gap in whole metres and shows a bad one under the field', async () => {
    const { calls } = mountTransport('/transport-route-stop-mappings', perms, data());
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Laxmi Nagar Chowk on East Delhi loop' }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit route stop' });
    const km = within(sheet).getByLabelText('Distance from the previous stop, in km');
    await userEvent.clear(km);
    await userEvent.type(km, '1.2345');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText(/at most three decimals/)).toBeInTheDocument();
    expect(km).toHaveAttribute('aria-invalid', 'true');
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
    await userEvent.clear(km);
    await userEvent.type(km, '1.25');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toMatchObject({ distanceFromPreviousMeters: 1250, stopNumber: 1 }));
  });

  it('shows the server message when a used stop is deleted', async () => {
    mountTransport('/transport-stops', allOf('transport_stops'), { '/transport-stops': [{ id: 's1', code: 'ST-01', name: 'Laxmi Nagar Chowk', zone: null, landmark: null, latitude: null, longitude: null, description: null, status: 'active' } as { id: string }] }, ['trn'], (c) =>
      c.method === 'DELETE' ? { status: 409, body: { code: 'in_use', detail: 'This stop is on a route. Remove it from the route first.' } } : undefined,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Laxmi Nagar Chowk' }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await within(dialog).findByText('This stop is on a route. Remove it from the route first.')).toBeInTheDocument();
    expect(screen.getByText('Laxmi Nagar Chowk')).toBeInTheDocument();
  });

  it('offers no add, edit or delete to someone who can only view', async () => {
    mountTransport('/transport-route-stop-mappings', ['trn.transport_route_stop_mappings.view'], data());
    expect(await screen.findByText('Laxmi Nagar Chowk (ST-01)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add route stop' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit / })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete / })).not.toBeInTheDocument();
  });

  it('is not available without the view permission', async () => {
    const { calls } = mountTransport('/transport-route-stop-mappings', ['trn.transport_routes.view'], data());
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
    expect(calls.some((c) => c.path === '/transport-route-stop-mappings')).toBe(false);
  });
});
