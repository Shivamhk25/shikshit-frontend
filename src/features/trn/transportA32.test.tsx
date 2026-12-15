import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { distinctOptions } from '../../crud/descriptor';
import { allOf, mountTransport } from './fakeTransport';
import type { TransportRoute } from './transportRoutes';
import { documentsText, type TransportVehicle } from './transportVehicles';

const route: TransportRoute = { id: 'r1', code: 'R-01', name: 'East Delhi loop', runs: 'both', origin: 'Laxmi Nagar', destination: 'School', distanceMeters: 12500, estimatedMinutes: 45, shift: 'Morning shift', description: null, status: 'active' };
const routes = () => ({
  '/transport-routes': [
    { ...route },
    { ...route, id: 'r2', code: 'R-02', name: 'Mayur Vihar express', shift: 'morning shift' },
    { ...route, id: 'r3', code: 'R-03', name: 'Noida link', shift: null },
    { ...route, id: 'r4', code: 'R-04', name: 'Evening run', shift: 'Evening' },
  ],
});

const vehicle: TransportVehicle = { id: 'v1', code: 'BUS-07', registrationNumber: 'DL 1P C 4521', vehicleType: 'bus', make: null, model: null, color: null, seatingCapacity: 40, fuelType: null, isOwned: true, fitnessExpiresOn: '2027-01-31', permitExpiresOn: null, insuranceExpiresOn: null, pucExpiresOn: null, documentStatus: 'valid', description: null, status: 'active' };
const vehicles = () => ({
  '/transport-vehicles': [
    { ...vehicle },
    { ...vehicle, id: 'v2', code: 'VAN-02', documentStatus: 'expiring_soon' as const },
    { ...vehicle, id: 'v3', code: 'BUS-09', documentStatus: 'expired' as const },
    { ...vehicle, id: 'v4', code: 'CAR-01', fitnessExpiresOn: null, documentStatus: null },
  ],
});
const lists = (calls: { method: string; path: string; query?: string }[], path: string) => calls.filter((c) => c.method === 'GET' && c.path === path).map((c) => c.query ?? '');

describe('route shifts (A-32 b)', () => {
  it('shows the shift, offers each shift in use once as a filter, and sends the chosen one', async () => {
    const { calls } = mountTransport('/transport-routes', allOf('transport_routes'), routes());
    const row = await screen.findByRole('row', { name: /East Delhi loop/ });
    expect(within(row).getByText('Morning shift')).toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /Noida link/ })).getByText('—')).toBeInTheDocument();
    const filter = screen.getByRole('combobox', { name: 'Shifts' });
    await waitFor(() => expect(within(filter).getAllByRole('option').map((o) => o.textContent)).toEqual(['All shifts', 'Morning shift', 'Evening']));
    await userEvent.selectOptions(filter, 'Evening');
    await waitFor(() => expect(lists(calls, '/transport-routes').some((q) => q.includes('shift=Evening'))).toBe(true));
  });

  it('sends a typed shift trimmed, and no shift as null', async () => {
    const { calls } = mountTransport('/transport-routes', allOf('transport_routes'), routes());
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Noida link' }));
    let sheet = await screen.findByRole('dialog', { name: 'Edit route' });
    expect(within(sheet).getByLabelText('Shift')).toHaveValue('');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true));
    expect(calls.find((c) => c.method === 'PUT')!.body).toMatchObject({ shift: null });
    await userEvent.click(await screen.findByRole('button', { name: 'Edit East Delhi loop' }));
    sheet = await screen.findByRole('dialog', { name: 'Edit route' });
    const shift = within(sheet).getByLabelText('Shift');
    expect(shift).toHaveValue('Morning shift');
    expect(shift).toHaveAttribute('maxlength', '30');
    await userEvent.clear(shift);
    await userEvent.type(shift, '  Second shift ');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(2));
    expect(calls.filter((c) => c.method === 'PUT')[1].body).toMatchObject({ shift: 'Second shift' });
  });

  it('builds filter choices without empty values or repeats', () => {
    expect(distinctOptions([{ s: 'A' }, { s: ' a ' }, { s: null }, { s: '' }, {}, { s: 'B' }], 's', 's')).toEqual([
      { value: 'A', label: 'A' },
      { value: 'B', label: 'B' },
    ]);
  });
});

describe('vehicle document dates (A-32 c)', () => {
  it('shows a documents pill for each state and a dash when no date is recorded', async () => {
    mountTransport('/transport-vehicles', allOf('transport_vehicles'), vehicles());
    const cell = async (code: string) => within(await screen.findByRole('row', { name: new RegExp(code) }));
    expect((await cell('BUS-07')).getByText('Valid').closest('[data-tone]')).toHaveAttribute('data-tone', 'success');
    expect((await cell('VAN-02')).getByText('Expires soon').closest('[data-tone]')).toHaveAttribute('data-tone', 'warning');
    expect((await cell('BUS-09')).getByText('Expired').closest('[data-tone]')).toHaveAttribute('data-tone', 'danger');
    const none = await cell('CAR-01');
    expect(none.queryByText(/Valid|Expire/)).not.toBeInTheDocument();
    expect(documentsText(null)).toBe('—');
  });

  it('filters on the document status', async () => {
    const { calls } = mountTransport('/transport-vehicles', allOf('transport_vehicles'), vehicles());
    const filter = await screen.findByRole('combobox', { name: 'Documents' });
    expect(within(filter).getAllByRole('option').map((o) => o.textContent)).toEqual(['All documents', 'Valid', 'Expires soon', 'Expired']);
    await userEvent.selectOptions(filter, 'expired');
    await waitFor(() => expect(lists(calls, '/transport-vehicles').some((q) => q.includes('documentStatus=expired'))).toBe(true));
  });

  it('edits the four expiry dates and sends empty ones as null', async () => {
    const { calls } = mountTransport('/transport-vehicles', allOf('transport_vehicles'), vehicles());
    await userEvent.click(await screen.findByRole('button', { name: 'Edit BUS-07' }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit vehicle' });
    expect(within(sheet).getByLabelText('Fitness certificate valid until')).toHaveValue('2027-01-31');
    await userEvent.type(within(sheet).getByLabelText('Permit valid until'), '2026-12-15');
    await userEvent.type(within(sheet).getByLabelText('Insurance valid until'), '2027-03-31');
    expect(within(sheet).getByLabelText('PUC certificate valid until')).toHaveValue('');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true));
    expect(calls.find((c) => c.method === 'PUT')!.body).toMatchObject({ fitnessExpiresOn: '2027-01-31', permitExpiresOn: '2026-12-15', insuranceExpiresOn: '2027-03-31', pucExpiresOn: null });
    expect(calls.find((c) => c.method === 'PUT')!.body).not.toHaveProperty('documentStatus');
  });
});

describe('routes and stops a fee rate uses (A-32 f)', () => {
  for (const [path, perms, name, message] of [
    ['/transport-routes', allOf('transport_routes'), 'East Delhi loop', 'A transport fee rate applies to this route. Change or remove the rate first.'],
    ['/transport-stops', allOf('transport_stops'), 'Laxmi Nagar Chowk', 'A transport fee rate applies to this stop. Change or remove the rate first.'],
  ] as const) {
    it(`says why ${path} cannot be deleted`, async () => {
      const rows = path === '/transport-routes' ? [{ ...route }] : [{ id: 's1', code: 'ST-01', name, zone: null, landmark: null, latitude: null, longitude: null, description: null, status: 'active' }];
      mountTransport(path, [...perms], { [path]: rows }, ['trn'], (c) => (c.method === 'DELETE' ? { status: 409, body: { code: 'in_use', detail: message } } : undefined));
      await userEvent.click(await screen.findByRole('button', { name: `Delete ${name}` }));
      const dialog = await screen.findByRole('alertdialog');
      await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(message);
      expect(screen.getByRole('row', { name: new RegExp(name), hidden: true })).toBeInTheDocument(); // behind the modal dialog, still listed
    });
  }
});
