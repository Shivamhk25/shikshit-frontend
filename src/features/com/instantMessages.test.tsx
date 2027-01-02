import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { allOf, mountCom } from './fakeCom';
import type { InstantMessage } from './instantMessages';

const draft: InstantMessage = { id: 'm1', title: '', body: 'Bus 4 is late today.', sendAt: null, channels: ['in_app'], audienceKind: 'everyone', audienceIds: [], status: 'draft', sentAt: null, reachedCount: 0 };
const sent: InstantMessage = { ...draft, id: 'm2', title: 'Sports kit', body: 'Send the kit on Friday.', status: 'sent', sentAt: '2026-12-01T04:30:00Z', reachedCount: 268 };
const rows = () => [{ ...draft }, { ...sent }];
const P = '/instant-messages';
const post = (calls: { method: string; path: string }[]) => calls.some((c) => c.method === 'POST' && c.path === P);

describe('instant messages', () => {
  it('lists messages, naming an untitled one by its text, with status and reach', async () => {
    mountCom(P, { permissions: allOf('instant_messages'), data: { [P]: rows() } });
    expect(await screen.findByText('Bus 4 is late today.')).toBeInTheDocument();
    const row = (await screen.findByText('Sports kit')).closest('tr')!;
    expect(within(row).getByText('Sent')).toBeInTheDocument();
    expect(within(row).getByText('268')).toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: /^(Edit|Send|Delete)/ })).not.toBeInTheDocument();
  });

  it('offers Send and Edit on a draft only', async () => {
    mountCom(P, { permissions: allOf('instant_messages'), data: { [P]: rows() } });
    const row = (await screen.findByText('Bus 4 is late today.')).closest('tr')!;
    expect(within(row).getByRole('button', { name: 'Send Bus 4 is late today.' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Edit Bus 4 is late today.' })).toBeInTheDocument();
  });

  it('shows a view-only role no write controls', async () => {
    mountCom(P, { permissions: ['com.instant_messages.view'], data: { [P]: rows() } });
    await screen.findByText('Sports kit');
    expect(screen.queryByRole('button', { name: 'Add message' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Edit|Send|Delete) / })).not.toBeInTheDocument();
  });

  it('says not available without com.instant_messages.view', async () => {
    mountCom(P, { permissions: allOf('circulars'), data: { [P]: rows() } });
    expect(await screen.findByText(/Not available/)).toBeInTheDocument();
  });

  it('shows the empty state and the error state', async () => {
    mountCom(P, { permissions: allOf('instant_messages'), data: { [P]: [] } });
    expect(await screen.findByText(/No instant messages yet\./)).toBeInTheDocument();
  });

  it('shows an error with Try again', async () => {
    mountCom(P, { permissions: allOf('instant_messages'), data: { [P]: [] }, fail: [P] });
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('adds a message with no headline, sending exactly the contract fields (no summary, no importance)', async () => {
    const { calls } = mountCom(P, { permissions: allOf('instant_messages'), data: { [P]: rows() } });
    await userEvent.click(await screen.findByRole('button', { name: 'Add message' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add message' });
    await userEvent.type(within(sheet).getByLabelText('Message *'), 'School closes early today.');
    expect(await within(sheet).findByRole('checkbox', { name: /In the app/ })).toBeChecked();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(post(calls)).toBe(true));
    expect(calls.find((c) => c.method === 'POST' && c.path === P)!.body).toEqual({ title: '', body: 'School closes early today.', sendAt: null, channels: ['in_app'], audienceKind: 'everyone', audienceIds: [] });
  });

  it('will not save with no channel chosen', async () => {
    const { calls } = mountCom(P, { permissions: allOf('instant_messages'), data: { [P]: rows() } });
    await userEvent.click(await screen.findByRole('button', { name: 'Add message' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add message' });
    await userEvent.type(within(sheet).getByLabelText('Message *'), 'Hello');
    await userEvent.click(await within(sheet).findByRole('checkbox', { name: /In the app/ }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText('Choose at least one way for it to go.')).toBeInTheDocument();
    expect(post(calls)).toBe(false);
  });

  it('sends a draft to /instant-messages/{id}/publish and reports the reach', async () => {
    const { calls } = mountCom(P, { permissions: allOf('instant_messages'), data: { [P]: rows() } });
    await userEvent.click(await screen.findByRole('button', { name: 'Send Bus 4 is late today.' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === `${P}/m1/publish`)).toBe(true));
    expect((await screen.findAllByText('Message sent to 12 people.')).length).toBeGreaterThan(0);
  });

  it('schedules when the server says scheduled', async () => {
    mountCom(P, { permissions: allOf('instant_messages'), data: { [P]: rows() }, published: { status: 'scheduled', sendAt: '2099-01-01T04:30:00Z' } });
    await userEvent.click(await screen.findByRole('button', { name: 'Send Bus 4 is late today.' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Send' }));
    expect((await screen.findAllByText(/Message scheduled for 1 Jan 2099/)).length).toBeGreaterThan(0);
  });

  it('explains a 409 not_draft in plain words', async () => {
    mountCom(P, { permissions: allOf('instant_messages'), data: { [P]: rows() }, refuse: { suffix: '/publish', status: 409, code: 'not_draft' } });
    await userEvent.click(await screen.findByRole('button', { name: 'Send Bus 4 is late today.' }));
    const d = await screen.findByRole('alertdialog');
    await userEvent.click(within(d).getByRole('button', { name: 'Send' }));
    expect(await within(d).findByText(/Only a draft can be changed or sent/)).toBeInTheDocument();
  });

  it('explains a 404 on send: a teacher may send only the messages they wrote', async () => {
    mountCom(P, { permissions: allOf('instant_messages'), data: { [P]: rows() }, refuse: { suffix: '/publish', status: 404, code: 'not_found' } });
    await userEvent.click(await screen.findByRole('button', { name: 'Send Bus 4 is late today.' }));
    const d = await screen.findByRole('alertdialog');
    await userEvent.click(within(d).getByRole('button', { name: 'Send' }));
    expect(await within(d).findByText(/Teachers can change, send and delete only the notices they wrote/)).toBeInTheDocument();
  });
});
