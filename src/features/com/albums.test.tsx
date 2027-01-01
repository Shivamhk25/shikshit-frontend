import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { parseTags, validateAlbum, type Album } from './albums';
import { allOf, mountCom } from './fakeCom';

const sports: Album = {
  id: 'a1', code: 'ALB-000041', title: 'Sports day 2026', category: 'Sports day', description: null, eventName: 'Annual sports day', eventDate: '2026-11-14', endsOn: null, venue: null,
  audience: 'institute', tags: ['sports'], classIds: [], classNames: [], photoCount: 48, state: 'published', liveOn: '2026-11-15T04:30:00Z', createdByName: 'Asha',
};
const fair: Album = { ...sports, id: 'a2', code: 'ALB-000042', title: 'Science fair', audience: 'classes', classIds: ['c1'], classNames: ['Class 5'], photoCount: 0, state: 'draft', liveOn: null, tags: [] };
const rows = () => [{ ...sports }, { ...fair }];
const P = '/albums';
const posted = (calls: { method: string; path: string }[]) => calls.some((c) => c.method === 'POST' && c.path === P);

describe('albums rules', () => {
  it('reads tags as a de-duplicated list', () => {
    expect(parseTags(' sports, house ,sports,,')).toEqual(['sports', 'house']);
  });
  it('refuses an end before the start, classes without a class, and too many or too long tags', () => {
    expect(validateAlbum({ eventDate: '2026-11-14', endsOn: '2026-11-13', audience: 'staff' }).endsOn).toBeTruthy();
    expect(validateAlbum({ eventDate: '2026-11-14', endsOn: '2026-11-14', audience: 'staff' }).endsOn).toBeUndefined();
    expect(validateAlbum({ audience: 'classes', classIds: '' }).classIds).toBeTruthy();
    expect(validateAlbum({ audience: 'staff', tags: 'a,b,c,d,e,f,g,h,i,j,k' }).tags).toBe('Use at most 10 tags.');
    expect(validateAlbum({ audience: 'staff', tags: 'x'.repeat(41) }).tags).toBeTruthy();
  });
});

describe('albums', () => {
  it('lists albums with code, dates, photos, audience and state', async () => {
    mountCom(P, { permissions: allOf('albums'), data: { [P]: rows() } });
    const row = (await screen.findByText('Sports day 2026')).closest('tr')!;
    expect(within(row).getByText('ALB-000041')).toBeInTheDocument();
    expect(within(row).getByText('14 Nov 2026')).toBeInTheDocument();
    expect(within(row).getByText('48')).toBeInTheDocument();
    expect(within(row).getByText('Published')).toBeInTheDocument();
    const other = (await screen.findByText('Science fair')).closest('tr')!;
    expect(within(other).getByText('Classes: Class 5')).toBeInTheDocument();
    expect(within(other).getByText('Draft')).toBeInTheDocument();
  });

  it('hides write controls from a view-only role', async () => {
    mountCom(P, { permissions: ['com.albums.view'], data: { [P]: rows() } });
    await screen.findByText('Science fair');
    expect(screen.queryByRole('button', { name: 'Add album' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Edit|Delete) / })).not.toBeInTheDocument();
  });

  it('says not available without com.albums.view', async () => {
    mountCom(P, { permissions: allOf('circulars'), data: { [P]: rows() } });
    expect(await screen.findByText(/Not available/)).toBeInTheDocument();
  });

  it('shows empty and error states', async () => {
    mountCom(P, { permissions: allOf('albums'), data: { [P]: [] } });
    expect(await screen.findByText(/No albums yet\./)).toBeInTheDocument();
  });

  it('shows an error with Try again', async () => {
    mountCom(P, { permissions: allOf('albums'), data: { [P]: [] }, fail: [P] });
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('adds a staff-only draft album, sending exactly the contract fields', async () => {
    const { calls } = mountCom(P, { permissions: allOf('albums'), data: { [P]: rows() } });
    await userEvent.click(await screen.findByRole('button', { name: 'Add album' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add album' });
    await userEvent.type(within(sheet).getByLabelText('Title *'), 'Staff picnic');
    fireEvent.change(within(sheet).getByLabelText('Date *'), { target: { value: '2026-12-10' } });
    await userEvent.type(within(sheet).getByLabelText('Tags'), 'staff, picnic');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(posted(calls)).toBe(true));
    expect(calls.find((c) => c.method === 'POST' && c.path === P)!.body).toEqual({
      title: 'Staff picnic', category: null, description: null, eventName: null, eventDate: '2026-12-10', endsOn: null, venue: null, audience: 'staff', tags: ['staff', 'picnic'], classIds: [], state: 'draft',
    });
  });

  it('asks for a class when the audience is classes, then sends the class ids', async () => {
    const { calls } = mountCom(P, { permissions: allOf('albums'), data: { [P]: rows() } });
    await userEvent.click(await screen.findByRole('button', { name: 'Add album' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add album' });
    await userEvent.type(within(sheet).getByLabelText('Title *'), 'Class trip');
    fireEvent.change(within(sheet).getByLabelText('Date *'), { target: { value: '2026-12-12' } });
    await userEvent.selectOptions(within(sheet).getByLabelText('Who may see it *'), 'classes');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText('Choose at least one class.')).toBeInTheDocument();
    expect(posted(calls)).toBe(false);
    await userEvent.click(await within(sheet).findByRole('checkbox', { name: 'Class 6' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(posted(calls)).toBe(true));
    expect(calls.find((c) => c.method === 'POST' && c.path === P)!.body).toMatchObject({ audience: 'classes', classIds: ['c2'] });
  });

  it('stops an end date before the event date and sends nothing', async () => {
    const { calls } = mountCom(P, { permissions: allOf('albums'), data: { [P]: rows() } });
    await userEvent.click(await screen.findByRole('button', { name: 'Add album' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add album' });
    await userEvent.type(within(sheet).getByLabelText('Title *'), 'Camp');
    fireEvent.change(within(sheet).getByLabelText('Date *'), { target: { value: '2026-12-12' } });
    fireEvent.change(within(sheet).getByLabelText('Ends'), { target: { value: '2026-12-10' } });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText('The last day cannot be before the event date.')).toBeInTheDocument();
    expect(posted(calls)).toBe(false);
  });

  it('edits an album, keeping its classes', async () => {
    const { calls } = mountCom(P, { permissions: allOf('albums'), data: { [P]: rows() } });
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Science fair' }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit album' });
    expect(await within(sheet).findByRole('checkbox', { name: 'Class 5' })).toBeChecked();
    await userEvent.selectOptions(within(sheet).getByLabelText('State *'), 'published');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT' && c.path === `${P}/a2`)).toBe(true));
    expect(calls.find((c) => c.method === 'PUT')!.body).toMatchObject({ state: 'published', classIds: ['c1'], audience: 'classes' });
  });

  it('links each album to its photos in the gallery for people who may see the gallery', async () => {
    mountCom(P, { permissions: [...allOf('albums'), 'com.gallery.view'], data: { [P]: rows() } });
    const row = (await screen.findByText('Science fair')).closest('tr')!;
    expect(within(row).getByRole('link', { name: 'Photos Science fair' })).toHaveAttribute('href', '/gallery/a2');
  });

  it('sends the state filter to the server', async () => {
    const { calls } = mountCom(P, { permissions: allOf('albums'), data: { [P]: rows() } });
    await screen.findByText('Science fair');
    await userEvent.selectOptions(screen.getByLabelText('State'), 'draft');
    await waitFor(() => expect(calls.some((c) => c.path === P && c.query.get('state') === 'draft')).toBe(true));
  });
});
