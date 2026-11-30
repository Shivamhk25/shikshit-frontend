import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { allOf, mountTransport } from './fakeTransport';
import type { TransportVehicle } from './transportVehicles';

const vehicle: TransportVehicle = { id: 'v1', code: 'BUS-07', registrationNumber: 'DL 1P C 4521', vehicleType: 'bus', make: null, model: null, color: null, seatingCapacity: 40, fuelType: null, isOwned: true, description: null, status: 'under_maintenance' };
const data = () => ({ '/transport-vehicles': [{ ...vehicle }] });

describe('transport vehicles', () => {
  it('upper-cases the registration number as it is typed and sends it in capitals', async () => {
    const { calls } = mountTransport('/transport-vehicles', allOf('transport_vehicles'), data());
    expect(await screen.findByText('BUS-07')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Under maintenance' })).toBeInTheDocument();
    expect(screen.getByText('Owned')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add vehicle' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add vehicle' });
    await userEvent.type(within(sheet).getByLabelText('Fleet number *'), 'VAN-02');
    const reg = within(sheet).getByLabelText('Registration number *');
    await userEvent.type(reg, 'mh 12 ab 1234');
    expect(reg).toHaveValue('MH 12 AB 1234');
    await userEvent.type(within(sheet).getByLabelText('Seats for passengers *'), '12');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/transport-vehicles')).toBe(true));
    expect(calls.find((c) => c.method === 'POST' && c.path === '/transport-vehicles')!.body).toMatchObject({ registrationNumber: 'MH 12 AB 1234', vehicleType: 'bus', seatingCapacity: 12, isOwned: true, fuelType: null });
  });

  it('is not available without the view permission', async () => {
    mountTransport('/transport-vehicles', ['trn.transport_stops.view'], data());
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
  });

  it('is not available, and not in the menu, when the transport module is off', async () => {
    const { calls } = mountTransport('/transport-vehicles', allOf('transport_vehicles'), data(), ['aca']);
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
    expect(within(screen.getByRole('navigation', { name: 'Main navigation' })).queryByText('Transport vehicles')).not.toBeInTheDocument();
    expect(calls.some((c) => c.path.startsWith('/transport-'))).toBe(false);
  });

  it('is in the menu when the module is on', async () => {
    mountTransport('/', ['trn.transport_vehicles.view'], data());
    expect(await within(await screen.findByRole('navigation', { name: 'Main navigation' })).findByText('Transport vehicles')).toBeInTheDocument();
  });
});
