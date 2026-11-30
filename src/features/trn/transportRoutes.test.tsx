import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { allOf, mountTransport } from './fakeTransport';
import type { TransportRoute } from './transportRoutes';

const route: TransportRoute = { id: 'r1', code: 'R-01', name: 'East Delhi loop', runs: 'both', origin: 'Laxmi Nagar', destination: 'School', distanceMeters: 12500, estimatedMinutes: 45, description: null, status: 'active' };
const data = () => ({ '/transport-routes': [{ ...route }] });
const mount = (permissions = allOf('transport_routes'), modules?: string[]) => mountTransport('/transport-routes', permissions, data(), modules);

describe('transport routes', () => {
  it('lists distances in kilometres and the trip time', async () => {
    mount();
    expect(await screen.findByText('East Delhi loop')).toBeInTheDocument();
    expect(screen.getByText('12.5 km')).toBeInTheDocument();
    expect(screen.getByText('45 min')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Pickup and drop' })).toBeInTheDocument();
  });

  it('adds a route typed in kilometres and sends whole metres', async () => {
    const { calls } = mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Add route' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add route' });
    await userEvent.type(within(sheet).getByLabelText('Code *'), 'R-02');
    await userEvent.type(within(sheet).getByLabelText('Name *'), 'Mayur Vihar express');
    await userEvent.type(within(sheet).getByLabelText('Starts at *'), 'Mayur Vihar');
    await userEvent.type(within(sheet).getByLabelText('Ends at *'), 'School');
    await userEvent.type(within(sheet).getByLabelText('Distance in km *'), '16.1');
    await userEvent.type(within(sheet).getByLabelText('Time for one trip, in minutes *'), '30');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('16.1 km')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST' && c.path === '/transport-routes')!.body).toMatchObject({ code: 'R-02', runs: 'both', distanceMeters: 16100, estimatedMinutes: 30, status: 'active' });
  });

  it('stops a distance with two decimals at the field and sends nothing', async () => {
    const { calls } = mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit East Delhi loop' }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit route' });
    const km = within(sheet).getByLabelText('Distance in km *');
    expect(km).toHaveValue(12.5);
    await userEvent.clear(km);
    await userEvent.type(km, '12.25');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText('Enter kilometres with at most one decimal, for example 12.5.')).toBeInTheDocument();
    expect(km).toHaveAttribute('aria-invalid', 'true');
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
  });

  it('saves an unchanged route with the same metres', async () => {
    const { calls } = mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit East Delhi loop' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toMatchObject({ distanceMeters: 12500 }));
  });

  it('is not available without the view permission', async () => {
    mount(['trn.transport_stops.view']);
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
  });

  it('is not available when the transport module is off', async () => {
    const { calls } = mount(allOf('transport_routes'), ['aca']);
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
    expect(within(screen.getByRole('navigation', { name: 'Main navigation' })).queryByText('Transport routes')).not.toBeInTheDocument();
    expect(calls.some((c) => c.path.startsWith('/transport-'))).toBe(false);
  });
});
