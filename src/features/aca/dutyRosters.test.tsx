import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { allOf, mountDuty } from './fakeDuty';
import type { DutyRoster } from './dutyRosters';

const types = [
  { id: 't1', code: 'GATE', name: 'Morning gate duty', status: 'active' },
  { id: 't2', code: 'LUNCH', name: 'Lunch hall duty', status: 'active' },
];
const weekly: DutyRoster = { id: 'r1', code: 'GATE-MON', title: 'Monday gate rota', dutyTypeId: 't1', dutyTypeName: 'Morning gate duty', repeats: 'weekly', weekday: 'monday', dayOfMonth: null, fromDate: '2026-07-01', untilDate: null, startTime: null, endTime: null, includeClosedDays: false, notes: null, status: 'active' };
const monthly: DutyRoster = { ...weekly, id: 'r2', code: 'FIRE', title: 'Fire drill check', repeats: 'monthly', weekday: null, dayOfMonth: 15 };
const data = () => ({ '/duty-rosters': [{ ...weekly }, { ...monthly }], '/duty-types': types.map((t) => ({ ...t })) });
const posted = (calls: { method: string; path: string; body?: Record<string, unknown> }[]) => calls.find((c) => c.method === 'POST' && c.path === '/duty-rosters')?.body;

async function openAdd() {
  await userEvent.click(await screen.findByRole('button', { name: 'Add duty roster' }));
  const sheet = await screen.findByRole('dialog', { name: 'Add duty roster' });
  await userEvent.type(within(sheet).getByLabelText('Code *'), 'LUNCH-D');
  await userEvent.type(within(sheet).getByLabelText('Title *'), 'Daily lunch hall');
  await within(sheet).findByRole('option', { name: 'Lunch hall duty' });
  await userEvent.selectOptions(within(sheet).getByLabelText('Duty *'), 't2');
  fireEvent.change(within(sheet).getByLabelText('From *'), { target: { value: '2026-07-01' } });
  return sheet;
}

describe('duty rosters', () => {
  it('says how each roster repeats', async () => {
    mountDuty('/duty-rosters', allOf('duty_rosters'), data());
    expect(await screen.findByText('Every Monday')).toBeInTheDocument();
    expect(screen.getByText('Day 15 of each month')).toBeInTheDocument();
  });

  it('asks for the weekday only when weekly and the day of month only when monthly', async () => {
    mountDuty('/duty-rosters', allOf('duty_rosters'), data());
    const sheet = await openAdd();
    expect(within(sheet).queryByLabelText('Weekday *')).not.toBeInTheDocument();
    expect(within(sheet).queryByLabelText('Day of month *')).not.toBeInTheDocument();
    await userEvent.selectOptions(within(sheet).getByLabelText('Repeats *'), 'weekly');
    expect(within(sheet).getByLabelText('Weekday *')).toBeInTheDocument();
    expect(within(sheet).queryByLabelText('Day of month *')).not.toBeInTheDocument();
    await userEvent.selectOptions(within(sheet).getByLabelText('Repeats *'), 'monthly');
    expect(within(sheet).queryByLabelText('Weekday *')).not.toBeInTheDocument();
    expect(within(sheet).getByLabelText('Day of month *')).toBeInTheDocument();
  });

  it('adds a daily roster, sending exactly the contract fields with no weekday or day of month', async () => {
    const { calls } = mountDuty('/duty-rosters', allOf('duty_rosters'), data());
    const sheet = await openAdd();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(posted(calls)).toBeDefined());
    expect(posted(calls)).toEqual({ code: 'LUNCH-D', title: 'Daily lunch hall', dutyTypeId: 't2', repeats: 'daily', weekday: null, dayOfMonth: null, fromDate: '2026-07-01', untilDate: null, startTime: null, endTime: null, includeClosedDays: false, notes: null, status: 'active' });
  });

  it('sends the weekday of a weekly roster, and forgets it when the roster is switched back to daily', async () => {
    const { calls } = mountDuty('/duty-rosters', allOf('duty_rosters'), data());
    const sheet = await openAdd();
    await userEvent.selectOptions(within(sheet).getByLabelText('Repeats *'), 'weekly');
    await userEvent.selectOptions(within(sheet).getByLabelText('Weekday *'), 'friday');
    await userEvent.selectOptions(within(sheet).getByLabelText('Repeats *'), 'daily');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(posted(calls)).toBeDefined());
    expect(posted(calls)).toMatchObject({ repeats: 'daily', weekday: null, dayOfMonth: null });
  });

  it('sends the day of a monthly roster as a number', async () => {
    const { calls } = mountDuty('/duty-rosters', allOf('duty_rosters'), data());
    const sheet = await openAdd();
    await userEvent.selectOptions(within(sheet).getByLabelText('Repeats *'), 'monthly');
    await userEvent.type(within(sheet).getByLabelText('Day of month *'), '15');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(posted(calls)).toBeDefined());
    expect(posted(calls)).toMatchObject({ repeats: 'monthly', weekday: null, dayOfMonth: 15 });
  });

  it('stops the save of a weekly roster without a weekday', async () => {
    const { calls } = mountDuty('/duty-rosters', allOf('duty_rosters'), data());
    const sheet = await openAdd();
    await userEvent.selectOptions(within(sheet).getByLabelText('Repeats *'), 'weekly');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText('Choose the weekday.')).toBeInTheDocument();
    expect(posted(calls)).toBeUndefined();
  });

  it('stops the save when the until date is before the from date, or only one time is filled in', async () => {
    const { calls } = mountDuty('/duty-rosters', allOf('duty_rosters'), data());
    const sheet = await openAdd();
    fireEvent.change(within(sheet).getByLabelText('Until'), { target: { value: '2026-06-30' } });
    fireEvent.change(within(sheet).getByLabelText('Ends'), { target: { value: '08:10' } });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText('Until must be on or after the from date.')).toBeInTheDocument();
    expect(within(sheet).getByText('Fill in both start and end, or leave both empty.')).toBeInTheDocument();
    expect(posted(calls)).toBeUndefined();
    fireEvent.change(within(sheet).getByLabelText('Until'), { target: { value: '2026-07-01' } });
    fireEvent.change(within(sheet).getByLabelText('Starts'), { target: { value: '07:30' } });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(posted(calls)).toMatchObject({ fromDate: '2026-07-01', untilDate: '2026-07-01', startTime: '07:30', endTime: '08:10' }));
  });

  it('opens a weekly roster with its weekday, and filters the list by duty type', async () => {
    const { calls } = mountDuty('/duty-rosters', allOf('duty_rosters'), data());
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Monday gate rota' }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit duty roster' });
    expect(within(sheet).getByLabelText('Weekday *')).toHaveValue('monday');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Cancel' }));
    await screen.findByRole('option', { name: 'Lunch hall duty' });
    await userEvent.selectOptions(screen.getByLabelText('Duty types'), 't2');
    await waitFor(() => expect(calls.some((c) => c.path === '/duty-rosters' && c.query.get('dutyTypeId') === 't2')).toBe(true));
  });

  it('shows the list read-only to someone who may only view it, and is not available without the permission', async () => {
    mountDuty('/duty-rosters', ['aca.duty_rosters.view'], data());
    expect(await screen.findByText('Monday gate rota')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add duty roster' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
  });

  it('is not available without the view permission', async () => {
    mountDuty('/duty-rosters', ['aca.duty_types.view'], data());
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
  });
});
