import { useEffect, useId, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { Button } from '../../design-system';
import { joinList, splitList, type CustomFieldProps } from '../../crud/descriptor';
import { moveItem, readSigners, readTerms, type SignerOption, type TermOption } from './reportCardOptions';

type Load<T> = { state: 'loading' | 'ready' | 'error'; items: T[] };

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

function FieldNote({ id, error, hint }: { id: string; error?: string; hint?: string }) {
  if (error)
    return (
      <p id={`${id}-e`} className="text-sm text-danger">
        {error}
      </p>
    );
  return hint ? (
    <p id={`${id}-h`} className="text-sm text-fg-muted">
      {hint}
    </p>
  ) : null;
}

/**
 * The academic terms a report card covers, as tick boxes grouped by academic year. The server accepts terms of one
 * year only, so once a term is ticked the other years' terms are disabled. The value is the ids in date order.
 */
export function TermsPicker({ field, value, error, client, onChange }: CustomFieldProps) {
  const id = useId();
  const [load, setLoad] = useState<Load<TermOption>>({ state: 'loading', items: [] });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setLoad({ state: 'loading', items: [] });
    client('/academic-terms')
      .list({ page: 1, pageSize: 200, sort: 'startDate' })
      .then((r) => live && setLoad({ state: 'ready', items: readTerms(r.items) }))
      .catch(() => live && setLoad({ state: 'error', items: [] }));
    return () => {
      live = false;
    };
  }, [client, attempt]);

  const chosen = new Set(splitList(value));
  const year = load.items.find((t) => chosen.has(t.id))?.yearId;
  const years = load.items.reduce<{ id: string; name: string; terms: TermOption[] }[]>((acc, t) => {
    const g = acc.find((y) => y.id === t.yearId);
    if (g) g.terms.push(t);
    else acc.push({ id: t.yearId, name: t.yearName, terms: [t] });
    return acc;
  }, []);
  const toggle = (termId: string, on: boolean) => {
    const next = new Set(chosen);
    if (on) next.add(termId);
    else next.delete(termId);
    onChange(joinList(load.items.filter((t) => next.has(t.id)).map((t) => t.id)));
  };

  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? `${id}-e` : field.hint ? `${id}-h` : undefined}>
      <legend className="mb-1 text-sm font-medium text-fg">{field.label}</legend>
      {load.state !== 'ready' ? (
        <LoadNote state={load.state} what="terms" onRetry={() => setAttempt((n) => n + 1)} />
      ) : years.length === 0 ? (
        <p className="text-sm text-fg-muted">No terms yet. Add them under Terms; until then the template applies to any term.</p>
      ) : (
        <div className="flex flex-col gap-3 rounded-md border border-line bg-surface p-3">
          {years.map((y) => (
            <fieldset key={y.id} className="flex flex-col gap-1">
              <legend className="text-xs font-semibold uppercase tracking-[0.14em] text-fg-muted">{y.name}</legend>
              {y.terms.map((t) => {
                const other = year !== undefined && y.id !== year;
                return (
                  <label key={t.id} className={`flex min-h-10 items-center gap-2 text-sm ${other ? 'text-fg-subtle' : 'text-fg'}`}>
                    <input type="checkbox" checked={chosen.has(t.id)} disabled={other} onChange={(e) => toggle(t.id, e.target.checked)} />
                    {t.title}
                  </label>
                );
              })}
            </fieldset>
          ))}
        </div>
      )}
      <FieldNote id={id} error={error} hint={field.hint} />
    </fieldset>
  );
}

/**
 * Who signs the report card, in print order: the chosen signers as a numbered list that can be reordered, and the
 * rest of the server's list as buttons that add one at the end. The value is the signer codes in order.
 */
export function SignaturePicker({ field, value, error, client, onChange }: CustomFieldProps) {
  const id = useId();
  const [load, setLoad] = useState<Load<SignerOption>>({ state: 'loading', items: [] });
  const [attempt, setAttempt] = useState(0);
  const [said, setSaid] = useState('');

  useEffect(() => {
    let live = true;
    setLoad({ state: 'loading', items: [] });
    client('/report-card-templates')
      .get('signature-options')
      .then((body) => live && setLoad({ state: 'ready', items: readSigners(body) }))
      .catch(() => live && setLoad({ state: 'error', items: [] }));
    return () => {
      live = false;
    };
  }, [client, attempt]);

  const chosen = splitList(value);
  const labelOf = (code: string) => load.items.find((s) => s.code === code)?.label ?? code;
  const rest = load.items.filter((s) => !chosen.includes(s.code));
  const set = (next: string[], message: string) => {
    onChange(joinList(next));
    setSaid(message);
  };

  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? `${id}-e` : field.hint ? `${id}-h` : undefined}>
      <legend className="mb-1 text-sm font-medium text-fg">{field.label}</legend>
      {load.state !== 'ready' ? (
        <LoadNote state={load.state} what="signers" onRetry={() => setAttempt((n) => n + 1)} />
      ) : (
        <>
          {chosen.length === 0 ? (
            <p className="text-sm text-fg-muted">No one signs yet. Add signers in the order they print.</p>
          ) : (
            <ol className="flex flex-col divide-y divide-line-subtle rounded-md border border-line bg-surface">
              {chosen.map((code, i) => {
                const label = labelOf(code);
                return (
                  <li key={code} className="flex items-center gap-2 py-1 pl-3 pr-1">
                    <span aria-hidden="true" className="w-5 text-sm tabular-nums text-fg-muted">
                      {i + 1}.
                    </span>
                    <span className="min-w-0 flex-1 text-sm text-fg">{label}</span>
                    <Button variant="ghost" className="size-10 px-0" disabled={i === 0} aria-label={`Move ${label} up`} title="Move up" onClick={() => set(moveItem(chosen, i, -1), `${label} moved to place ${i}.`)}>
                      <ArrowUp aria-hidden="true" className="size-4" />
                    </Button>
                    <Button variant="ghost" className="size-10 px-0" disabled={i === chosen.length - 1} aria-label={`Move ${label} down`} title="Move down" onClick={() => set(moveItem(chosen, i, 1), `${label} moved to place ${i + 2}.`)}>
                      <ArrowDown aria-hidden="true" className="size-4" />
                    </Button>
                    <Button variant="ghost" className="size-10 px-0" aria-label={`Remove ${label}`} title="Remove" onClick={() => set(chosen.filter((c) => c !== code), `${label} removed.`)}>
                      <X aria-hidden="true" className="size-4" />
                    </Button>
                  </li>
                );
              })}
            </ol>
          )}
          {rest.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {rest.map((s) => (
                <Button key={s.code} size="sm" variant="secondary" className="h-10" aria-label={`Add ${s.label}`} onClick={() => set([...chosen, s.code], `${s.label} added in place ${chosen.length + 1}.`)}>
                  <Plus aria-hidden="true" className="size-3.5" />
                  {s.label}
                </Button>
              ))}
            </div>
          ) : null}
        </>
      )}
      <FieldNote id={id} error={error} hint={field.hint} />
      <p role="status" className="sr-only">
        {said}
      </p>
    </fieldset>
  );
}
