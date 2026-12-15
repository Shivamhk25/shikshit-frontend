import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { allOf, mountTransport } from './fakeTransport';
import type { TransportStop } from './transportStops';

const stop: TransportStop = { id: 's1', code: 'ST-01', name: 'Laxmi Nagar Chowk', zone: 'East', landmark: null, latitude: null, longitude: null, description: null, status: 'active' };
const data = () => ({ '/transport-stops': [{ ...stop }] });

describe('transport stops', () => {
  it('adds a stop, sending empty coordinates as null', async () => {
    const { calls } = mountTransport('/transport-stops', allOf('transport_stops'), data());
    await userEvent.click(await screen.findByRole('button', { name: 'Add stop' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add stop' });
    await userEvent.type(within(sheet).getByLabelText('Code *'), 'ST-02');
    await userEvent.type(within(sheet).getByLabelText('Name *'), 'Preet Vihar Market');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Preet Vihar Market')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST' && c.path === '/transport-stops')!.body).toEqual({ code: 'ST-02', name: 'Preet Vihar Market', zone: null, landmark: null, latitude: null, longitude: null, description: null, status: 'active' });
  });

  it('shows the list read-only to someone who may only view it', async () => {
    mountTransport('/transport-stops', ['trn.transport_stops.view'], data());
    expect(await screen.findByText('Laxmi Nagar Chowk')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add stop' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
  });

  it('is not available without the view permission', async () => {
    mountTransport('/transport-stops', ['trn.transport_routes.view'], data());
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
  });

  it('is not available, not in the menu and never asked for, when the transport module is off', async () => {
    const { calls } = mountTransport('/transport-stops', allOf('transport_stops'), data(), ['aca']);
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
    expect(within(screen.getByRole('navigation', { name: 'Main navigation' })).queryByText('Transport stops')).not.toBeInTheDocument();
    expect(calls.some((c) => c.path.startsWith('/transport-'))).toBe(false);
  });

  it('is in the menu when the module is on and the user may view it', async () => {
    mountTransport('/', ['trn.transport_stops.view'], data());
    const menu = await screen.findByRole('navigation', { name: 'Main navigation' });
    expect(await within(menu).findByText('Transport stops')).toBeInTheDocument();
  });
});
