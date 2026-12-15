import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { allOf, mountDuty } from './fakeDuty';
import type { DutyType } from './dutyTypes';

const gate: DutyType = { id: 't1', code: 'GATE', name: 'Morning gate duty', staffType: 'any', startTime: '07:30', endTime: '08:10', staffNeeded: 2, needsFreePeriod: false, displayOrder: 1, description: null, status: 'active' };
const data = () => ({ '/duty-types': [{ ...gate }] });

async function openAdd() {
  await userEvent.click(await screen.findByRole('button', { name: 'Add duty type' }));
  const sheet = await screen.findByRole('dialog', { name: 'Add duty type' });
  await userEvent.type(within(sheet).getByLabelText('Code *'), 'LUNCH');
  await userEvent.type(within(sheet).getByLabelText('Name *'), 'Lunch hall duty');
  await userEvent.selectOptions(within(sheet).getByLabelText('For *'), 'teaching');
  return sheet;
}

describe('duty types', () => {
  it('lists duty types with who they are for and their time', async () => {
    mountDuty('/duty-types', allOf('duty_types'), data());
    const row = (await screen.findByText('Morning gate duty')).closest('tr')!;
    expect(within(row).getByText('Anyone')).toBeInTheDocument();
    expect(within(row).getByText('07:30–08:10')).toBeInTheDocument();
  });

  it('adds a duty type with its times, sending exactly the contract fields', async () => {
    const { calls } = mountDuty('/duty-types', allOf('duty_types'), data());
    const sheet = await openAdd();
    fireEvent.change(within(sheet).getByLabelText('Starts'), { target: { value: '12:30' } });
    fireEvent.change(within(sheet).getByLabelText('Ends'), { target: { value: '13:10' } });
    await userEvent.click(within(sheet).getByLabelText(/Needs a free period/));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Lunch hall duty')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST' && c.path === '/duty-types')!.body).toEqual({ code: 'LUNCH', name: 'Lunch hall duty', staffType: 'teaching', startTime: '12:30', endTime: '13:10', staffNeeded: 1, needsFreePeriod: true, displayOrder: 0, description: null, status: 'active' });
  });

  it('sends no times when both are empty', async () => {
    const { calls } = mountDuty('/duty-types', allOf('duty_types'), data());
    const sheet = await openAdd();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/duty-types')).toBe(true));
    expect(calls.find((c) => c.method === 'POST' && c.path === '/duty-types')!.body).toMatchObject({ startTime: null, endTime: null });
  });

  it('stops the save when only the start time is filled in, and sends nothing', async () => {
    const { calls } = mountDuty('/duty-types', allOf('duty_types'), data());
    const sheet = await openAdd();
    fireEvent.change(within(sheet).getByLabelText('Starts'), { target: { value: '12:30' } });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText('Fill in both start and end, or leave both empty.')).toBeInTheDocument();
    expect(within(sheet).getByLabelText('Ends')).toHaveAttribute('aria-invalid', 'true');
    expect(calls.some((c) => c.method === 'POST' && c.path === '/duty-types')).toBe(false);
  });

  it('stops the save when the duty ends before it starts', async () => {
    const { calls } = mountDuty('/duty-types', allOf('duty_types'), data());
    const sheet = await openAdd();
    fireEvent.change(within(sheet).getByLabelText('Starts'), { target: { value: '13:10' } });
    fireEvent.change(within(sheet).getByLabelText('Ends'), { target: { value: '12:30' } });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText('End after the start time.')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST' && c.path === '/duty-types')).toBe(false);
  });

  it('sends the For filter to the server', async () => {
    const { calls } = mountDuty('/duty-types', allOf('duty_types'), data());
    await screen.findByText('Morning gate duty');
    await userEvent.selectOptions(screen.getByLabelText('For'), 'non_teaching');
    await waitFor(() => expect(calls.some((c) => c.path === '/duty-types' && c.query.get('staffType') === 'non_teaching')).toBe(true));
  });

  it('shows the list read-only to someone who may only view it', async () => {
    mountDuty('/duty-types', ['aca.duty_types.view'], data());
    expect(await screen.findByText('Morning gate duty')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add duty type' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
  });

  it('is not available without the view permission', async () => {
    mountDuty('/duty-types', ['aca.duty_rosters.view'], data());
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
  });

  it('is not available, not in the menu and never asked for, when the academic module is off', async () => {
    const { calls } = mountDuty('/duty-types', allOf('duty_types'), data(), ['trn']);
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
    expect(within(screen.getByRole('navigation', { name: 'Main navigation' })).queryByText('Duty types')).not.toBeInTheDocument();
    expect(calls.some((c) => c.path.startsWith('/duty-'))).toBe(false);
  });

  it('is in the menu when the module is on and the user may view it', async () => {
    mountDuty('/', ['aca.duty_types.view'], data());
    const menu = await screen.findByRole('navigation', { name: 'Main navigation' });
    expect(await within(menu).findByText('Duty types')).toBeInTheDocument();
  });
});
