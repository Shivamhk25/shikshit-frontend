import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';

/**
 * COM-01 Gallery (backend api/openapi/modules/com-gallery.yaml): published albums and their photos. Photos are children's
 * personal data: every call asks for `no-store`, a photo is only ever shown through a link that lasts 5 minutes, and
 * nothing here logs a caption or a link. Staff add photos in three steps: ask for a signed link, PUT the bytes, confirm.
 */
export interface GalleryAlbum {
  id: string;
  code: string;
  title: string;
  category: string | null;
  eventName: string | null;
  eventDate: string;
  endsOn: string | null;
  venue: string | null;
  description: string | null;
  classNames: string[];
  photoCount: number;
  coverPhotoId: string | null;
  state: 'draft' | 'published';
}
export interface AlbumPhoto {
  id: string;
  albumId: string;
  caption: string | null;
  contentType: string;
  sizeBytes: number;
  addedAt: string;
  addedByName: string | null;
}
export interface GalleryDetail extends GalleryAlbum {
  photos: AlbumPhoto[];
}
export interface PhotoLink {
  url: string;
  contentType: string;
  expiresAt: string;
}

/** JPEG and PNG only: the server re-encodes every photo to strip location data, and WebP cannot be re-encoded clean. */
export const PHOTO_TYPES = ['image/jpeg', 'image/png'];
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const ALBUM_MAX_PHOTOS = 200;
export const GALLERY_PAGE_SIZE = 24;

/** Why a file cannot be added, or null when it can (the server checks the real bytes again). */
export function photoProblem(f: { type: string; size: number }): string | null {
  if (!PHOTO_TYPES.includes(f.type)) return 'Choose JPEG or PNG photos. WebP is not accepted.';
  if (f.size === 0) return 'The file is empty.';
  if (f.size > PHOTO_MAX_BYTES) return 'The photo is larger than 10 MB.';
  return null;
}

export const GALLERY_OFF = 'Photo gallery is turned off for your school';
export type PhotoVariant = 'full' | 'thumbnail';

/** The server answers 403 `gallery_disabled` on every gallery call while the school has photos switched off. */
export const isGalleryOff = (e: unknown): e is GalleryError => e instanceof GalleryError && e.code === 'gallery_disabled';

/** "1.2 MB", "340 KB": sizes are shown as the server stored them. */
export function formatBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

export interface GallerySettings {
  photosEnabled: boolean;
}

export class GalleryError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

interface Problem {
  code?: string;
  detail?: string;
}

/** Plain words for a failed answer. */
export async function readFailure(res: Response): Promise<GalleryError> {
  let p: Problem = {};
  try {
    p = (await res.json()) as Problem;
  } catch {
    /* not JSON */
  }
  const code = p.code ?? 'error';
  let message: string;
  if (code === 'gallery_disabled') message = `${GALLERY_OFF}.`;
  else if (code === 'album_full') message = `This album already has ${ALBUM_MAX_PHOTOS} photos. Remove some to add more.`;
  else if (code === 'bad_upload') message = 'The file is not a JPEG or PNG photo within 10 MB, so it was not added.';
  else if (res.status === 403) message = code === 'read_only_visit' ? 'Nothing can be changed during a read-only support visit.' : p.detail || 'You do not have permission to do this.';
  else if (res.status === 404) message = 'This album or photo is not available.';
  else message = p.detail || 'Something went wrong. Please try again.';
  return new GalleryError(res.status, code, message);
}

export function createGalleryApi(session: Session, uploadFetch: typeof fetch = (...a) => fetch(...a)) {
  const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    let res: Response;
    try {
      res = await session.fetch(`${API_BASE}${path}`, {
        method,
        cache: 'no-store',
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new GalleryError(0, 'network', 'Cannot reach the server. Check your connection.');
    }
    if (!res.ok) throw await readFailure(res);
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  };
  const id = encodeURIComponent;
  return {
    list: (q: { page: number; q: string; category: string }) => {
      const p = new URLSearchParams({ page: String(q.page), pageSize: String(GALLERY_PAGE_SIZE) });
      if (q.q) p.set('q', q.q);
      if (q.category) p.set('category', q.category);
      return call<{ items: GalleryAlbum[]; page: { total: number } }>('GET', `/gallery?${p.toString()}`);
    },
    album: (albumId: string) => call<GalleryDetail>('GET', `/gallery/${id(albumId)}`),
    /**
     * A 5-minute link. Never stored anywhere: a grid asks for the `thumbnail` (at most 480 px), the viewer alone asks for
     * the `full` photo, and a link that stops working is asked for again.
     */
    link: (albumId: string, photoId: string, variant: PhotoVariant = 'thumbnail') => call<PhotoLink>('GET', `/gallery/${id(albumId)}/photos/${id(photoId)}/link?variant=${variant}`),
    settings: () => call<GallerySettings>('GET', '/gallery-settings'),
    saveSettings: (v: GallerySettings) => call<GallerySettings>('PUT', '/gallery-settings', v),
    remove: (albumId: string, photoId: string) => call<void>('DELETE', `/albums/${id(albumId)}/photos/${id(photoId)}`),
    /** Ask for a signed link, send the bytes straight to storage, then confirm. The answer's `sizeBytes` is the stored clean copy, not the file chosen. */
    add: async (albumId: string, file: File): Promise<AlbumPhoto> => {
      const u = await call<{ fileId: string; uploadUrl: string; headers: Record<string, string> }>('POST', `/albums/${id(albumId)}/photos/upload`, { contentType: file.type, sizeBytes: file.size });
      // straight to storage: no Authorization header, only the signed link and the headers it was signed with
      let put: Response;
      try {
        put = await uploadFetch(u.uploadUrl, { method: 'PUT', headers: u.headers, body: file });
      } catch {
        throw new GalleryError(0, 'network', 'The upload did not go through. Check your connection and try again.');
      }
      if (!put.ok) throw new GalleryError(put.status, 'upload_failed', 'The upload did not go through. Check your connection and try again.');
      return call<AlbumPhoto>('POST', `/albums/${id(albumId)}/photos`, { fileId: u.fileId });
    },
  };
}
export type GalleryApi = ReturnType<typeof createGalleryApi>;
