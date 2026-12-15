import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Braces, ChevronDown } from 'lucide-react';
import { Button, Input } from '../design-system';
import type { CrudClient } from './client';
import type { FieldDef, FormValues, Placeholder, PlaceholderSource } from './descriptor';
import { insertPlaceholder, placeholderToken, readPlaceholders } from './placeholders';

type OptionsClient = (endpoint: string) => CrudClient<Record<string, unknown> & { id: string }, never>;
type Loaded = { key: string; state: 'loading' | 'ready' | 'error'; items: Placeholder[] };

/**
 * A plain-text field whose text may use {{placeholders}}, with the server's list of them underneath: choosing one
 * inserts it where the cursor is. The text is only ever a form value; nothing here renders it as markup.
 */
export function PlaceholderField({ field, source, values, error, client, onChange }: { field: FieldDef; source: PlaceholderSource; values: FormValues; error?: string; client: OptionsClient; onChange: (v: string) => void }) {
  const id = useId();
  const value = String(values[field.key] ?? '');
  const target = source.from(values);
  const endpoint = target?.endpoint;
  const targetId = target?.id;
  const key = target ? `${target.endpoint}/${target.id}` : '';
  const [open, setOpen] = useState(source.open ?? false);
  const [loaded, setLoaded] = useState<Loaded>({ key: '', state: 'loading', items: [] });
  const [attempt, setAttempt] = useState(0);
  const [said, setSaid] = useState('');
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  useEffect(() => {
    if (!open || endpoint === undefined || targetId === undefined) return;
    let live = true;
    const k = `${endpoint}/${targetId}`;
    setLoaded({ key: k, state: 'loading', items: [] });
    client(endpoint)
      .get(targetId)
      .then((body) => live && setLoaded({ key: k, state: 'ready', items: readPlaceholders(body) }))
      .catch(() => live && setLoaded({ key: k, state: 'error', items: [] }));
    return () => {
      live = false;
    };
  }, [open, endpoint, targetId, client, attempt]);

  // after an insert, the cursor goes just past the placeholder, in the field, so typing carries on from there
  useLayoutEffect(() => {
    if (caret.current === null) return;
    const el = areaRef.current ?? inputRef.current;
    el?.focus();
    el?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [value]);

  const insert = (p: Placeholder) => {
    const el = areaRef.current ?? inputRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? start;
    const next = insertPlaceholder(value, start, end, p.name, field.maxLength);
    if (!next) {
      setSaid(`There is no room for ${placeholderToken(p.name)}: the text is at its ${field.maxLength}-character limit.`);
      return;
    }
    caret.current = next.caret;
    setSaid(`Inserted ${placeholderToken(p.name)}.`);
    onChange(next.text);
  };

  const label = field.required ? `${field.label} *` : field.label;
  const note = error ? `${id}-e` : field.hint ? `${id}-h` : undefined;
  const state = loaded.key === key ? loaded.state : 'loading';
  return (
    <div className="flex flex-col gap-2">
      {field.kind === 'textarea' ? (
        <div className="flex flex-col gap-1">
          <label htmlFor={id} className="text-sm font-medium text-fg">
            {label}
          </label>
          <textarea
            ref={areaRef}
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            maxLength={field.maxLength}
            spellCheck
            aria-invalid={error ? true : undefined}
            aria-describedby={note}
            className={`w-full rounded-md border bg-surface px-3 py-2 text-base text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring ${(field.maxLength ?? 0) > 1000 ? 'min-h-56' : 'min-h-24'} ${error ? 'border-danger' : 'border-line'}`}
          />
          {error ? (
            <p id={`${id}-e`} className="text-sm text-danger">
              {error}
            </p>
          ) : field.hint ? (
            <p id={`${id}-h`} className="text-sm text-fg-muted">
              {field.hint}
            </p>
          ) : null}
        </div>
      ) : (
        <Input ref={inputRef} id={id} label={label} value={value} onChange={(e) => onChange(e.target.value)} maxLength={field.maxLength} error={error} hint={field.hint} />
      )}

      <div className="rounded-md border border-line-subtle bg-canvas">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          onClick={() => setOpen(!open)}
          className="flex min-h-10 w-full items-center justify-between gap-2 rounded-md px-3 text-left text-sm font-medium text-accent-fg hover:bg-subtle focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle"
        >
          <span className="inline-flex items-center gap-2">
            <Braces aria-hidden="true" className="size-4" />
            Placeholders for {field.label.toLowerCase()}
          </span>
          <ChevronDown aria-hidden="true" className={`size-4 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
        </button>
        {open ? (
          <div id={`${id}-list`} className="border-t border-line-subtle px-3 pb-3 pt-2 text-sm">
            {!target ? (
              <p className="text-fg-muted">{source.waiting ?? 'Placeholders are not available yet.'}</p>
            ) : state === 'loading' ? (
              <p className="text-fg-muted">Loading placeholders…</p>
            ) : state === 'error' ? (
              <div role="alert" className="flex flex-wrap items-center gap-3">
                <p className="text-fg">The placeholders could not be loaded.</p>
                <Button type="button" size="sm" variant="secondary" onClick={() => setAttempt(attempt + 1)}>
                  Try again
                </Button>
              </div>
            ) : loaded.items.length === 0 ? (
              <p className="text-fg-muted">This text has no placeholders to use.</p>
            ) : (
              <>
                <p className="text-fg-muted">Choose one to insert it where the cursor is.</p>
                <ul className="mt-2 max-h-64 space-y-0.5 overflow-y-auto" aria-label={`Placeholders for ${field.label.toLowerCase()}`}>
                  {loaded.items.map((p) => (
                    <li key={p.name}>
                      <button
                        type="button"
                        onClick={() => insert(p)}
                        className="flex min-h-10 w-full flex-wrap items-center justify-between gap-x-3 rounded-md px-2 py-1.5 text-left hover:bg-surface focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle"
                      >
                        <span className="text-fg">
                          <span className="sr-only">Insert </span>
                          {p.label}
                        </span>
                        <code className="font-mono text-xs text-fg-muted">{placeholderToken(p.name)}</code>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        ) : null}
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {said}
      </p>
    </div>
  );
}
