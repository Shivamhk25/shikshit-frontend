import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { allOf, mountCom } from './fakeCom';
import type { Circular } from './circulars';

const base: Circular = {
  id: 'c1', title: 'Annual day', body: 'Annual day is on 14 December.', summary: 'Annual day, 14 Dec', importance: 'important', sendAt: null, channels: ['in_app'],
  audienceKind: 'everyone', audienceIds: [], status: 'draft', sentAt: null, reachedCount: 0,
};
const sent: Circular = { ...base, id: 'c2', title: 'Fee reminder', status: 'sent', sentAt: '2026-12-01T04:30:00Z', reachedCount: 412, importance: 'urgent', channels: ['in_app', 'email'] };
const scheduled: Circular = { ...base, id: 'c3', title: 'Holiday notice', status: 'scheduled', sendAt: '2099-01-01T04:30:00Z' };
const rows = () => [{ ...base }, { ...sent }, { ...scheduled }];
const rowOf = async (name: string) => (await screen.findByText(name)).closest('tr')!;

describe('circulars', () => {
  it('lists circulars with how loud, channels, status and who was reached', async () => {
    mountCom('/circulars', { permissions: allOf('circulars'), data: { '/circulars': rows() } });
    const row = await rowOf('Fee reminder');
    expect(within(row).getByText('Urgent')).toBeInTheDocument();
    expect(within(row).getByText('In the app, Email')).toBeInTheDocument();
    expect(within(row).getByText('Sent')).toBeInTheDocument();
    expect(within(row).getByText('412')).toBeInTheDocument();
    expect(within(await rowOf('Annual day')).getByText('Draft')).toBeInTheDocument();
    expect(within(await rowOf('Holiday notice')).getByText('Scheduled')).toBeInTheDocument();
  });

  it('offers Edit and Send only on a draft, and Delete on anything not yet sent', async () => {
    mountCom('/circulars', { permissions: allOf('circulars'), data: { '/circulars': rows() } });
    const draft = await rowOf('Annual day');
    expect(within(draft).getByRole('button', { name: 'Edit Annual day' })).toBeInTheDocument();
    expect(within(draft).getByRole('button', { name: 'Send Annual day' })).toBeInTheDocument();
    const wait = await rowOf('Holiday notice');
    expect(within(wait).queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
    expect(within(wait).queryByRole('button', { name: /^Send/ })).not.toBeInTheDocument();
    expect(within(wait).getByRole('button', { name: 'Delete Holiday notice' })).toBeInTheDocument();
    const done = await rowOf('Fee reminder');
    expect(within(done).queryByRole('button', { name: /^(Edit|Send|Delete)/ })).not.toBeInTheDocument();
  });

  it('shows a view-only role no add, edit, send or delete controls', async () => {
    mountCom('/circulars', { permissions: ['com.circulars.view'], data: { '/circulars': rows() } });
    await screen.findByText('Annual day');
    expect(screen.queryByRole('button', { name: 'Add circular' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Edit|Send|Delete) / })).not.toBeInTheDocument();
  });

  it('says not available to a role without com.circulars.view', async () => {
    mountCom('/circulars', { permissions: ['com.instant_messages.view'], data: { '/circulars': rows() } });
    expect(await screen.findByText(/Not available/)).toBeInTheDocument();
  });

  it('says not available when the school has no communication module', async () => {
    mountCom('/circulars', { permissions: allOf('circulars'), data: { '/circulars': rows() }, modules: ['aca'] });
    expect(await screen.findByText(/Not available/)).toBeInTheDocument();
  });

  it('shows an empty state with the next step', async () => {
    mountCom('/circulars', { permissions: allOf('circulars'), data: { '/circulars': [] } });
    expect(await screen.findByText(/No circulars yet\./)).toBeInTheDocument();
  });

  it('shows an error with Try again when the list cannot be loaded', async () => {
    mountCom('/circulars', { permissions: allOf('circulars'), data: { '/circulars': [] }, fail: ['/circulars'] });
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('adds a circular for everyone, sending exactly the contract fields', async () => {
    const { calls } = mountCom('/circulars', { permissions: allOf('circulars'), data: { '/circulars': rows() } });
    await userEvent.click(await screen.findByRole('button', { name: 'Add circular' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add circular' });
    await userEvent.type(within(sheet).getByLabelText('Title *'), 'Sports day');
    await userEvent.type(within(sheet).getByLabelText('The notice *'), 'Sports day is on Friday.');
    expect(await within(sheet).findByRole('checkbox', { name: /In the app/ })).toBeChecked();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/circulars')).toBe(true));
    expect(calls.find((c) => c.method === 'POST' && c.path === '/circulars')!.body).toEqual({ title: 'Sports day', body: 'Sports day is on Friday.', summary: null, importance: 'normal', sendAt: null, channels: ['in_app'], audienceKind: 'everyone', audienceIds: [] });
  });

  it('disables email when the school has no mail server, and says so', async () => {
    mountCom('/circulars', { permissions: allOf('circulars'), data: { '/circulars': rows() } });
    await userEvent.click(await screen.findByRole('button', { name: 'Add circular' }));
    const email = await screen.findByRole('checkbox', { name: /Email/ });
    expect(email).toBeDisabled();
    expect(screen.getByText('(not set up for this school)')).toBeInTheDocument();
  });

  it('asks for at least one role, then sends the chosen role ids', async () => {
    const { calls } = mountCom('/circulars', { permissions: allOf('circulars'), data: { '/circulars': rows() } });
    await userEvent.click(await screen.findByRole('button', { name: 'Add circular' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add circular' });
    await userEvent.type(within(sheet).getByLabelText('Title *'), 'Staff meeting');
    await userEvent.type(within(sheet).getByLabelText('The notice *'), 'Meeting at 3.');
    await userEvent.selectOptions(within(sheet).getByLabelText('Who is this for? *'), 'roles');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText('Choose at least one role.')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST' && c.path === '/circulars')).toBe(false);
    await userEvent.click(await within(sheet).findByRole('checkbox', { name: 'Teacher' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/circulars')).toBe(true));
    expect(calls.find((c) => c.method === 'POST' && c.path === '/circulars')!.body).toMatchObject({ audienceKind: 'roles', audienceIds: ['r1'] });
  });

  it('clears the chosen ids when the audience kind changes', async () => {
    const { calls } = mountCom('/circulars', { permissions: allOf('circulars'), data: { '/circulars': rows() } });
    await userEvent.click(await screen.findByRole('button', { name: 'Add circular' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add circular' });
    await userEvent.type(within(sheet).getByLabelText('Title *'), 'Notice');
    await userEvent.type(within(sheet).getByLabelText('The notice *'), 'Text.');
    await userEvent.selectOptions(within(sheet).getByLabelText('Who is this for? *'), 'roles');
    await userEvent.click(await within(sheet).findByRole('checkbox', { name: 'Teacher' }));
    await userEvent.selectOptions(within(sheet).getByLabelText('Who is this for? *'), 'class_sections');
    expect(await within(sheet).findByRole('checkbox', { name: 'Class 5 A (2026-27)' })).not.toBeChecked();
    await userEvent.click(within(sheet).getByRole('checkbox', { name: 'Class 5 B (2026-27)' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/circulars')).toBe(true));
    expect(calls.find((c) => c.method === 'POST' && c.path === '/circulars')!.body).toMatchObject({ audienceKind: 'class_sections', audienceIds: ['cs2'] });
  });

  it('sends a draft after a confirmation and tells how many people it reached', async () => {
    const { calls } = mountCom('/circulars', { permissions: allOf('circulars'), data: { '/circulars': rows() } });
    await userEvent.click(await screen.findByRole('button', { name: 'Send Annual day' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/After that it cannot be changed or deleted/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/circulars/c1/publish')).toBe(true));
    expect(await screen.findAllByText('Circular sent to 12 people.')).not.toHaveLength(0);
  });

  it('says in plain words that email is not set up when publishing is refused', async () => {
    mountCom('/circulars', { permissions: allOf('circulars'), data: { '/circulars': rows() }, refuse: { suffix: '/publish', status: 409, code: 'channel_unavailable' } });
    await userEvent.click(await screen.findByRole('button', { name: 'Send Annual day' }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send' }));
    expect(await within(dialog).findByText(/Email is not set up for this school yet/)).toBeInTheDocument();
  });

  it('explains a 404 on send: a teacher may send only the notices they wrote', async () => {
    mountCom('/circulars', { permissions: allOf('circulars'), data: { '/circulars': rows() }, refuse: { suffix: '/publish', status: 404, code: 'not_found' } });
    await userEvent.click(await screen.findByRole('button', { name: 'Send Annual day' }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send' }));
    expect(await within(dialog).findByText(/Teachers can change, send and delete only the notices they wrote/)).toBeInTheDocument();
  });

  it('opens a read-only detail with the notice', async () => {
    mountCom('/circulars', { permissions: ['com.circulars.view'], data: { '/circulars': rows() } });
    await userEvent.click(await screen.findByRole('button', { name: 'View Fee reminder' }));
    const sheet = await screen.findByRole('dialog', { name: 'Fee reminder' });
    expect(within(sheet).getByText('Annual day is on 14 December.')).toBeInTheDocument();
    expect(within(sheet).getByText('412 people')).toBeInTheDocument();
  });
});
