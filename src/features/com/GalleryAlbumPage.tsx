import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ImagePlus, Images, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, ConfirmDialog, PageHeader, Pill, Sheet } from '../../design-system';
import { useAccessState } from '../../shell/AccessProvider';
import { useAuth } from '../../shell/AuthProvider';
import { formatDate, formatDateTime } from '../adm/dates';
import { GalleryOff } from './GalleryOff';
import { ALBUM_MAX_PHOTOS, createGalleryApi, formatBytes, GalleryError, isGalleryOff, PHOTO_TYPES, photoProblem, type AlbumPhoto, type GalleryApi, type GalleryDetail } from './gallery';

const photoName = (p: AlbumPhoto) => p.caption || `Photo added ${formatDate(p.addedAt)}`;

/** One photo in the grid, as a thumbnail. Its 5-minute link is asked for only when the tile scrolls into view (every link is recorded). */
function Tile({ photo, url, want, onOpen }: { photo: AlbumPhoto; url?: string; want: (id: string, force?: boolean) => void; onOpen: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || url) return;
    if (typeof IntersectionObserver === 'undefined') return want(photo.id);
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && (want(photo.id), io.disconnect()), { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [photo.id, url, want]);
  return (
    <button ref={ref} type="button" onClick={onOpen} aria-label={`Open ${photoName(photo)}`} className="group relative aspect-square overflow-hidden rounded-lg border border-line-subtle bg-subtle focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle">
      {url ? <img src={url} alt={photo.caption ?? ''} loading="lazy" className="size-full object-cover transition-transform group-hover:scale-[1.03]" onError={() => want(photo.id, true)} /> : null}
    </button>
  );
}

/** COM-01 Gallery: one album's photos. Staff who may edit albums add and remove photos here. */
export function GalleryAlbumPage() {
  const { albumId = '' } = useParams();
  const { session } = useAuth();
  const api: GalleryApi = useMemo(() => createGalleryApi(session), [session]);
  const access = useAccessState();
  const canEdit = access.phase === 'ready' && access.access.can('com.albums.edit');
  const [album, setAlbum] = useState<GalleryDetail | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'missing' | 'off'>('loading');
  const [error, setError] = useState('');
  // Links are never cached: thumbnails live in this page's state only while it is open (each lasts 5 minutes, and one that
  // stops working is asked for again); the full photo is asked for when the viewer opens and dropped when it closes.
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [fullUrl, setFullUrl] = useState<string | null>(null);
  const [fullState, setFullState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const asked = useRef(new Set<string>());
  const [open, setOpen] = useState<AlbumPhoto | null>(null);
  const [removing, setRemoving] = useState<AlbumPhoto | null>(null);
  const [removeError, setRemoveError] = useState('');
  const [progress, setProgress] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setState('loading');
    try {
      setAlbum(await api.album(albumId));
      setState('ready');
    } catch (e) {
      if (isGalleryOff(e)) return setState('off');
      if (e instanceof GalleryError && e.status === 404) return setState('missing');
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setState('error');
    }
  }, [api, albumId]);
  useEffect(() => void load(), [load]);

  const want = useCallback(
    (photoId: string, force = false) => {
      if (asked.current.has(photoId) && !force) return;
      asked.current.add(photoId);
      api
        .link(albumId, photoId, 'thumbnail')
        .then((l) => setUrls((u) => ({ ...u, [photoId]: l.url })))
        .catch((e) => {
          asked.current.delete(photoId);
          if (isGalleryOff(e)) setState('off');
        });
    },
    [api, albumId],
  );

  const openFull = useCallback(
    (photo: AlbumPhoto) => {
      setOpen(photo);
      setFullUrl(null);
      setFullState('loading');
      api
        .link(albumId, photo.id, 'full')
        .then((l) => {
          setFullUrl(l.url);
          setFullState('ready');
        })
        .catch((e) => {
          if (isGalleryOff(e)) {
            setOpen(null);
            return setState('off');
          }
          setFullState('failed');
        });
    },
    [api, albumId],
  );
  const closeFull = () => {
    setOpen(null);
    setFullUrl(null);
  };

  const add = async (files: File[]) => {
    const room = ALBUM_MAX_PHOTOS - (album?.photos.length ?? 0);
    const ok: File[] = [];
    for (const f of files) {
      const p = photoProblem(f);
      if (p) toast.error(`${f.name}: ${p}`);
      else ok.push(f);
    }
    if (ok.length > room) toast.error(`Only ${Math.max(room, 0)} more ${room === 1 ? 'photo fits' : 'photos fit'} in this album.`);
    const todo = ok.slice(0, Math.max(room, 0));
    if (todo.length === 0) return;
    setBusy(true);
    let done = 0;
    let stored = 0;
    for (const f of todo) {
      setProgress(`Adding photo ${done + 1} of ${todo.length}…`);
      try {
        const added = await api.add(albumId, f);
        stored += added.sizeBytes; // the clean copy the server kept, not the size of the file chosen
        done++;
      } catch (e) {
        toast.error(`${f.name}: ${e instanceof Error ? e.message : 'Something went wrong.'}`);
        if (isGalleryOff(e)) {
          setBusy(false);
          setProgress('');
          return setState('off');
        }
        if (e instanceof GalleryError && e.code === 'album_full') break;
      }
    }
    setBusy(false);
    const summary = `${done} ${done === 1 ? 'photo' : 'photos'} added (${formatBytes(stored)} stored).`;
    setProgress(done > 0 ? summary : '');
    if (done > 0) {
      toast.success(summary);
      await load();
    }
    if (input.current) input.current.value = '';
  };

  const confirmRemove = async () => {
    if (!removing) return;
    setBusy(true);
    setRemoveError('');
    try {
      await api.remove(albumId, removing.id);
      toast.success('Photo removed.');
      setProgress('Photo removed.');
      setRemoving(null);
      closeFull();
      await load();
    } catch (e) {
      setRemoveError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const back = (
    <Link to="/gallery" className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-fg hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle">
      <ArrowLeft aria-hidden="true" className="size-4" />
      All albums
    </Link>
  );
  if (state === 'loading' && !album) return <p role="status" className="py-16 text-center text-fg-muted">Loading…</p>;
  if (state === 'off')
    return (
      <section className="space-y-4">
        {back}
        <GalleryOff />
      </section>
    );
  if (state === 'missing')
    return (
      <section className="space-y-4">
        {back}
        <Card className="px-5 py-16 text-center text-fg-muted">This album is not available. It may have been unpublished or removed.</Card>
      </section>
    );
  if (state === 'error' || !album)
    return (
      <section className="space-y-4">
        {back}
        <div role="alert" className="space-y-3 rounded-lg border border-danger-line bg-surface p-6 shadow-soft">
          <p className="text-fg">{error}</p>
          <Button variant="secondary" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      </section>
    );

  const meta = [formatDate(album.eventDate) + (album.endsOn ? ` to ${formatDate(album.endsOn)}` : ''), album.venue, album.category].filter(Boolean).join(' · ');
  const full = album.photos.length >= ALBUM_MAX_PHOTOS;
  return (
    <section className="space-y-4">
      {back}
      <PageHeader
        eyebrow={album.code}
        title={album.title}
        description={meta}
        actions={
          canEdit ? (
            <>
              <input ref={input} type="file" multiple accept={PHOTO_TYPES.join(',')} className="sr-only" aria-label="Choose photos to add" onChange={(e) => e.target.files && void add([...e.target.files])} />
              <Button loading={busy} disabled={full} onClick={() => input.current?.click()}>
                <ImagePlus aria-hidden="true" className="size-4" />
                Add photos
              </Button>
            </>
          ) : null
        }
      />
      {album.description ? <p className="max-w-3xl text-fg-muted">{album.description}</p> : null}
      <p className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
        {album.photos.length} {album.photos.length === 1 ? 'photo' : 'photos'}
        {album.classNames.length ? ` · ${album.classNames.join(', ')}` : ''}
        {album.state === 'draft' ? <Pill>Draft</Pill> : null}
        {canEdit && full ? ` · This album is full (${ALBUM_MAX_PHOTOS} photos).` : ''}
      </p>
      <div role="status" aria-live="polite" className="text-sm text-fg-muted">
        {progress}
      </div>

      {album.photos.length === 0 ? (
        <Card className="px-5 py-16 text-center text-fg-muted">
          <Images aria-hidden="true" className="mx-auto mb-3 size-6 text-fg-subtle" />
          No photos in this album yet.{canEdit ? ' Use “Add photos” to upload the first ones.' : ''}
        </Card>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {album.photos.map((p) => (
            <li key={p.id}>
              <Tile photo={p} url={urls[p.id]} want={want} onOpen={() => openFull(p)} />
            </li>
          ))}
        </ul>
      )}

      {open ? (
        <Sheet open title={photoName(open)} onClose={closeFull}>
          <div className="space-y-4">
            {fullUrl ? (
              <img src={fullUrl} alt={open.caption ?? `Photo from ${album.title}`} className="max-h-[70vh] w-full rounded-lg object-contain" onError={() => { setFullUrl(null); setFullState('failed'); }} />
            ) : fullState === 'failed' ? (
              <div role="alert" className="space-y-2">
                <p className="text-fg-muted">The photo could not be loaded.</p>
                <Button variant="secondary" onClick={() => openFull(open)}>
                  Try again
                </Button>
              </div>
            ) : (
              <p className="text-fg-muted">Loading the photo…</p>
            )}
            <p className="text-sm text-fg-muted">
              Added {formatDateTime(open.addedAt)}
              {open.addedByName ? ` by ${open.addedByName}` : ''} · {formatBytes(open.sizeBytes)}
            </p>
            {canEdit ? (
              <Button variant="destructive" onClick={() => { setRemoveError(''); setRemoving(open); }}>
                <Trash2 aria-hidden="true" className="size-4" />
                Remove photo
              </Button>
            ) : null}
          </div>
        </Sheet>
      ) : null}

      <ConfirmDialog open={removing !== null} onClose={() => setRemoving(null)} title="Remove this photo?">
        <p className="text-sm text-fg-muted">The photo is taken out of the album and its file is deleted from storage. This cannot be undone.</p>
        {removeError ? <p role="alert" className="mt-3 text-sm text-danger">{removeError}</p> : null}
        <div className="mt-4 flex gap-2">
          <Button variant="destructive" loading={busy} onClick={() => void confirmRemove()}>
            Remove
          </Button>
          <Button variant="secondary" onClick={() => setRemoving(null)}>
            Cancel
          </Button>
        </div>
      </ConfirmDialog>
    </section>
  );
}
