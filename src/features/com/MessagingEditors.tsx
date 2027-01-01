import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Button } from '../../design-system';
import { joinList, splitList, type CustomFieldProps } from '../../crud/descriptor';

type Option = { id: string; label: string; off?: boolean };
type Load = { state: 'loading' | 'ready' | 'error'; items: Option[] };

const str = (v: unknown) => (typeof v === 'string' ? v : '');

function Note({ id, error, hint }: { id: string; error?: string; hint?: string }) {
  if (error)
    return (
      <p id={`${id}-e`} role="alert" className="text-sm text-danger">
        {error}
      </p>
    );
  return hint ? (
    <p id={`${id}-h`} className="text-sm text-fg-muted">
      {hint}
    </p>
  ) : null;
}

function LoadNote({ state, what, onRetry }: { state: 'loading' | 'error'; what: string; onRetry: () => void }) {
  if (state === 'loading') return <p className="text-sm text-fg-muted">Loading {what}…</p>;
  return (
    <p role="alert" className="flex flex-wrap items-center gap-2 text-sm text-danger">
      The {what} could not be loaded.
      <Button size="sm" variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    </p>
  );
}

/** Loads options for a picker and reloads on request. */
function useOptions(read: (client: CustomFieldProps['client']) => Promise<Option[]>, client: CustomFieldProps['client'], key: string) {
  const [load, setLoad] = useState<Load>({ state: 'loading', items: [] });
  const [attempt, setAttempt] = useState(0);
  const readRef = useRef(read);
  readRef.current = read;
  useEffect(() => {
    let live = true;
    setLoad({ state: 'loading', items: [] });
    readRef
      .current(client)
      .then((items) => live && setLoad({ state: 'ready', items }))
      .catch(() => live && setLoad({ state: 'error', items: [] }));
    return () => {
      live = false;
    };
  }, [client, key, attempt]);
  return { load, retry: () => setAttempt((n) => n + 1) };
}

/**
 * How a message goes: one tick box per channel the server lists (GET `{endpoint}/channels`). A channel the school
 * cannot use yet is shown, disabled and said so, so nobody wonders where email went. The value is the chosen codes.
 */
function ChannelsEditor({ endpoint, field, value, error, client, onChange }: CustomFieldProps & { endpoint: string }) {
  const id = useId();
  const { load, retry } = useOptions(async (c) => {
    const body = (await c(endpoint).get('channels')) as { items?: { code?: unknown; label?: unknown; available?: unknown }[] };
    return (body.items ?? []).flatMap((i) => (str(i.code) ? [{ id: str(i.code), label: str(i.label) || str(i.code), off: i.available !== true }] : []));
  }, client, endpoint);
  const chosen = splitList(value);
  const toggle = (code: string, on: boolean) => onChange(joinList(on ? [...chosen.filter((c) => c !== code), code] : chosen.filter((c) => c !== code)));
  return (
    <fieldset className="flex flex-col gap-1" aria-describedby={error ? `${id}-e` : field.hint ? `${id}-h` : undefined}>
      <legend className="mb-1 text-sm font-medium text-fg">{field.label}</legend>
      {load.state !== 'ready' ? (
        <LoadNote state={load.state} what="channels" onRetry={retry} />
      ) : (
        load.items.map((o) => (
          <label key={o.id} className={`flex min-h-10 items-center gap-2 text-sm ${o.off ? 'text-fg-subtle' : 'text-fg'}`}>
            <input type="checkbox" checked={chosen.includes(o.id)} disabled={o.off && !chosen.includes(o.id)} onChange={(e) => toggle(o.id, e.target.checked)} />
            {o.label}
            {o.off ? <span className="text-xs text-fg-muted">(not set up for this school)</span> : null}
          </label>
        ))
      )}
      <Note id={id} error={error} hint={field.hint} />
    </fieldset>
  );
}

export const CircularChannelsEditor = (p: CustomFieldProps) => <ChannelsEditor {...p} endpoint="/circulars" />;
export const InstantMessageChannelsEditor = (p: CustomFieldProps) => <ChannelsEditor {...p} endpoint="/instant-messages" />;

function TickList({ legend, what, value, error, client, read, loadKey, onChange }: { legend: string; what: string; value: string | number | boolean; error?: string; client: CustomFieldProps['client']; read: (c: CustomFieldProps['client']) => Promise<Option[]>; loadKey: string; onChange: (v: string) => void }) {
  const id = useId();
  const { load, retry } = useOptions(read, client, loadKey);
  const [filter, setFilter] = useState('');
  const chosen = splitList(value);
  const shown = useMemo(() => load.items.filter((o) => o.label.toLowerCase().includes(filter.trim().toLowerCase())), [load.items, filter]);
  const toggle = (oid: string, on: boolean) => onChange(joinList(load.items.filter((o) => (o.id === oid ? on : chosen.includes(o.id))).map((o) => o.id)));
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? `${id}-e` : undefined}>
      <legend className="mb-1 text-sm font-medium text-fg">{legend}</legend>
      {load.state !== 'ready' ? (
        <LoadNote state={load.state} what={what} onRetry={retry} />
      ) : load.items.length === 0 ? (
        <p className="text-sm text-fg-muted">No {what} to choose from yet.</p>
      ) : (
        <div className="flex flex-col gap-2 rounded-md border border-line bg-surface p-3">
          {load.items.length > 8 ? (
            <input type="search" aria-label={`Filter ${what}`} placeholder={`Filter ${what}`} value={filter} onChange={(e) => setFilter(e.target.value)} className="h-10 rounded-md border border-line bg-surface px-3 text-sm text-fg focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle" />
          ) : null}
          <div className="flex max-h-56 flex-col overflow-y-auto">
            {shown.map((o) => (
              <label key={o.id} className="flex min-h-10 items-center gap-2 text-sm text-fg">
                <input type="checkbox" checked={chosen.includes(o.id)} onChange={(e) => toggle(o.id, e.target.checked)} />
                {o.label}
              </label>
            ))}
            {shown.length === 0 ? <p className="py-2 text-sm text-fg-muted">Nothing matches “{filter}”.</p> : null}
          </div>
          <p className="text-xs text-fg-muted" aria-live="polite">
            {chosen.length} chosen
          </p>
        </div>
      )}
      <Note id={id} error={error} />
    </fieldset>
  );
}

/** The classes an album is about (GET /classes), as a tick list. The value is the chosen class ids. */
export function ClassIdsEditor({ field, value, error, client, onChange }: CustomFieldProps) {
  const read = async (c: CustomFieldProps['client']) => (await c('/classes').list({ page: 1, pageSize: 200, sort: 'name' })).items.flatMap((x) => (str(x.id) ? [{ id: str(x.id), label: str(x.name) || str(x.code) }] : []));
  return <TickList legend={field.required ? `${field.label} *` : field.label} what="classes" value={value} error={error} client={client} read={read} loadKey="classes" onChange={onChange} />;
}

/**
 * Who a message is for, once the person has chosen roles or class sections: a tick list with a filter box. The list
 * comes from `/roles` or `/class-section-mappings`; changing the kind clears what was ticked for the other kind.
 * The value is the chosen ids.
 */
export function AudienceIdsEditor({ value, error, values, client, onChange }: CustomFieldProps) {
  const kind = String(values.audienceKind ?? '');
  const what = kind === 'roles' ? 'roles' : 'class sections';
  const firstKind = useRef(kind);
  useEffect(() => {
    if (firstKind.current !== kind) {
      firstKind.current = kind;
      onChange('');
    }
    // onChange is a new function on each render; the kind is the only trigger
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);
  const read = async (c: CustomFieldProps['client']) => {
    if (kind === 'roles') {
      const r = await c('/roles').list({ page: 1, pageSize: 200, sort: 'name' });
      return r.items.flatMap((x) => (str(x.id) ? [{ id: str(x.id), label: str(x.name) || str(x.code) }] : []));
    }
    const r = await c('/class-section-mappings').list({ page: 1, pageSize: 200, sort: 'className,sectionName' });
    return r.items.flatMap((x) => (str(x.id) ? [{ id: str(x.id), label: `${str(x.className)} ${str(x.sectionName)}${str(x.yearName) ? ` (${str(x.yearName)})` : ''}`.trim() }] : []));
  };
  return <TickList legend={kind === 'roles' ? 'Roles *' : 'Class sections *'} what={what} value={value} error={error} client={client} read={read} loadKey={kind} onChange={onChange} />;
}
