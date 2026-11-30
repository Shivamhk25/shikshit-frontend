import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { allOf, mountDuty } from './fakeDuty';
import type { DutyAssignment } from './dutyAssignments';

const types = [{ id: 't1', code: 'GATE', name: 'Morning gate duty', status: 'active' }];
const one: DutyAssignment = { id: 'a1', dutyDate: '2026-12-01', dutyTypeId: 't1', dutyTypeName: 'Morning gate duty', staffUserId: 'u5', staffName: 'Kavita Rao', startTime: '07:30', endTime: '08:10', remarks: null, status: 'missed', rosterId: null, editedByHand: false };
const fromRoster: DutyAssignment = { ...one, id: 'a2', dutyDate: '2026-12-02', staffUserId: 'u2', staffName: 'Ravi Nair', status: 'scheduled', rosterId: 'r1' };
const handEdited: DutyAssignment = { ...fromRoster, id: 'a3', dutyDate: '2026-12-03', staffUserId: 'u6', staffName: 'Priya Sharma', editedByHand: true };
const rosters = [{ id: 'r1', title: 'Monday gate rota' }, { id: 'r2', title: 'Daily lunch hall' }];
const data = () => ({ '/duty-assignments': [{ ...one }], '/duty-types': types.map((t) => ({ ...t })), '/duty-rosters': rosters.map((r) => ({ ...r })) });
const withRoster = () => ({ ...data(), '/duty-assignments': [{ ...one }, { ...fromRoster }, { ...handEdited }] });

describe('duty assignments', () => {
  it('lists who is on which duty, with the status as a word', async () => {
    mountDuty('/duty-assignments', allOf('duty_assignments'), data());
    const row = (await screen.findByText('Kavita Rao')).closest('tr')!;
    expect(within(row).getByText('Morning gate duty')).toBeInTheDocument();
    expect(within(row).getByText('Missed')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Edit Morning gate duty for Kavita Rao on 2026-12-01' })).toBeInTheDocument();
  });

  it('assigns a staff member found through the colleagues lookup', async () => {
    const { calls } = mountDuty('/duty-assignments', allOf('duty_assignments'), data());
    await userEvent.click(await screen.findByRole('button', { name: 'Add duty assignment' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add duty assignment' });
    fireEvent.change(within(sheet).getByLabelText('Date *'), { target: { value: '2026-12-02' } });
    await within(sheet).findByRole('option', { name: 'Morning gate duty' });
    await userEvent.selectOptions(within(sheet).getByLabelText('Duty *'), 't1');
    await userEvent.type(within(sheet).getByLabelText('On duty *'), 'ra');
    await within(sheet).findByRole('option', { name: 'Ravi Nair (Teacher)' });
    await userEvent.selectOptions(within(sheet).getByLabelText('On duty results'), 'u2');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/duty-assignments')).toBe(true));
    expect(calls.some((c) => c.path === '/colleagues' && c.query.get('q') === 'ra')).toBe(true);
    expect(calls.find((c) => c.method === 'POST' && c.path === '/duty-assignments')!.body).toEqual({ dutyDate: '2026-12-02', dutyTypeId: 't1', staffUserId: 'u2', startTime: null, endTime: null, remarks: null, status: 'scheduled' });
  });

  it('opens an assignment naming the person on duty, without looking them up again', async () => {
    const { calls } = mountDuty('/duty-assignments', allOf('duty_assignments'), data());
    await userEvent.click(await screen.findByRole('button', { name: /^Edit Morning gate duty/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit duty assignment' });
    expect(await within(sheet).findByPlaceholderText(/Chosen: Kavita Rao/)).toBeInTheDocument();
    expect(calls.some((c) => c.path.startsWith('/colleagues/'))).toBe(false);
  });

  it('stops the save when the end time is before the start time', async () => {
    const { calls } = mountDuty('/duty-assignments', allOf('duty_assignments'), data());
    await userEvent.click(await screen.findByRole('button', { name: /^Edit Morning gate duty/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit duty assignment' });
    fireEvent.change(within(sheet).getByLabelText('Ends'), { target: { value: '07:00' } });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText('End after the start time.')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
  });

  it('sends the date range filters to the server', async () => {
    const { calls } = mountDuty('/duty-assignments', allOf('duty_assignments'), data());
    await screen.findByText('Kavita Rao');
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-07' } });
    await waitFor(() => expect(calls.some((c) => c.path === '/duty-assignments' && c.query.get('fromDate') === '2026-12-01' && c.query.get('toDate') === '2026-12-07')).toBe(true));
  });

  it('shows the list read-only to someone who may only view it', async () => {
    mountDuty('/duty-assignments', ['aca.duty_assignments.view'], data());
    expect(await screen.findByText('Kavita Rao')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add duty assignment' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
  });

  it('is not available without the view permission', async () => {
    mountDuty('/duty-assignments', ['aca.duty_types.view'], data());
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
  });

  it('marks assignments a roster made with a "From roster" badge, and not those entered by hand', async () => {
    mountDuty('/duty-assignments', allOf('duty_assignments'), withRoster());
    const generated = (await screen.findByText('Ravi Nair')).closest('tr')!;
    expect(within(generated).getByText('From roster')).toBeInTheDocument();
    expect(within((await screen.findByText('Kavita Rao')).closest('tr')!).queryByText('From roster')).not.toBeInTheDocument();
  });

  it('tells the editor that saving a roster-made assignment by hand stops the roster from changing it', async () => {
    mountDuty('/duty-assignments', allOf('duty_assignments'), withRoster());
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Morning gate duty for Ravi Nair on 2026-12-02' }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit duty assignment' });
    expect(within(sheet).getByRole('note')).toHaveTextContent('Saving it by hand stops the roster from changing it.');
  });

  it('says a hand-edited roster assignment is already left alone, and shows no note on a manual one', async () => {
    mountDuty('/duty-assignments', allOf('duty_assignments'), withRoster());
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Morning gate duty for Priya Sharma on 2026-12-03' }));
    expect(within(await screen.findByRole('dialog', { name: 'Edit duty assignment' })).getByRole('note')).toHaveTextContent('changed by hand, so the roster leaves it alone');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Morning gate duty for Kavita Rao on 2026-12-01' }));
    await screen.findByRole('dialog', { name: 'Edit duty assignment' });
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('does not send the roster fields when an assignment is saved: the server owns them', async () => {
    const { calls } = mountDuty('/duty-assignments', allOf('duty_assignments'), withRoster());
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Morning gate duty for Ravi Nair on 2026-12-02' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Edit duty assignment' })).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true));
    const body = calls.find((c) => c.method === 'PUT')!.body!;
    expect(body).not.toHaveProperty('rosterId');
    expect(body).not.toHaveProperty('editedByHand');
  });

  it('filters the list by the roster that made the assignments', async () => {
    const { calls } = mountDuty('/duty-assignments', allOf('duty_assignments'), withRoster());
    await screen.findByText('Ravi Nair');
    await screen.findByRole('option', { name: 'Monday gate rota' });
    await userEvent.selectOptions(screen.getByLabelText('Rosters'), 'r1');
    await waitFor(() => expect(calls.some((c) => c.path === '/duty-assignments' && c.query.get('rosterId') === 'r1')).toBe(true));
    await waitFor(() => expect(screen.queryByText('Kavita Rao')).not.toBeInTheDocument());
    expect(screen.getByText('Ravi Nair')).toBeInTheDocument();
  });
});
