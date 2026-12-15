import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mountTransport, type Refusal } from '../trn/fakeTransport';
import { appliesToText, isUnlinked, transportFeesDescriptor, transportFeesDescriptorFor, type TransportFee } from './transportFees';

const FEE_PERMS = ['view', 'create', 'edit', 'delete'].map((a) => `fee.transport_fees.${a}`);
const PERMS = [...FEE_PERMS, 'trn.transport_routes.view', 'trn.transport_stops.view'];

const base: TransportFee = { id: 'f1', code: 'NORTH', chargeType: 'fixed', transportType: 'bus', amount: 120000, currency: 'INR', billingFrequency: 'monthly', appliesTo: 'route', appliesToRef: 'East Delhi loop', routeId: 'r1', routeCode: 'R-01', routeName: 'East Delhi loop', stopId: null, stopCode: null, stopName: null, studentCodes: null, effectiveFrom: '2026-04-01', effectiveUntil: null, remarks: null, status: 'active' };
const unlinked: TransportFee = { ...base, id: 'f2', code: 'OLD-LOOP', appliesToRef: 'Old loop', routeId: null, routeCode: null, routeName: null };
const data = () => ({
  '/transport-fees': [{ ...base }, { ...unlinked }] as { id: string }[],
  '/transport-routes': [{ id: 'r1', code: 'R-01', name: 'East Delhi loop' }, { id: 'r2', code: 'R-02', name: 'East Delhi loop' }],
  '/transport-stops': [{ id: 's1', code: 'ST-01', name: 'Laxmi Nagar Chowk' }],
});
const mount = (modules: string[], refuse?: Refusal) => mountTransport('/transport-fees', PERMS, data(), modules, refuse);
const posted = (calls: { method: string; path: string; body?: Record<string, unknown> }[]) => calls.find((c) => c.method === 'POST' && c.path === '/transport-fees')?.body;

async function openAdd(code: string, appliesTo: string) {
  await userEvent.click(await screen.findByRole('button', { name: 'Add transport fee' }));
  const sheet = await screen.findByRole('dialog', { name: 'Add transport fee' });
  await userEvent.type(within(sheet).getByLabelText('Code *'), code);
  await userEvent.type(within(sheet).getByLabelText('Amount (₹) *'), '1200');
  await userEvent.type(within(sheet).getByLabelText('Effective from *'), '2026-04-01');
  await userEvent.selectOptions(within(sheet).getByLabelText('Applies to *'), appliesTo);
  return sheet;
}

describe('transport fees with the transport module (A-32)', () => {
  it('shows the linked route by name and code, marks a rate named in text only, and filters those', async () => {
    const { calls } = mount(['fee', 'trn']);
    expect(await screen.findByText('One route: East Delhi loop (R-01)')).toBeInTheDocument();
    const old = screen.getByRole('row', { name: /OLD-LOOP/ });
    expect(within(old).getByText('Not linked')).toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /NORTH/ })).queryByText('Not linked')).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Not linked to a route or stop'));
    await waitFor(() => expect(calls.some((c) => c.method === 'GET' && c.path === '/transport-fees' && c.query?.includes('unlinked=true'))).toBe(true));
  });

  it('picks a route from Transport for a route rate and sends its id, not a typed name', async () => {
    const { calls } = mount(['fee', 'trn']);
    const sheet = await openAdd('R1-FIX', 'route');
    expect(within(sheet).queryByLabelText('Route or stop name')).not.toBeInTheDocument();
    expect(within(sheet).queryByLabelText('Stop *')).not.toBeInTheDocument();
    const route = within(sheet).getByLabelText('Route *');
    // two routes with the same name are told apart by their code
    await waitFor(() => expect(within(route).getByRole('option', { name: 'East Delhi loop (R-02)' })).toBeInTheDocument());
    await userEvent.selectOptions(route, 'r2');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(posted(calls)).toBeDefined());
    expect(posted(calls)).toMatchObject({ appliesTo: 'route', routeId: 'r2', stopId: null });
    expect(posted(calls)).not.toHaveProperty('appliesToRef');
  });

  it('searches stops for a stop rate and shows the server refusals on the stop field', async () => {
    const { calls } = mount(['fee', 'trn'], (c) => (c.method === 'POST' ? { status: 400, body: { code: 'validation_failed', detail: 'Check the form.', errors: [{ field: 'stopId', code: 'not_found', message: 'This stop does not exist.' }] } } : undefined));
    const sheet = await openAdd('S1-FIX', 'stop');
    expect(within(sheet).queryByLabelText('Route *')).not.toBeInTheDocument();
    const results = within(sheet).getByLabelText('Stop results');
    await waitFor(() => expect(within(results).getByRole('option', { name: 'Laxmi Nagar Chowk (ST-01)' })).toBeInTheDocument());
    await userEvent.selectOptions(results, 's1');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText('This stop does not exist.')).toBeInTheDocument();
    expect(posted(calls)).toMatchObject({ appliesTo: 'stop', stopId: 's1', routeId: null });
  });

  it('shows "choose the route" and "module off" refusals under the route picker', async () => {
    for (const [code, message] of [['required', 'Choose the route.'], ['module_off', 'This school does not use the transport module: name the route instead.']]) {
      const view = mount(['fee', 'trn'], (c) => (c.method === 'POST' ? { status: 400, body: { code: 'validation_failed', errors: [{ field: 'routeId', code, message }] } } : undefined));
      const sheet = await openAdd('R-X', 'route');
      await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
      const route = within(sheet).getByLabelText('Route *');
      expect(await within(sheet).findByText(message)).toBeInTheDocument();
      expect(route).toHaveAttribute('aria-invalid', 'true');
      expect(posted(view.calls)).toMatchObject({ routeId: null });
      cleanup();
    }
  });

  it('tells the person what an unlinked rate was called when they edit it', async () => {
    mount(['fee', 'trn']);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit OLD-LOOP' }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit transport fee' });
    expect(within(sheet).getByText('This rate names “Old loop” in text. Choose the route it means.')).toBeInTheDocument();
    expect(within(sheet).getByLabelText('Route *')).toHaveValue('');
  });
});

describe('transport fees without the transport module', () => {
  it('keeps the typed route name, no pickers and no "not linked" filter', async () => {
    const { calls } = mount(['fee']);
    expect(await screen.findByText('One route: Old loop')).toBeInTheDocument();
    expect(screen.queryByText('Not linked')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Not linked to a route or stop')).not.toBeInTheDocument();
    const sheet = await openAdd('R-TXT', 'route');
    expect(within(sheet).queryByLabelText('Route *')).not.toBeInTheDocument();
    await userEvent.type(within(sheet).getByLabelText('Route or stop name'), 'North loop');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(posted(calls)).toBeDefined());
    expect(posted(calls)).toMatchObject({ appliesTo: 'route', appliesToRef: 'North loop' });
    expect(posted(calls)).not.toHaveProperty('routeId');
    expect(calls.some((c) => c.path.startsWith('/transport-routes') || c.path.startsWith('/transport-stops'))).toBe(false);
  });

  it('says a refusal for a field the form does not show below the form', async () => {
    mount(['fee'], (c) => (c.method === 'POST' ? { status: 400, body: { code: 'validation_failed', errors: [{ field: 'routeId', code: 'module_off', message: 'This school does not use the transport module: name the route instead.' }] } } : undefined));
    const sheet = await openAdd('R-TXT', 'route');
    await userEvent.type(within(sheet).getByLabelText('Route or stop name'), 'North loop');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('This school does not use the transport module');
  });
});

describe('transport fee helpers (A-32)', () => {
  it('is the plain screen without the module and swaps the typed name for pickers with it', () => {
    expect(transportFeesDescriptorFor(false)).toBe(transportFeesDescriptor);
    const on = transportFeesDescriptorFor(true);
    const keys = on.fields.map((f) => f.key);
    expect(keys).toEqual(expect.arrayContaining(['routeId', 'stopId']));
    expect(keys).not.toContain('appliesToRef');
    expect(on.filters?.map((f) => f.key)).toContain('unlinked');
    const route = on.fields.find((f) => f.key === 'routeId')!;
    expect(route.visible!({ appliesTo: 'route' })).toBe(true);
    expect(route.visible!({ appliesTo: 'stop' })).toBe(false);
  });

  it('sends only the id that matches what the rate applies to', () => {
    const on = transportFeesDescriptorFor(true);
    const form = on.toForm({ ...base, appliesTo: 'stop', stopId: 's1', routeId: 'r1' });
    expect(on.toInput(form)).toMatchObject({ appliesTo: 'stop', stopId: 's1', routeId: null });
    expect(on.toInput({ ...form, appliesTo: 'all' })).toMatchObject({ routeId: null, stopId: null });
    expect(on.toInput(on.toForm(base))).toMatchObject({ routeId: 'r1', stopId: null });
  });

  it('names linked and unlinked rates', () => {
    expect(appliesToText(base)).toBe('One route: East Delhi loop (R-01)');
    expect(appliesToText({ ...base, appliesTo: 'stop', routeId: null, stopId: 's1', stopName: 'Gandhi Chowk', stopCode: null })).toBe('One stop: Gandhi Chowk');
    expect(appliesToText(unlinked)).toBe('One route: Old loop');
    expect(isUnlinked(unlinked)).toBe(true);
    expect(isUnlinked(base)).toBe(false);
    expect(isUnlinked({ ...base, appliesTo: 'stop', routeId: 'r1', stopId: null, appliesToRef: 'Gandhi Chowk' })).toBe(true);
    expect(isUnlinked({ ...base, appliesTo: 'stop', routeId: null, stopId: 's1' })).toBe(false);
    expect(isUnlinked({ ...base, appliesTo: 'all', routeId: null })).toBe(false);
  });
});

describe('only active routes and stops are offered (founder answer A-42 c)', () => {
  const onInactive: TransportFee = { ...base, id: 'f3', code: 'NORTH-OLD', routeId: 'r9', routeCode: 'R-09', routeName: 'North loop', appliesToRef: 'North loop' };
  const onInactiveStop: TransportFee = { ...base, id: 'f4', code: 'MANDI', appliesTo: 'stop', routeId: null, routeCode: null, routeName: null, stopId: 's9', stopCode: 'ST-09', stopName: 'Old Mandi Gate', appliesToRef: 'Old Mandi Gate' };
  const withInactive = () => ({
    '/transport-fees': [{ ...base }, { ...onInactive }, { ...onInactiveStop }] as { id: string }[],
    '/transport-routes': [{ id: 'r1', code: 'R-01', name: 'East Delhi loop', status: 'active' }, { id: 'r9', code: 'R-09', name: 'North loop', status: 'inactive' }],
    '/transport-stops': [{ id: 's1', code: 'ST-01', name: 'Laxmi Nagar Chowk', status: 'active' }, { id: 's9', code: 'ST-09', name: 'Old Mandi Gate', status: 'inactive' }],
  });
  const mountA42 = (refuse?: Refusal) => mountTransport('/transport-fees', PERMS, withInactive(), ['fee', 'trn'], refuse);
  const optionsAsked = (calls: { method: string; path: string; query?: string }[], path: string) => calls.filter((c) => c.method === 'GET' && c.path === path);

  it('asks for active routes only and does not offer an inactive one', async () => {
    const { calls } = mountA42();
    const sheet = await openAdd('R-NEW', 'route');
    const route = within(sheet).getByLabelText('Route *');
    await waitFor(() => expect(within(route).getByRole('option', { name: 'East Delhi loop (R-01)' })).toBeInTheDocument());
    expect(within(route).queryByRole('option', { name: /North loop/ })).not.toBeInTheDocument();
    expect(optionsAsked(calls, '/transport-routes').every((c) => c.query?.includes('status=active'))).toBe(true);
  });

  it('searches active stops only', async () => {
    const { calls } = mountA42();
    const sheet = await openAdd('S-NEW', 'stop');
    const results = within(sheet).getByLabelText('Stop results');
    await waitFor(() => expect(within(results).getByRole('option', { name: 'Laxmi Nagar Chowk (ST-01)' })).toBeInTheDocument());
    expect(within(results).queryByRole('option', { name: /Old Mandi Gate/ })).not.toBeInTheDocument();
    const searches = optionsAsked(calls, '/transport-stops');
    expect(searches.length).toBeGreaterThan(0);
    expect(searches.every((c) => c.query?.includes('status=active'))).toBe(true);
  });

  it('keeps an inactive route a rate already has, by name, marked inactive, and sends it back unchanged', async () => {
    const { calls } = mountA42();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit NORTH-OLD' }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit transport fee' });
    const route = within(sheet).getByLabelText('Route *');
    await waitFor(() => expect(within(route).getByRole('option', { name: 'North loop (R-09), inactive' })).toBeInTheDocument());
    expect(route).toHaveValue('r9');
    expect((within(route).getByRole('option', { name: 'North loop (R-09), inactive' }) as HTMLOptionElement).selected).toBe(true);
    // a new choice is still only from the active routes
    expect(within(route).getAllByRole('option').map((o) => o.textContent)).toEqual(['East Delhi loop (R-01)', 'North loop (R-09), inactive']);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toMatchObject({ routeId: 'r9' }));
  });

  it('names an inactive stop a rate already has and marks it inactive', async () => {
    mountA42();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit MANDI' }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit transport fee' });
    const results = within(sheet).getByLabelText('Stop results');
    await waitFor(() => expect(within(results).getByRole('option', { name: 'Old Mandi Gate (ST-09), inactive' })).toBeInTheDocument());
    expect(results).toHaveValue('s9');
    expect(within(sheet).getByPlaceholderText('Chosen: Old Mandi Gate (ST-09), inactive. Type to search again')).toBeInTheDocument();
  });

  it('does not mark an active stop, and falls back to the rate’s own stop name when the stop cannot be looked up', async () => {
    mountA42((c) => (c.method === 'GET' && c.path === '/transport-stops/s9' ? { status: 403, body: { code: 'forbidden' } } : undefined));
    await userEvent.click(await screen.findByRole('button', { name: 'Edit MANDI' }));
    let sheet = await screen.findByRole('dialog', { name: 'Edit transport fee' });
    await waitFor(() => expect(within(within(sheet).getByLabelText('Stop results')).getByRole('option', { name: 'Old Mandi Gate' })).toBeInTheDocument());
    cleanup();
    const linked: TransportFee = { ...onInactiveStop, id: 'f5', code: 'LAXMI', stopId: 's1', stopCode: 'ST-01', stopName: 'Laxmi Nagar Chowk' };
    mountTransport('/transport-fees', PERMS, { ...withInactive(), '/transport-fees': [linked] }, ['fee', 'trn']);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit LAXMI' }));
    sheet = await screen.findByRole('dialog', { name: 'Edit transport fee' });
    expect(await within(sheet).findByPlaceholderText('Chosen: Laxmi Nagar Chowk (ST-01). Type to search again')).toBeInTheDocument();
  });

  it('shows the server’s “inactive” refusal under the route picker and under the stop picker', async () => {
    for (const [field, applies, label] of [['routeId', 'route', 'Route *'], ['stopId', 'stop', 'Stop results']]) {
      const message = field === 'routeId' ? 'This route is inactive. Choose an active route.' : 'This stop is inactive. Choose an active stop.';
      mountA42((c) => (c.method === 'POST' ? { status: 400, body: { code: 'validation_failed', detail: 'Check the form.', errors: [{ field, code: 'inactive', message }] } } : undefined));
      const sheet = await openAdd('X-1', applies);
      await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
      expect(await within(sheet).findByText(message)).toBeInTheDocument();
      if (field === 'routeId') expect(within(sheet).getByLabelText(label)).toHaveAttribute('aria-invalid', 'true');
      else expect(within(sheet).getByLabelText('Stop *')).toHaveAttribute('aria-invalid', 'true');
      // said under the picker, not repeated below the form
      expect(within(sheet).getAllByText(message)).toHaveLength(1);
      cleanup();
    }
  });
});
