import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { json, mountCom, type Call } from './fakeCom';
import { formatBytes, photoProblem, type AlbumPhoto, type GalleryAlbum, type GalleryDetail } from './gallery';

const album: GalleryAlbum = { id: 'a1', code: 'ALB-000041', title: 'Sports day 2026', category: 'Sports day', eventName: null, eventDate: '2026-11-14', endsOn: null, venue: 'School ground', description: 'Track events.', classNames: [], photoCount: 2, coverPhotoId: 'p1', state: 'published' };
const other: GalleryAlbum = { ...album, id: 'a2', code: 'ALB-000042', title: 'Science fair', photoCount: 0, coverPhotoId: null, state: 'draft' };
const photo = (id: string, caption: string | null): AlbumPhoto => ({ id, albumId: 'a1', caption, contentType: 'image/jpeg', sizeBytes: 1000, addedAt: '2026-11-15T04:30:00Z', addedByName: 'Asha Verma' });

interface Setup {
  albums?: GalleryAlbum[];
  photos?: AlbumPhoto[];
  fail?: boolean;
  missing?: boolean;
  confirm?: { status: number; code: string };
  /** Answer 403 gallery_disabled on every gallery call whose path ends with one of these (or all, when true). */
  off?: true | string[];
  settings?: { photosEnabled: boolean };
  /** What the server says it stored after the confirm (the clean copy). */
  storedBytes?: number;
}
const OFF = { code: 'gallery_disabled', detail: 'Photos are turned off.' };
function server(s: Setup = {}) {
  const photos = s.photos ?? [photo('p1', 'Relay race'), photo('p2', null)];
  const settings = { ...(s.settings ?? { photosEnabled: true }) };
  return (path: string, method: string, body?: Record<string, unknown>): Response | undefined => {
    if (path === '/gallery-settings') {
      if (method === 'PUT') Object.assign(settings, body);
      return json(200, settings);
    }
    if (s.off && (s.off === true ? /^\/(gallery|albums\/a1\/photos)/.test(path) : s.off.some((x) => path.endsWith(x)))) return json(403, OFF);
    if (path === '/gallery') return s.fail ? json(500, { code: 'internal', detail: 'The albums could not be loaded.' }) : json(200, { items: s.albums ?? [album, other], page: { number: 1, size: 24, total: (s.albums ?? [album, other]).length } });
    if (path === '/gallery/a1') return s.missing ? json(404, { code: 'not_found' }) : json(200, { ...album, photoCount: photos.length, photos } satisfies GalleryDetail);
    const link = /^\/gallery\/a1\/photos\/([^/]+)\/link$/.exec(path);
    if (link) return json(200, { url: `https://files.example/${link[1]}?sig=1`, contentType: 'image/jpeg', expiresAt: '2099-01-01T00:00:00Z' });
    if (path === '/albums/a1/photos/upload' && method === 'POST') return json(201, { fileId: 'f1', uploadUrl: 'https://storage.example/put/f1', headers: { 'Content-Type': 'image/jpeg' }, expiresAt: '2099-01-01T00:00:00Z' });
    if (path === '/albums/a1/photos' && method === 'POST') {
      if (s.confirm) return json(s.confirm.status, { code: s.confirm.code, detail: 'Refused.' });
      photos.push({ ...photo('p3', null), sizeBytes: s.storedBytes ?? 1000 });
      return json(201, { ...photo('p3', null), sizeBytes: s.storedBytes ?? 1000 });
    }
    const del = /^\/albums\/a1\/photos\/([^/]+)$/.exec(path);
    if (del && method === 'DELETE') {
      photos.splice(photos.findIndex((p) => p.id === del[1]), 1);
      return new Response(null, { status: 204 });
    }
    return undefined;
  };
}
const mount = (at: string, permissions: string[], s?: Setup) => {
  const handler = server(s);
  return mountCom(at, { permissions, data: {}, modules: ['com', 'iam'], extra: (path, method, body) => handler(path, method, body) });
};
const VIEW = ['com.gallery.view'];
const STAFF = ['com.gallery.view', 'com.albums.edit'];
const has = (calls: Call[], method: string, path: string) => calls.some((c) => c.method === method && c.path === path);

afterEach(() => vi.unstubAllGlobals());

describe('gallery rules', () => {
  it('accepts JPEG and PNG up to 10 MB only, and refuses WebP', () => {
    expect(photoProblem({ type: 'image/jpeg', size: 10 * 1024 * 1024 })).toBeNull();
    expect(photoProblem({ type: 'image/png', size: 10 })).toBeNull();
    expect(photoProblem({ type: 'image/webp', size: 10 })).toMatch(/JPEG or PNG.*WebP is not accepted/);
    expect(photoProblem({ type: 'image/gif', size: 10 })).toMatch(/JPEG or PNG/);
    expect(formatBytes(1536 * 1024)).toBe('1.5 MB');
    expect(formatBytes(500)).toBe('1 KB');
    expect(photoProblem({ type: 'image/png', size: 10 * 1024 * 1024 + 1 })).toMatch(/10 MB/);
    expect(photoProblem({ type: 'image/png', size: 0 })).toMatch(/empty/);
  });
});

describe('gallery grid', () => {
  it('lists albums with their cover, date, category and photo count', async () => {
    const { calls } = mount('/gallery', VIEW);
    const card = (await screen.findByRole('button', { name: 'Open Sports day 2026' })).closest('li')!;
    expect(within(card).getByText('14 Nov 2026 · Sports day')).toBeInTheDocument();
    expect(within(card).getByText('2 photos')).toBeInTheDocument();
    await waitFor(() => expect(card.querySelector('img')).toHaveAttribute('src', 'https://files.example/p1?sig=1'));
    expect(has(calls, 'GET', '/gallery/a1/photos/p1/link')).toBe(true);
    expect(calls.filter((c) => c.path.endsWith('/link')).every((c) => c.query.get('variant') === 'thumbnail')).toBe(true);
    expect(within((await screen.findByRole('button', { name: 'Open Science fair' })).closest('li')!).getByText('Draft')).toBeInTheDocument();
  });

  it('sends the category to the server', async () => {
    const { calls } = mount('/gallery', VIEW);
    await screen.findByRole('button', { name: 'Open Science fair' });
    await userEvent.type(screen.getByLabelText('Category'), 'Sports day');
    await waitFor(() => expect(calls.some((c) => c.path === '/gallery' && c.query.get('category') === 'Sports day')).toBe(true));
  });

  it('shows an empty state, an error with Try again, and not available without permission', async () => {
    mount('/gallery', VIEW, { albums: [] });
    expect(await screen.findByText(/No albums to see yet/)).toBeInTheDocument();
  });
  it('shows an error with Try again', async () => {
    mount('/gallery', VIEW, { fail: true });
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
  it('says not available without com.gallery.view', async () => {
    mount('/gallery', ['com.albums.view']);
    expect(await screen.findByText(/Not available/)).toBeInTheDocument();
  });
});

describe('gallery album', () => {
  it('shows the photos, fetching a 5-minute thumbnail link for each', async () => {
    const { calls } = mount('/gallery/a1', VIEW);
    expect(await screen.findByRole('heading', { name: 'Sports day 2026' })).toBeInTheDocument();
    await waitFor(() => expect(has(calls, 'GET', '/gallery/a1/photos/p2/link')).toBe(true));
    expect(screen.getByRole('button', { name: 'Open Relay race' })).toBeInTheDocument();
    expect(calls.filter((c) => c.path.endsWith('/link')).every((c) => c.query.get('variant') === 'thumbnail')).toBe(true);
  });

  it('asks for the full photo only when the viewer opens, and not again after it closes', async () => {
    const { calls } = mount('/gallery/a1', VIEW);
    await userEvent.click(await screen.findByRole('button', { name: 'Open Relay race' }));
    const dialog = await screen.findByRole('dialog', { name: 'Relay race' });
    await waitFor(() => expect(within(dialog).getByRole('img')).toHaveAttribute('src', 'https://files.example/p1?sig=1'));
    expect(calls.filter((c) => c.path === '/gallery/a1/photos/p1/link' && c.query.get('variant') === 'full')).toHaveLength(1);
    expect(within(dialog).getByText(/1 KB/)).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: 'Open Relay race' }));
    await screen.findByRole('dialog', { name: 'Relay race' });
    await waitFor(() => expect(calls.filter((c) => c.query.get('variant') === 'full' && c.path.includes('/p1/'))).toHaveLength(2));
  });

  it('gives a view-only person no way to add or remove photos', async () => {
    mount('/gallery/a1', VIEW);
    await userEvent.click(await screen.findByRole('button', { name: 'Open Relay race' }));
    await screen.findByRole('dialog', { name: 'Relay race' });
    expect(screen.queryByRole('button', { name: 'Add photos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove photo' })).not.toBeInTheDocument();
  });

  it('says the album is not available on a 404', async () => {
    mount('/gallery/a1', VIEW, { missing: true });
    expect(await screen.findByText(/This album is not available/)).toBeInTheDocument();
  });

  it('shows an empty album with the next step for staff', async () => {
    mount('/gallery/a1', STAFF, { photos: [] });
    expect(await screen.findByText(/No photos in this album yet\. Use “Add photos”/)).toBeInTheDocument();
  });

  it('uploads in three steps: signed link, PUT to storage without our token, then confirm', async () => {
    const put = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', put);
    const { calls } = mount('/gallery/a1', STAFF);
    await screen.findByRole('heading', { name: 'Sports day 2026' });
    const file = new File([new Uint8Array(2048)], 'race.jpg', { type: 'image/jpeg' });
    await userEvent.upload(screen.getByLabelText('Choose photos to add'), file);
    await waitFor(() => expect(has(calls, 'POST', '/albums/a1/photos')).toBe(true));
    expect(calls.find((c) => c.path === '/albums/a1/photos/upload')!.body).toEqual({ contentType: 'image/jpeg', sizeBytes: 2048 });
    expect(put).toHaveBeenCalledTimes(1);
    const [url, init] = put.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://storage.example/put/f1');
    expect(init.method).toBe('PUT');
    expect(init.headers).toEqual({ 'Content-Type': 'image/jpeg' });
    expect(calls.find((c) => c.method === 'POST' && c.path === '/albums/a1/photos')!.body).toEqual({ fileId: 'f1' });
    expect((await screen.findAllByText('1 photo added (1 KB stored).')).length).toBeGreaterThan(0);
  });

  it('refuses a GIF without calling the server', async () => {
    const { calls } = mount('/gallery/a1', STAFF);
    await screen.findByRole('heading', { name: 'Sports day 2026' });
    const input = screen.getByLabelText('Choose photos to add') as HTMLInputElement;
    // the file picker filters by type; a dropped or pasted file does not, so the screen checks too
    await userEvent.upload(input, new File(['x'], 'spin.gif', { type: 'image/gif' }), { applyAccept: false });
    await waitFor(() => expect(document.body.textContent).toContain('spin.gif'));
    expect(has(calls, 'POST', '/albums/a1/photos/upload')).toBe(false);
  });

  it('says plainly when the album is full (409 album_full)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 200 })));
    mount('/gallery/a1', STAFF, { confirm: { status: 409, code: 'album_full' } });
    await screen.findByRole('heading', { name: 'Sports day 2026' });
    await userEvent.upload(screen.getByLabelText('Choose photos to add'), new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
    await waitFor(() => expect(document.body.textContent).toContain('already has 200 photos'));
  });

  it('removes a photo after a confirmation', async () => {
    const { calls } = mount('/gallery/a1', STAFF);
    await userEvent.click(await screen.findByRole('button', { name: 'Open Relay race' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Remove photo' }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(has(calls, 'DELETE', '/albums/a1/photos/p1')).toBe(true));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Open Relay race' })).not.toBeInTheDocument());
  });
});

describe('photos switched off (403 gallery_disabled)', () => {
  const MSG = /Photo gallery is turned off for your school/;
  it('says so on the grid, with no settings link for someone without the permission', async () => {
    mount('/gallery', VIEW, { off: true });
    expect(await screen.findByText(MSG)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /settings/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });
  it('links staff who may see institute settings to the switch', async () => {
    mount('/gallery', [...VIEW, 'iam.institute_settings.view'], { off: true });
    expect(await screen.findByRole('link', { name: 'Open photo gallery settings' })).toHaveAttribute('href', '/gallery-settings');
  });
  it('says so when an album is opened', async () => {
    mount('/gallery/a1', VIEW, { off: true });
    expect(await screen.findByText(MSG)).toBeInTheDocument();
  });
  it('says so when the school turns photos off while an album is open (photo link)', async () => {
    mount('/gallery/a1', VIEW, { off: ['/link'] });
    expect(await screen.findByText(MSG)).toBeInTheDocument();
  });
  it('says so when starting an upload is refused', async () => {
    const put = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', put);
    mount('/gallery/a1', STAFF, { off: ['/upload'] });
    await screen.findByRole('heading', { name: 'Sports day 2026' });
    await userEvent.upload(screen.getByLabelText('Choose photos to add'), new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
    expect((await screen.findAllByText(MSG)).length).toBeGreaterThan(0);
    expect(put).not.toHaveBeenCalled();
  });
  it('says so when confirming an upload is refused', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 200 })));
    mount('/gallery/a1', STAFF, { confirm: { status: 403, code: 'gallery_disabled' } });
    await screen.findByRole('heading', { name: 'Sports day 2026' });
    await userEvent.upload(screen.getByLabelText('Choose photos to add'), new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
    expect((await screen.findAllByText(MSG)).length).toBeGreaterThan(0);
  });
});

describe('gallery settings', () => {
  it('shows the switch to an Admin and saves it with PUT /gallery-settings', async () => {
    const { calls } = mount('/gallery-settings', ['iam.institute_settings.view', 'iam.institute_settings.manage'], { settings: { photosEnabled: false } });
    const sw = await screen.findByRole('switch', { name: /Photo gallery is off/ });
    expect(sw).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.click(sw);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT' && c.path === '/gallery-settings')?.body).toEqual({ photosEnabled: true }));
    expect(await screen.findByRole('switch', { name: /Photo gallery is on/ })).toBeChecked();
  });
  it('is read-only with view only', async () => {
    mount('/gallery-settings', ['iam.institute_settings.view']);
    const sw = await screen.findByRole('switch');
    expect(sw).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    expect(screen.getByText(/Only the Admin or the Principal/)).toBeInTheDocument();
  });
  it('is not available without iam.institute_settings.view', async () => {
    const { calls } = mount('/gallery-settings', ['com.gallery.view']);
    expect(await screen.findByText(/Not available/)).toBeInTheDocument();
    expect(has(calls, 'GET', '/gallery-settings')).toBe(false);
  });
});
