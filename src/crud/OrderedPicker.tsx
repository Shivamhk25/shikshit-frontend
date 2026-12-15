import { useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { SearchPicker, type PickerOption } from './SearchPicker';
import { addPicked, movePicked, ordinal, removePicked, type Picked } from './orderedList';

/**
 * Builds an ordered list from a long lookup: the person searches, picks a record to add it at the end, and can move
 * records up or down or remove them. A record can be on the list once. The order is shown as "1st, 2nd, …".
 */
export function OrderedPicker({
  label,
  required,
  hint,
  error,
  value,
  onChange,
  search,
  max,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  value: Picked[];
  onChange: (list: Picked[]) => void;
  search: (q: string) => Promise<PickerOption[]>;
  max: number;
}) {
  // The picker below only returns an id; the names it showed are kept so the added person can be listed by name.
  const seen = useRef(new Map<string, string>());
  // A new key empties the search box after each add, so the next person is searched from scratch.
  const [round, setRound] = useState(0);
  const errId = useId();
  const full = value.length >= max;
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? errId : undefined}>
      <legend className="text-sm font-medium text-fg">{required ? `${label} *` : label}</legend>
      {value.length === 0 ? (
        <p className="rounded-md border border-dashed border-line px-3 py-2 text-sm text-fg-muted">No one yet. Search below and pick people in the order they take turns.</p>
      ) : (
        <ol className="flex flex-col gap-1">
          {value.map((p, i) => (
            <li key={p.id} className="flex items-center gap-2 rounded-md border border-line-subtle bg-surface px-3 py-1.5 text-sm">
              <span className="w-10 shrink-0 text-xs font-semibold text-fg-subtle">{ordinal(i + 1)}</span>
              <span className="min-w-0 flex-1 truncate text-fg">{p.name}</span>
              <button type="button" aria-label={`Move ${p.name} up`} disabled={i === 0} onClick={() => onChange(movePicked(value, p.id, -1))} className="rounded p-1 text-fg-muted hover:bg-subtle disabled:opacity-30">
                <ArrowUp aria-hidden="true" className="size-4" />
              </button>
              <button type="button" aria-label={`Move ${p.name} down`} disabled={i === value.length - 1} onClick={() => onChange(movePicked(value, p.id, 1))} className="rounded p-1 text-fg-muted hover:bg-subtle disabled:opacity-30">
                <ArrowDown aria-hidden="true" className="size-4" />
              </button>
              <button type="button" aria-label={`Remove ${p.name}`} onClick={() => onChange(removePicked(value, p.id))} className="rounded p-1 text-fg-muted hover:bg-subtle">
                <X aria-hidden="true" className="size-4" />
              </button>
            </li>
          ))}
        </ol>
      )}
      {full ? (
        <p className="text-sm text-fg-muted">The list is full ({max} people).</p>
      ) : (
        <SearchPicker
          key={round}
          label="Add staff"
          value=""
          search={(q) =>
            search(q).then((opts) => {
              opts.forEach((o) => seen.current.set(o.value, o.name ?? o.label));
              return opts;
            })
          }
          describe={() => Promise.resolve(null)}
          onChange={(id) => {
            if (!id) return;
            onChange(addPicked(value, { id, name: seen.current.get(id) ?? id }));
            setRound((n) => n + 1);
          }}
        />
      )}
      {hint ? <p className="text-sm text-fg-muted">{hint}</p> : null}
      {error ? (
        <p id={errId} role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
