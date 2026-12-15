import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { allOf, mountTransport } from './fakeTransport';
import { assignmentChecks, period, routeVehiclesDescriptor as d, type RouteVehicle } from './routeVehicles';
import type { TransportRoute } from './transportRoutes';

const route: TransportRoute = { id: 'r1', code: 'R-01', name: 'East Delhi loop', runs: 'both', origin: 'Laxmi Nagar', destination: 'School', distanceMeters: 12500, estimatedMinutes: 45, description: null, status: 'active' };
const assignment: RouteVehicle = {
  id: 'a1', routeId: 'r1', routeCode: 'R-01', routeName: 'East Delhi loop', vehicleId: 'v1', vehicleCode: 'BUS-07', registrationNumber: 'DL 1P C 4521',
  seats: 40, vehicleStatus: 'under_maintenance', effectiveFrom: '2026-04-01', effectiveTo: null, morningTripStart: '06:45', eveningTripStart: null,
  status: 'active', remarks: null, otherVehiclesOnRoute: 1,
};
const data = () => ({ '/transport-routes': [{ ...route }], '/transport-route-vehicle-mappings': [{ ...assignment }] });
const perms = [...allOf('transport_route_vehicle_mappings'), 'trn.transport_routes.view'];
const overlap = 'This vehicle already runs route R-02 from 2026-04-01 with no end date. A vehicle serves one route at a time: end that assignment first or choose other dates.';

describe('assignment checks', () => {
  it('lists the seats, then each conflict the server reports', () => {
    expect(assignmentChecks(assignment)).toEqual([
      { tone: 'neutral', text: '40 seats' },
      { tone: 'warning', text: 'Vehicle under maintenance' },
      { tone: 'info', text: '1 other vehicle on this route' },
    ]);
    expect(assignmentChecks({ seats: 12, vehicleStatus: 'inactive', otherVehiclesOnRoute: 3 }).map((c) => c.text)).toEqual(['12 seats', 'Vehicle out of use', '3 other vehicles on this route']);
    expect(assignmentChecks({ seats: 1, vehicleStatus: 'inactive', otherVehiclesOnRoute: 0 })[1].tone).toBe('danger');
  });

  it('says so when there is no conflict', () => {
    expect(assignmentChecks({ seats: 1, vehicleStatus: 'active', otherVehiclesOnRoute: 0 })).toEqual([
      { tone: 'neutral', text: '1 seat' },
      { tone: 'success', text: 'No conflicts' },
    ]);
  });

  it('shows the period, open-ended or with a last day', () => {
    expect(period(assignment)).toBe('From 1 Apr 2026');
    expect(period({ effectiveFrom: '2026-04-01', effectiveTo: '2027-03-31' })).toBe('1 Apr 2026 to 31 Mar 2027');
  });
});

describe('route vehicles descriptor', () => {
  it('uses the trn.transport_route_vehicle_mappings permissions and endpoint, and is registered', () => {
    expect(d.endpoint).toBe('/transport-route-vehicle-mappings');
    expect(Object.values(d.permissions)).toEqual(['view', 'create', 'edit', 'delete'].map((a) => `trn.transport_route_vehicle_mappings.${a}`));
    expect(registry.transport_route_vehicle_mappings?.web?.path).toBe('/transport-route-vehicle-mappings');
    expect(registry.transport_route_vehicle_mappings?.permission).toBe('trn.transport_route_vehicle_mappings.view');
    expect(NAV_ICONS.transport_route_vehicle_mappings).toBeDefined();
  });

  it('round-trips a row through the form and sends exactly the input fields', () => {
    const keys = d.fields.map((f) => f.key).sort();
    expect(Object.keys(d.toForm(assignment)).sort()).toEqual(keys);
    expect(d.toInput(d.toForm(assignment))).toEqual({ routeId: 'r1', vehicleId: 'v1', effectiveFrom: '2026-04-01', effectiveTo: null, morningTripStart: '06:45', eveningTripStart: null, remarks: null, status: 'active' });
    expect(d.toInput(blankValues(d.fields)).effectiveFrom).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('route vehicles screen', () => {
  it('shows the seats and conflicts as pills', async () => {
    mountTransport('/transport-route-vehicle-mappings', perms, data());
    expect(await screen.findByText('BUS-07 · DL 1P C 4521')).toBeInTheDocument();
    expect(screen.getByText('40 seats')).toHaveAttribute('data-tone', 'neutral');
    expect(screen.getByText('Vehicle under maintenance')).toHaveAttribute('data-tone', 'warning');
    expect(screen.getByText('1 other vehicle on this route')).toHaveAttribute('data-tone', 'info');
    expect(screen.getByText('Morning 06:45')).toBeInTheDocument();
  });

  it('opens from a route row filtered on that route', async () => {
    const { calls } = mountTransport('/transport-routes', [...allOf('transport_routes'), 'trn.transport_route_vehicle_mappings.view'], data());
    await userEvent.click(await screen.findByRole('link', { name: 'Vehicles East Delhi loop' }));
    expect(await screen.findByText('BUS-07 · DL 1P C 4521')).toBeInTheDocument();
    const list = calls.filter((c) => c.method === 'GET' && c.path === '/transport-route-vehicle-mappings');
    expect(new URLSearchParams(list[list.length - 1].query).get('routeId')).toBe('r1');
  });

  it('shows the overlap refusal under the vehicle field', async () => {
    mountTransport('/transport-route-vehicle-mappings', perms, data(), ['trn'], (c) =>
      c.method === 'PUT' ? { status: 400, body: { code: 'validation_failed', detail: 'Check the highlighted fields.', errors: [{ field: 'vehicleId', code: 'overlap', message: overlap }] } } : undefined,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Edit BUS-07 on East Delhi loop' }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit route vehicle' });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    const msg = await within(sheet).findByText(overlap);
    const vehicle = within(sheet).getByRole('searchbox', { name: /Vehicle/ });
    expect(vehicle).toHaveAttribute('aria-invalid', 'true');
    expect(vehicle.getAttribute('aria-describedby')).toBe(msg.id);
    expect(screen.getByRole('dialog', { name: 'Edit route vehicle' })).toBeInTheDocument();
  });

  it('shows the server message when a used route or vehicle is deleted', async () => {
    const vehicles = { '/transport-vehicles': [{ id: 'v1', code: 'BUS-07', registrationNumber: 'DL 1P C 4521', vehicleType: 'bus', make: null, model: null, color: null, seatingCapacity: 40, fuelType: null, isOwned: true, description: null, status: 'active' } as { id: string }] };
    mountTransport('/transport-vehicles', allOf('transport_vehicles'), vehicles, ['trn'], (c) =>
      c.method === 'DELETE' ? { status: 409, body: { code: 'in_use', detail: 'This vehicle is assigned to a route. Remove the assignment first.' } } : undefined,
    );
    await userEvent.click(await screen.findByRole('button', { name: /^Delete / }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('This vehicle is assigned to a route. Remove the assignment first.');
  });

  it('clears an earlier delete refusal when another row is asked about', async () => {
    let refuse = true;
    mountTransport('/transport-routes', allOf('transport_routes'), { '/transport-routes': [{ ...route }, { ...route, id: 'r2', code: 'R-02', name: 'Mayur Vihar express' }] }, ['trn'], (c) =>
      c.method === 'DELETE' && refuse ? { status: 409, body: { code: 'in_use', detail: 'Stops or vehicles are still on this route. Remove them first.' } } : undefined,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Delete East Delhi loop' }));
    let dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await within(dialog).findByText('Stops or vehicles are still on this route. Remove them first.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    refuse = false;
    await userEvent.click(screen.getByRole('button', { name: 'Delete Mayur Vihar express' }));
    dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('Mayur Vihar express')).not.toBeInTheDocument());
  });

  it('offers no add, edit or delete to someone who can only view', async () => {
    mountTransport('/transport-route-vehicle-mappings', ['trn.transport_route_vehicle_mappings.view'], data());
    expect(await screen.findByText('BUS-07 · DL 1P C 4521')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add route vehicle' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit / })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete / })).not.toBeInTheDocument();
  });

  it('is not available without the view permission', async () => {
    mountTransport('/transport-route-vehicle-mappings', ['trn.transport_route_stop_mappings.view'], data());
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
  });

  it('is not available when the transport module is off', async () => {
    const { calls } = mountTransport('/transport-route-vehicle-mappings', perms, data(), ['aca']);
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
    expect(within(screen.getByRole('navigation', { name: 'Main navigation' })).queryByText('Route vehicles')).not.toBeInTheDocument();
    expect(calls.some((c) => c.path.startsWith('/transport-'))).toBe(false);
  });
});
