import { useCallback, useEffect, useRef, useState } from 'react';
import { cx } from '../../design-system';
import { useMyChildApi } from './ChildProvider';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '')).toUpperCase() || '?';
}

/**
 * The student's photo on the self-service profile (GET /me/children/{id}/photo). The signed link lasts 5 minutes and
 * each request for one is audited, so it lives only in this component: never stored, never shared, asked afresh on
 * every visit. When the image fails to load (for example because the link expired) a new link is asked for once.
 * No photo, a 404, a 403 or a second failure show the initials instead.
 */
export function ChildPhoto({ studentId, name, className }: { studentId: string; name: string; className?: string }) {
  const api = useMyChildApi();
  const [url, setUrl] = useState<string | null>(null);
  const seq = useRef(0);
  const refetched = useRef(false);

  const fetchLink = useCallback(() => {
    const mine = ++seq.current;
    api.photo(studentId).then(
      (link) => mine === seq.current && setUrl(link?.url || null),
      () => mine === seq.current && setUrl(null),
    );
  }, [api, studentId]);

  // Each request takes a new sequence number, so an answer for an earlier student or link is dropped.
  useEffect(() => {
    refetched.current = false;
    setUrl(null);
    fetchLink();
  }, [fetchLink]);

  const onError = () => {
    setUrl(null);
    if (refetched.current) return;
    refetched.current = true;
    fetchLink();
  };

  const box = cx('size-16 shrink-0 rounded-full border border-line-subtle', className);
  if (url) return <img src={url} alt={`Photo of ${name}`} onError={onError} className={cx(box, 'bg-subtle object-cover')} />;
  return (
    <span aria-hidden="true" data-slot="initials" className={cx(box, 'flex items-center justify-center bg-accent-subtle font-display text-xl font-semibold text-accent-fg')}>
      {initials(name)}
    </span>
  );
}
