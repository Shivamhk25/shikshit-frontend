import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button, Card, PageHeader } from '../../design-system';
import { useAccessState } from '../../shell/AccessProvider';
import { useAuth } from '../../shell/AuthProvider';
import { NotAvailablePage } from '../../shell/pages';
import { createGalleryApi } from './gallery';

/**
 * Photo gallery settings (GET and PUT /gallery-settings). Photos are off until the school turns them on; the Principal and
 * Admin hold `iam.institute_settings.manage`, others with `.view` see the switch but cannot change it. Not in the server
 * menu: it is opened from the Appearance screen and from the "turned off" notice.
 */
export function GallerySettingsPage() {
  const access = useAccessState();
  const { session } = useAuth();
  const api = useMemo(() => createGalleryApi(session), [session]);
  const can = (p: string) => access.phase === 'ready' && access.access.can(p);
  const [on, setOn] = useState<boolean | null>(null);
  const [saved, setSaved] = useState<boolean | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const id = useId();
  const allowed = can('iam.institute_settings.view');

  const load = useCallback(async () => {
    setState('loading');
    try {
      const s = await api.settings();
      setOn(s.photosEnabled);
      setSaved(s.photosEnabled);
      setState('ready');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setState('error');
    }
  }, [api]);
  useEffect(() => {
    if (allowed) void load();
  }, [allowed, load]);

  if (access.phase === 'loading') return <p role="status" className="py-16 text-center text-fg-muted">Loading…</p>;
  if (!allowed) return <NotAvailablePage />;
  const manage = can('iam.institute_settings.manage');

  const save = async () => {
    if (on === null) return;
    setSaving(true);
    setProblem('');
    try {
      const s = await api.saveSettings({ photosEnabled: on });
      setSaved(s.photosEnabled);
      setOn(s.photosEnabled);
      toast.success(s.photosEnabled ? 'Photo gallery turned on.' : 'Photo gallery turned off.');
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-4">
      <PageHeader eyebrow="Settings" title="Photo gallery" description="Whether teachers may add photos and families and staff may see them." />
      {state === 'loading' ? (
        <p role="status" className="py-16 text-center text-fg-muted">Loading…</p>
      ) : state === 'error' ? (
        <div role="alert" className="space-y-3 rounded-lg border border-danger-line bg-surface p-6 shadow-soft">
          <p className="text-fg">{error}</p>
          <Button variant="secondary" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      ) : (
        <Card className="max-w-2xl space-y-4 p-5">
          <label htmlFor={id} className="flex min-h-10 items-start gap-3 text-fg">
            <input id={id} type="checkbox" role="switch" checked={on === true} disabled={!manage || saving} onChange={(e) => setOn(e.target.checked)} className="mt-1 size-5 accent-[var(--color-accent)]" />
            <span>
              <span className="block font-medium">Photo gallery is {on ? 'on' : 'off'}</span>
              <span className="block text-sm text-fg-muted">
                While it is off, nobody can open the gallery or add photos. Photos already added are kept. Photos are never scanned for viruses yet, so turn this on only when you are ready.
              </span>
            </span>
          </label>
          {!manage ? <p className="text-sm text-fg-muted">Only the Admin or the Principal can change this.</p> : null}
          {problem ? <p role="alert" className="text-sm text-danger">{problem}</p> : null}
          {manage ? (
            <Button loading={saving} disabled={on === saved} onClick={() => void save()}>
              Save
            </Button>
          ) : null}
        </Card>
      )}
    </section>
  );
}
