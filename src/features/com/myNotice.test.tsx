import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { json, mountCom, type Call } from './fakeCom';

const circular = { id: 'c1', title: 'Annual day', body: 'Annual day is on 14 December.\nWear house colours.', summary: 'Annual day, 14 Dec', importance: 'urgent', sentAt: '2026-12-01T04:30:00Z', readAt: null };
const FAMILY = ['slf.today_view.view'];
const MODULES = ['com', 'slf'];

function mount(at: string, permissions: string[], answer: (path: string) => Response | undefined) {
  return mountCom(at, { permissions, data: {}, extra: answer, modules: MODULES });
}
const asked = (calls: Call[], path: string) => calls.some((c) => c.method === 'GET' && c.path === path);

describe('a circular sent to me (/me/circulars/:id)', () => {
  it('shows the title, when it was sent, the summary, the importance and the full text', async () => {
    const { calls } = mount('/me/circulars/c1', FAMILY, (p) => (p === '/me/circulars/c1' ? json(200, circular) : undefined));
    expect(await screen.findByRole('heading', { name: 'Annual day' })).toBeInTheDocument();
    expect(screen.getByText('Annual day, 14 Dec')).toBeInTheDocument();
    expect(screen.getByText('Urgent')).toBeInTheDocument();
    expect(screen.getByText(/Wear house colours\./)).toBeInTheDocument();
    expect(screen.getByText(/^Sent /)).toBeInTheDocument();
    expect(asked(calls, '/me/circulars/c1')).toBe(true);
  });

  it('says "not available" on 404 and says nothing else about why', async () => {
    mount('/me/circulars/zzz', FAMILY, (p) => (p === '/me/circulars/zzz' ? json(404, { code: 'not_found' }) : undefined));
    expect(await screen.findByText('This circular is not available.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /All notifications/ })).toBeInTheDocument();
  });

  it('says so on a 403 from the server', async () => {
    mount('/me/circulars/c1', FAMILY, (p) => (p === '/me/circulars/c1' ? json(403, { code: 'forbidden' }) : undefined));
    expect(await screen.findByText('You do not have access to read this.')).toBeInTheDocument();
  });

  it('shows a retry when the server fails', async () => {
    mount('/me/circulars/c1', FAMILY, (p) => (p === '/me/circulars/c1' ? json(500, { code: 'internal' }) : undefined));
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
  });
});

describe('an instant message sent to me (/me/instant-messages/:id)', () => {
  const message = { id: 'm1', title: '', body: 'Bus 4 is late today.', sentAt: '2026-12-01T04:30:00Z', readAt: null };
  it('shows the text, the fallback headline, and no importance or summary', async () => {
    const { calls } = mount('/me/instant-messages/m1', FAMILY, (p) => (p === '/me/instant-messages/m1' ? json(200, message) : undefined));
    expect(await screen.findByRole('heading', { name: 'New message' })).toBeInTheDocument();
    expect(screen.getByText('Bus 4 is late today.')).toBeInTheDocument();
    expect(screen.queryByText('Urgent')).not.toBeInTheDocument();
    expect(asked(calls, '/me/instant-messages/m1')).toBe(true);
  });
  it('says "not available" on 404', async () => {
    mount('/me/instant-messages/zzz', FAMILY, (p) => (p === '/me/instant-messages/zzz' ? json(404, { code: 'not_found' }) : undefined));
    expect(await screen.findByText('This message is not available.')).toBeInTheDocument();
  });
});
