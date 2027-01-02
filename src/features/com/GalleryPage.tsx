import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Image as ImageIcon, Search } from 'lucide-react';
import { Button, Card, PageHeader, Pill } from '../../design-system';
import { useAuth } from '../../shell/AuthProvider';
import { formatDate } from '../adm/dates';
import { GalleryOff } from './GalleryOff';
import { createGalleryApi, GALLERY_PAGE_SIZE, isGalleryOff, type GalleryAlbum } from './gallery';

const CONTROL = 'h-10 rounded-md border border-line bg-surface px-3 text-sm text-fg shadow-soft placeholder:text-fg-subtle hover:border-line-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle';

/** The cover of an album: its first photo's thumbnail through a 5-minute link (never kept), or a quiet placeholder. */
function Cover({ album, api }: { album: GalleryAlbum; api: ReturnType<typeof createGalleryApi> }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (album.coverPhotoId) {
      api.link(album.id, album.coverPhotoId, 'thumbnail').then((l) => live && setSrc(l.url)).catch(() => live && setSrc(null));
    }
    return () => {
      live = false;
    };
  }, [api, album.id, album.coverPhotoId]);
  return src ? (
    <img src={src} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-t-lg object-cover" onError={() => setSrc(null)} />
  ) : (
    <div aria-hidden="true" className="flex aspect-[4/3] w-full items-center justify-center rounded-t-lg bg-subtle text-fg-subtle">
      <ImageIcon className="size-8" />
    </div>
  );
}

/** COM-01 Gallery: the album grid, with search and a category filter. Opening an album shows its photos. */
export function GalleryPage() {
  const { session } = useAuth();
  const api = useMemo(() => createGalleryApi(session), [session]);
  const navigate = useNavigate();
  const [rows, setRows] = useState<GalleryAlbum[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [cat, setCat] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'off'>('loading');
  const [error, setError] = useState('');
  const latest = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setCat(category.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search, category]);

  const load = useCallback(async () => {
    const n = ++latest.current;
    setState('loading');
    try {
      const r = await api.list({ page, q, category: cat });
      if (n !== latest.current) return;
      setRows(r.items);
      setTotal(r.page.total);
      setState('ready');
    } catch (e) {
      if (n !== latest.current) return;
      if (isGalleryOff(e)) return setState('off');
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setState('error');
    }
  }, [api, page, q, cat]);
  useEffect(() => void load(), [load]);

  const lastPage = Math.max(1, Math.ceil(total / GALLERY_PAGE_SIZE));
  const filtered = Boolean(q || cat);
  return (
    <section className="space-y-4">
      <PageHeader eyebrow="Communication" title="Gallery" description={total > 0 ? `${total} ${total === 1 ? 'album' : 'albums'}` : undefined} />
      {state === 'off' ? <GalleryOff /> : null}
      <div hidden={state === 'off'} className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
          <input type="search" aria-label="Search albums" placeholder="Search by title, event or tag" value={search} onChange={(e) => setSearch(e.target.value)} className={`${CONTROL} w-full pl-10`} />
        </div>
        <input type="text" aria-label="Category" placeholder="Category, for example Sports day" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={60} className={`${CONTROL} w-full max-w-xs`} />
      </div>

      {state === 'off' ? null : state === 'error' ? (
        <div role="alert" className="space-y-3 rounded-lg border border-danger-line bg-surface p-6 shadow-soft">
          <p className="text-fg">{error}</p>
          <Button variant="secondary" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      ) : state === 'loading' && rows.length === 0 ? (
        <p role="status" className="py-16 text-center text-fg-muted">
          Loading…
        </p>
      ) : rows.length === 0 ? (
        <Card className="px-5 py-16 text-center text-fg-muted">
          <ImageIcon aria-hidden="true" className="mx-auto mb-3 size-6 text-fg-subtle" />
          {filtered ? 'No albums match your search.' : 'No albums to see yet. Published albums for you appear here.'}
        </Card>
      ) : (
        <ul aria-busy={state === 'loading'} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {rows.map((a) => (
            <li key={a.id}>
              <Card className="h-full transition-shadow hover:shadow-float">
                <button type="button" onClick={() => navigate(`/gallery/${a.id}`)} aria-label={`Open ${a.title}`} className="flex h-full w-full flex-col rounded-lg text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle">
                  <Cover album={a} api={api} />
                  <span className="flex flex-1 flex-col gap-1 p-4">
                    <span className="font-display text-lg font-semibold text-fg">{a.title}</span>
                    <span className="text-sm text-fg-muted">
                      {formatDate(a.eventDate)}
                      {a.category ? ` · ${a.category}` : ''}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-sm text-fg-muted">
                      {a.photoCount} {a.photoCount === 1 ? 'photo' : 'photos'}
                      {a.state === 'draft' ? <Pill>Draft</Pill> : null}
                    </span>
                  </span>
                </button>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {state !== 'error' && state !== 'off' && total > GALLERY_PAGE_SIZE ? (
        <nav className="flex items-center justify-between text-sm text-fg-muted" aria-label="Pagination">
          <span>
            Page {page} of {lastPage}
          </span>
          <span className="flex items-center gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              <ChevronLeft aria-hidden="true" className="size-4" />
              Previous
            </Button>
            <Button size="sm" variant="secondary" disabled={page >= lastPage} onClick={() => setPage(page + 1)}>
              Next
              <ChevronRight aria-hidden="true" className="size-4" />
            </Button>
          </span>
        </nav>
      ) : null}
    </section>
  );
}
