import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, FilePlus, Inbox, Pencil, Plus, Search, Trash2, UserCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { useSearchParams } from 'react-router-dom';
import { Button, Card, ConfirmDialog, Input, PageHeader, Sheet } from '../design-system';
import { useAccessState } from '../shell/AccessProvider';
import { ApiError, type CrudClient } from './client';
import { PlaceholderField } from './PlaceholderField';
import { SearchPicker, type PickerOption } from './SearchPicker';
import { OrderedPicker } from './OrderedPicker';
import { decodePicked, encodePicked } from './orderedList';
import { blankValues, checkFields, isShown, type CrudDescriptor, type FieldDef, type FilterDef, type FormValues, type OptionsClient, type RemoteExtras, type RowAction, type Tone } from './descriptor';
import { sectionLimit } from './scope';
import { joinYearsMonths, yearsMonthsErrors, yearsMonthsParts } from './yearsMonths';

const PAGE_SIZE = 25;

const STATUS_TONE: Record<string, string> = {
  active: 'border-success-line bg-success-bg text-success',
  enrolled: 'border-success-line bg-success-bg text-success',
  completed: 'border-info-line bg-info-bg text-info',
  paused: 'border-warning-line bg-warning-bg text-warning',
  under_maintenance: 'border-warning-line bg-warning-bg text-warning',
  withdrawn: 'border-warning-line bg-warning-bg text-warning',
  registered: 'border-success-line bg-success-bg text-success',
  new: 'border-info-line bg-info-bg text-info',
  contacted: 'border-warning-line bg-warning-bg text-warning',
  visit_scheduled: 'border-warning-line bg-warning-bg text-warning',
  converted: 'border-success-line bg-success-bg text-success',
  submitted: 'border-info-line bg-info-bg text-info',
  under_review: 'border-warning-line bg-warning-bg text-warning',
  accepted: 'border-success-line bg-success-bg text-success',
  rejected: 'border-danger-line bg-danger-bg text-danger',
  scheduled: 'border-info-line bg-info-bg text-info',
  done: 'border-success-line bg-success-bg text-success',
  missed: 'border-danger-line bg-danger-bg text-danger',
};

const TONE: Record<Tone, string> = {
  success: 'border-success-line bg-success-bg text-success',
  warning: 'border-warning-line bg-warning-bg text-warning',
  info: 'border-info-line bg-info-bg text-info',
  danger: 'border-danger-line bg-danger-bg text-danger',
  neutral: 'border-line bg-subtle text-fg-muted',
};

/** A status column reads as a small pill: green for live, amber for on hold, grey for everything that has ended. */
function StatusBadge({ value, label, tone }: { value: string; label?: string; tone?: Tone }) {
  const text = label ?? (value ? value[0].toUpperCase() + value.slice(1) : '—');
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${tone ? TONE[tone] : (STATUS_TONE[value] ?? TONE.neutral)}`}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {text}
    </span>
  );
}

const toOption = (f: FieldDef, row: Record<string, unknown>): PickerOption => {
  const r = f.remote!;
  const detail = r.detail && row[r.detail] ? ` (${String(row[r.detail])})` : '';
  return { value: String(row[r.value]), label: `${remoteLabel(r, row)}${detail}`, name: remoteLabel(r, row) };
};

/** The label of an option loaded from another resource. */
function remoteLabel(r: { label: string } & RemoteExtras, row: Record<string, unknown>): string {
  return r.format ? r.format(row) : String(row[r.label]);
}

/** Options from a list, less the class sections the person may not use (see `RemoteExtras.sectionScoped`). */
function remoteOptions(r: { value: string; label: string; detail?: string } & RemoteExtras, items: Record<string, unknown>[], limitFor: (resource: string) => Set<string> | null) {
  const limit = r.sectionScoped ? limitFor(r.sectionScoped) : null;
  const detail = (row: Record<string, unknown>) => (r.detail && row[r.detail] ? ` (${String(row[r.detail])})` : '');
  return items.filter((row) => !limit || limit.has(String(row[r.value]))).map((row) => ({ value: String(row[r.value]), label: `${remoteLabel(r, row)}${detail(row)}` }));
}

const hasValue = (key: string) => (row: Record<string, unknown>) => row[key] !== null && row[key] !== undefined && String(row[key]).trim() !== '';

/** Filter choices: a value seen before (ignoring case) is not repeated. */
function distinctPicked(options: { value: string; label: string }[]) {
  const seen = new Set<string>();
  return options.filter((o) => {
    const k = o.value.trim().toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function searchRemote(client: OptionsClient, f: FieldDef, q: string): Promise<PickerOption[]> {
  if (q && q.length < (f.remote!.minChars ?? 0)) return Promise.resolve([]);
  return client(f.remote!.endpoint)
    .list({ page: 1, pageSize: 20, sort: undefined, q: q || undefined, filters: f.remote!.filters })
    .then((r) => r.items.map((row) => toOption(f, row)));
}

/** "East Delhi loop (R-01), inactive": the label of a current value the options filter leaves out. */
const offLabel = (f: FieldDef, label: string) => (f.remote?.filteredOut ? `${label}, ${f.remote.filteredOut}` : label);

/**
 * The options of a plain select, plus the value the edited row already has when the (filtered) options leave it out,
 * labelled from `remote.currentLabel` (and `currentDetail`), so an edit shows that value instead of silently another.
 */
function withCurrent(f: FieldDef, options: PickerOption[] | undefined, value: string, row?: Record<string, unknown>): PickerOption[] | undefined {
  const r = f.remote;
  if (!options || !r?.currentLabel || !row || value === '' || options.some((o) => o.value === value)) return options;
  if (!row[r.currentLabel]) return options;
  const detail = r.currentDetail && row[r.currentDetail] ? ` (${String(row[r.currentDetail])})` : '';
  return [...options, { value, label: offLabel(f, `${String(row[r.currentLabel])}${detail}`) }];
}

function describeRemote(client: OptionsClient, f: FieldDef, id: string, row?: Record<string, unknown>): Promise<PickerOption | null> {
  const r = f.remote!;
  const known = r.currentLabel && row ? row[r.currentLabel] : null;
  const fallback = known ? { value: id, label: String(known) } : null;
  if (r.currentLabel && !r.filters) return Promise.resolve(fallback);
  // A filtered picker looks the record up, to say when the current value is one the filter leaves out (an inactive stop).
  return client(r.endpoint)
    .get(id)
    .then((rec) => {
      const o = toOption(f, rec);
      const out = Object.entries(r.filters ?? {}).some(([k, v]) => String(rec[k] ?? '') !== v);
      return out ? { ...o, label: offLabel(f, o.label) } : o;
    })
    .catch(() => fallback);
}

/** An age as two small number fields, Years and Months, under one legend; the value is "years|months". */
function YearsMonthsControl({ field, value, error, onChange }: { field: FieldDef; value: string | number | boolean; error?: string; onChange: (v: string) => void }) {
  const id = useId();
  const [years, months] = yearsMonthsParts(value);
  const note = error ? `${id}-e` : field.hint ? `${id}-h` : undefined;
  const part = { type: 'number', inputMode: 'numeric', step: 1, min: 0, 'aria-invalid': error ? true : undefined, 'aria-describedby': note } as const;
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium text-fg">{field.required ? `${field.label} *` : field.label}</legend>
      <div className="grid grid-cols-2 gap-3">
        <Input label="Years" {...part} max={field.max === undefined ? undefined : Math.floor(field.max / 12)} value={years} onChange={(e) => onChange(joinYearsMonths(e.target.value, months))} />
        <Input label="Months" {...part} max={11} value={months} onChange={(e) => onChange(joinYearsMonths(years, e.target.value))} />
      </div>
      {error ? (
        <p id={`${id}-e`} className="text-sm text-danger">
          {error}
        </p>
      ) : field.hint ? (
        <p id={`${id}-h`} className="text-sm text-fg-muted">
          {field.hint}
        </p>
      ) : null}
    </fieldset>
  );
}

export function FieldControl({ field, value, error, onChange, options }: { field: FieldDef; value: string | number | boolean; error?: string; onChange: (v: string | number | boolean) => void; options?: { value: string; label: string }[] }) {
  const id = useId();
  if (field.kind === 'yearsMonths') return <YearsMonthsControl field={field} value={value} error={error} onChange={onChange} />;
  if (field.kind === 'checkbox') {
    // a refusal about a tick box (another default already exists) is shown under it, like any other field's
    const note = error ? `${id}-e` : field.hint ? `${id}-h` : undefined;
    return (
      <div className="flex flex-col gap-1">
        <label className="flex items-center gap-2 text-sm text-fg">
          <input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} aria-invalid={error ? true : undefined} aria-describedby={note} />
          {field.label}
        </label>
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
    );
  }
  if (field.kind === 'text' || field.kind === 'number' || field.kind === 'decimal' || field.kind === 'date' || field.kind === 'datetime' || field.kind === 'time') {
    return (
      <Input
        label={field.required ? `${field.label} *` : field.label}
        type={field.kind === 'number' ? 'number' : field.kind === 'date' ? 'date' : field.kind === 'datetime' ? 'datetime-local' : field.kind === 'time' ? 'time' : 'text'}
        inputMode={field.kind === 'decimal' ? 'decimal' : undefined}
        autoComplete={field.kind === 'decimal' ? 'off' : undefined}
        step={field.step}
        value={String(value)}
        onChange={(e) => {
          const el = e.target;
          if (field.upperCase && el.value !== el.value.toUpperCase()) {
            // Change the field itself and put the caret back, so typing in the middle does not jump to the end.
            const at = el.selectionStart;
            el.value = el.value.toUpperCase();
            if (at !== null) el.setSelectionRange(at, at);
          }
          onChange(el.value);
        }}
        autoCapitalize={field.upperCase ? 'characters' : undefined}
        error={error}
        hint={field.hint}
        maxLength={field.maxLength}
        min={field.kind === 'decimal' ? undefined : field.min}
        max={field.kind === 'decimal' ? undefined : field.max}
      />
    );
  }
  const common = 'w-full rounded-md border bg-surface px-3 text-base text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring ' + (error ? 'border-danger' : 'border-line');
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-fg">
        {field.required ? `${field.label} *` : field.label}
      </label>
      {field.kind === 'select' ? (
        <select id={id} className={`${common} h-10`} value={String(value)} onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-e` : undefined}>
          {!field.required ? <option value="">{field.emptyLabel ?? '—'}</option> : null}
          {field.required && value === '' ? (
            <option value="" disabled>
              Choose…
            </option>
          ) : null}
          {(options ?? field.options)?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <textarea id={id} className={`${common} min-h-24 py-2`} value={String(value)} onChange={(e) => onChange(e.target.value)} maxLength={field.maxLength} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-e` : undefined} />
      )}
      {error ? (
        <p id={`${id}-e`} className="text-sm text-danger">
          {error}
        </p>
      ) : field.hint ? (
        <p className="text-sm text-fg-muted">{field.hint}</p>
      ) : null}
    </div>
  );
}

const FILTER_CONTROL = 'h-10 rounded-md border border-line bg-surface px-3 text-sm text-fg shadow-soft hover:border-line-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle';

/** One filter above the table: a labelled select or date, or a tick box that narrows the list when ticked. */
function FilterControl({ filter, value, options, onChange }: { filter: FilterDef; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  if (filter.kind === 'date') return <input type="date" aria-label={filter.label} className={FILTER_CONTROL} value={value} onChange={(e) => onChange(e.target.value)} />;
  if (filter.kind === 'toggle') {
    return (
      <label className="flex h-10 items-center gap-2 text-sm text-fg">
        <input type="checkbox" checked={value === 'true'} onChange={(e) => onChange(e.target.checked ? 'true' : '')} />
        {filter.label}
      </label>
    );
  }
  if (filter.kind === 'link') {
    // Set only by a link from another screen (no list of names to pick from); shown while it narrows the list.
    if (!value) return null;
    return (
      <button type="button" onClick={() => onChange('')} className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-subtle px-3 text-sm text-fg hover:border-line-strong focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle">
        {`${filter.label}: chosen on the previous screen`}
        <span className="sr-only">, select to clear</span>
        <X aria-hidden="true" className="size-4" />
      </button>
    );
  }
  return (
    <select aria-label={filter.label} className={FILTER_CONTROL} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{`All ${filter.label.toLowerCase()}`}</option>
      {/* A link from another screen may choose a value whose name is not loaded (yet); say so instead of showing "All". */}
      {value && !options.some((o) => o.value === value) ? <option value={value}>Chosen on the previous screen</option> : null}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

type Editing = { mode: 'create' } | { mode: 'edit'; row: { id: string } };

/** The `q` in the address bar, when another screen sent the person here to find one record. */
function initialSearch(): string {
  return new URLSearchParams(window.location.search).get('q')?.trim() ?? '';
}

/**
 * List page for one resource: search, sortable columns, paging, and a side-sheet form. Add / Edit / Delete appear only
 * for users who hold the matching permission; the server enforces the same rules on every request.
 */
export function CrudPage<T extends { id: string }>({
  descriptor: d,
  client,
  optionsClient,
}: {
  descriptor: CrudDescriptor<T>;
  client: CrudClient<T, Record<string, unknown>>;
  /** Builds a client for another resource; needed only by fields with `remote` options. */
  optionsClient?: OptionsClient;
}) {
  const access = useAccessState();
  const [urlParams] = useSearchParams();
  const can = (code: string) => access.phase === 'ready' && access.access.can(code);
  const limitFor = useCallback((resource: string) => (access.phase === 'ready' ? sectionLimit(access.access, resource) : null), [access]);
  const canCreate = can(d.permissions.create);
  const canEdit = !d.fixedRows && can(d.permissions.edit);
  const canDelete = !d.fixedRows && can(d.permissions.delete);

  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState(d.defaultSort);
  // A hand-off from another screen can open the list already searched (?q=…), for example a student's code.
  const [search, setSearch] = useState(initialSearch);
  const [query, setQuery] = useState(initialSearch);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const latest = useRef(0);

  const [editing, setEditing] = useState<Editing | null>(null);
  const [values, setValues] = useState<FormValues>(() => blankValues(d.fields));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<T | null>(null);
  const [notice, setNotice] = useState('');
  const [acting, setActing] = useState<{ action: RowAction<T>; row: T } | null>(null);
  const [viewing, setViewing] = useState<T | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [actionValues, setActionValues] = useState<FormValues>({});
  const [actionErrors, setActionErrors] = useState<Record<string, string>>({});
  // A link from another screen (for example the admissions dashboard) can open the list already filtered: ?status=new.
  const [filterValues, setFilterValues] = useState<Record<string, string>>(() => {
    return Object.fromEntries((d.filters ?? []).flatMap((f) => (urlParams.get(f.key) ? [[f.key, urlParams.get(f.key) as string]] : [])));
  });
  const [filterOptions, setFilterOptions] = useState<Record<string, { value: string; label: string }[]>>({});
  const [remote, setRemote] = useState<Record<string, { value: string; label: string }[]>>({});

  // Options that come from another resource (for example the academic year of a term) load when the form first opens.
  useEffect(() => {
    if (!editing || !optionsClient) return;
    d.fields.forEach((f) => {
      const src = f.remote;
      if (!src || src.search || remote[f.key]) return;
      optionsClient(src.endpoint)
        .list({ page: 1, pageSize: 200, sort: undefined, filters: src.filters })
        .then((r) => setRemote((prev) => ({ ...prev, [f.key]: remoteOptions(src, r.items, limitFor) })))
        .catch(() => setRemote((prev) => ({ ...prev, [f.key]: [] })));
    });
  }, [editing, optionsClient, d.fields, remote, limitFor]);

  // Filters whose options come from another resource (the class filter) load once, when the page opens.
  useEffect(() => {
    if (!optionsClient) return;
    (d.filters ?? []).forEach((f) => {
      const src = f.remote;
      if (!src) return;
      optionsClient(src.endpoint)
        .list({ page: 1, pageSize: 200, sort: undefined })
        .then((r) => setFilterOptions((prev) => ({ ...prev, [f.key]: distinctPicked(remoteOptions(src, r.items.filter(hasValue(src.value)), limitFor)) })))
        .catch(() => setFilterOptions((prev) => ({ ...prev, [f.key]: [] })));
    });
  }, [optionsClient, d.filters, limitFor]);

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    setState('loading');
    try {
      const r = await client.list({ page, pageSize: PAGE_SIZE, sort, q: query, filters: filterValues });
      if (mine !== latest.current) return; // a newer request superseded this one
      setRows(r.items);
      setTotal(r.total);
      setState('ready');
    } catch (e) {
      if (mine !== latest.current) return;
      setError(e instanceof ApiError ? e.message : 'Something went wrong.');
      setState('error');
    }
  }, [client, page, sort, query, filterValues]);

  useEffect(() => {
    void load();
  }, [load]);

  const finishCustom = useCallback(
    (msg: string) => {
      setCustomOpen(false);
      setNotice(msg);
      toast.success(msg);
      void load();
    },
    [load],
  );

  const openCreate = () => {
    if (d.customCreate) {
      setCustomOpen(true);
      return;
    }
    const fieldKeys = new Set(d.fields.map((f) => f.key));
    const prefill = Object.fromEntries((d.filters ?? []).filter((f) => f.prefill && fieldKeys.has(f.key) && filterValues[f.key]).map((f) => [f.key, filterValues[f.key]]));
    setValues({ ...blankValues(d.fields), ...prefill });
    setFieldErrors({});
    setFormError('');
    setEditing({ mode: 'create' });
  };
  const openEdit = (row: T) => {
    setValues(d.toForm(row));
    setFieldErrors({});
    setFormError('');
    setEditing({ mode: 'edit', row });
  };
  // a refusal from an earlier attempt (a grade scale in use) must not show on another row's question
  const openDelete = (row: T) => {
    setFormError('');
    setDeleting(row);
  };
  const close = useCallback(() => setEditing(null), []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    // An age that cannot be turned into whole months is never sent (the server would only see a wrong number), nor a
    // form that breaks the screen's own rules.
    const local = { ...yearsMonthsErrors(d.fields, values), ...(d.validate?.(values) ?? {}) };
    if (Object.keys(local).length > 0) {
      setFieldErrors(local);
      setFormError('');
      return;
    }
    setFormError('');
    // decimals are checked here, so a mistyped score is pointed out before anything is sent
    const early = checkFields(d.fields, values);
    setFieldErrors(early);
    if (Object.keys(early).length > 0) return;
    setSaving(true);
    try {
      const input = d.toInput(values);
      if (editing.mode === 'create') await client.create(input);
      else await client.update(editing.row.id, input);
      const msg = editing.mode === 'create' ? `${cap(d.singular)} added.` : `${cap(d.singular)} saved.`;
      setNotice(msg);
      toast.success(msg);
      setEditing(null);
      await load();
    } catch (err) {
      const known = err instanceof ApiError ? d.errorMessages?.[err.code] : undefined;
      if (known) setFormError(known);
      else if (err instanceof ApiError && Object.keys(err.fields).length > 0) {
        setFieldErrors(err.fields);
        // A message for a field the form does not show (hidden, or not on this form) is said below the form instead.
        const shown = new Set(d.fields.filter((f) => isShown(f, values)).map((f) => f.key));
        const rest = Object.entries(err.fields).filter(([k]) => !shown.has(k)).map(([, m]) => m);
        if (rest.length > 0) setFormError(rest.join(' '));
      } else setFormError(err instanceof ApiError ? err.message : 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setSaving(true);
    try {
      await client.remove(deleting.id);
      setNotice(`${cap(d.singular)} deleted.`);
      toast.success(`${cap(d.singular)} deleted.`);
      setDeleting(null);
      if (rows.length === 1 && page > 1) setPage(page - 1);
      else await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? (d.errorMessages?.[err.code] ?? err.message) : 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  };

  const runAction = async () => {
    if (!acting || !optionsClient) return;
    setSaving(true);
    setFormError('');
    setActionErrors({});
    const form = acting.action.form;
    try {
      const result = await optionsClient(acting.action.endpoint(acting.row)).create((form ? form.toInput(actionValues) : {}) as never);
      const msg = acting.action.success(result as Record<string, unknown>);
      setNotice(msg);
      toast.success(msg);
      setActing(null);
      await load();
    } catch (err) {
      // a refusal about one of the dialog's own fields (a code already in use) shows under that field
      const own = form && err instanceof ApiError ? Object.fromEntries(Object.entries(err.fields).filter(([k]) => form.fields.some((f) => f.key === k))) : {};
      if (Object.keys(own).length > 0) {
        setActionErrors(own);
        return;
      }
      const fields = err instanceof ApiError ? Object.values(err.fields) : [];
      const known = err instanceof ApiError ? d.errorMessages?.[err.code] : undefined;
      setFormError(known ?? (fields.length > 0 ? fields.join(' ') : err instanceof ApiError ? err.message : 'Something went wrong.'));
    } finally {
      setSaving(false);
    }
  };

  const sortKey = sort.replace(/^-/, '');
  const descending = sort.startsWith('-');
  const toggleSort = (key: string) => {
    setSort(sortKey === key && !descending ? `-${key}` : key);
    setPage(1);
  };

  const filtered = Object.values(filterValues).some(Boolean);
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rowActions = (d.rowActions ?? []).filter((a) => can(a.permission));
  const rowLinks = (d.rowLinks ?? []).filter((a) => can(a.permission));
  const showActions = canEdit || canDelete || rowActions.length > 0 || rowLinks.length > 0;
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const cols = useMemo(() => d.columns, [d.columns]);
  const plural = d.plural ?? d.title.toLowerCase();

  return (
    <section className="space-y-4">
      <PageHeader
        title={d.title}
        description={total > 0 ? `${total} ${total === 1 ? d.singular : plural}` : undefined}
        actions={
          canCreate ? (
            <Button onClick={openCreate}>
              <Plus aria-hidden="true" className="size-4" />
              {d.customCreate?.label ?? `Add ${d.singular}`}
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-3">
      <div className="relative w-full max-w-sm">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
        <input type="search" aria-label={`Search ${d.title.toLowerCase()}`} placeholder={d.searchPlaceholder} value={search} onChange={(e) => setSearch(e.target.value)} className="h-10 w-full rounded-md border border-line bg-surface pl-10 pr-3 text-sm text-fg shadow-soft placeholder:text-fg-subtle hover:border-line-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle" />
      </div>
      {(d.filters ?? []).map((f) => (
        <FilterControl
          key={f.key}
          filter={f}
          value={filterValues[f.key] ?? ''}
          options={f.options ?? filterOptions[f.key] ?? []}
          onChange={(v) => {
            setFilterValues((prev) => ({ ...prev, [f.key]: v }));
            setPage(1);
          }}
        />
      ))}
      {d.toolbar ? <div className="sm:ml-auto">{d.toolbar({ sort, q: query, filters: filterValues })}</div> : null}
      </div>

      {/* the toast is what people see; this live region is what a screen reader hears */}
      <div role="status" aria-live="polite" className="sr-only">
        {notice}
      </div>

      {state === 'error' ? (
        <div role="alert" className="space-y-3 rounded-lg border border-danger-line bg-surface p-6 shadow-soft">
          <p className="text-fg">{error}</p>
          <Button variant="secondary" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm" aria-busy={state === 'loading'}>
            <thead className="border-b border-line-subtle text-[11px] uppercase tracking-[0.08em] text-fg-subtle">
              <tr>
                {cols.map((c) => (
                  <th key={c.key} scope="col" aria-sort={c.sort && sortKey === c.sort ? (descending ? 'descending' : 'ascending') : undefined} className="whitespace-nowrap px-5 py-3.5 font-semibold">
                    {c.sort ? (
                      <button type="button" className="inline-flex items-center gap-1 uppercase tracking-[inherit] hover:text-fg" onClick={() => toggleSort(c.sort!)}>
                        {c.label}
                        {sortKey === c.sort ? <span aria-hidden="true">{descending ? '↓' : '↑'}</span> : null}
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                ))}
                {showActions ? (
                  <th scope="col" className="px-5 py-3.5 text-right font-semibold">
                    Actions
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {state === 'ready' && rows.length === 0 ? (
                <tr>
                  <td colSpan={cols.length + (showActions ? 1 : 0)} className="px-5 py-16 text-center text-fg-muted">
                    <Inbox aria-hidden="true" className="mx-auto mb-3 size-6 text-fg-subtle" />
                    {query || filtered ? (query ? `No ${plural} match “${query}”.` : `No ${plural} match these filters.`) : `No ${plural} yet.`}
                    {!query && !filtered && canCreate ? ` Use “${d.customCreate?.label ?? `Add ${d.singular}`}” to create the first one.` : ''}
                  </td>
                </tr>
              ) : null}
              {state === 'loading' && rows.length === 0 ? (
                <tr>
                  <td colSpan={cols.length + (showActions ? 1 : 0)} className="px-5 py-16 text-center text-fg-muted">
                    Loading…
                  </td>
                </tr>
              ) : null}
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-line-subtle transition-colors last:border-0 hover:bg-canvas">
                  {cols.map((c, i) => (
                    <td key={c.key} className={i === 0 ? 'whitespace-nowrap px-5 py-3.5 font-medium text-fg' : 'px-5 py-3.5 text-fg-muted'}>
                      {i === 0 && d.detail ? (
                        <button type="button" className="rounded-sm text-left font-medium text-accent-fg underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle" onClick={() => setViewing(row)} aria-label={`View ${d.label(row)}`}>
                          {c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key] ?? '—')}
                        </button>
                      ) : c.tone ? (
                        <StatusBadge value={String((row as Record<string, unknown>)[c.key] ?? '')} label={c.render ? c.render(row) : undefined} tone={c.tone(row)} />
                      ) : c.key === 'status' ? (
                        <StatusBadge value={String((row as Record<string, unknown>).status ?? '')} label={c.render ? c.render(row) : undefined} />
                      ) : c.cell ? (
                        c.cell(row)
                      ) : c.render ? (
                        c.render(row)
                      ) : (
                        String((row as Record<string, unknown>)[c.key] ?? '—')
                      )}
                      {c.badge?.(row) ? <span className="ml-2 inline-flex items-center whitespace-nowrap rounded-full border border-info-line bg-info-bg px-2 py-0.5 text-xs font-medium text-info">{c.badge(row)}</span> : null}
                    </td>
                  ))}
                  {showActions ? (
                    <td className="px-5 py-2.5 text-right">
                      <div className="flex flex-wrap justify-end gap-1">
                      {rowLinks
                        .filter((a) => !a.visible || a.visible(row))
                        .map((a) => {
                          const Icon = a.icon ?? UserCheck;
                          return (
                            <Link key={a.key} to={a.href(row)} aria-label={`${a.label} ${d.label(row)}`} className="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-accent-fg hover:bg-subtle focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle">
                              <Icon aria-hidden="true" className="size-3.5" />
                              {a.label}
                            </Link>
                          );
                        })}
                      {rowActions
                        .filter((a) => !a.visible || a.visible(row))
                        .map((a) => {
                          const Icon = a.icon ?? FilePlus;
                          return (
                          <Button
                            key={a.key}
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setFormError('');
                              setActionErrors({});
                              setActionValues(blankValues(a.form?.fields ?? []));
                              setActing({ action: a, row });
                            }}
                            aria-label={`${a.label} ${d.label(row)}`}
                          >
                            <Icon aria-hidden="true" className="size-3.5" />
                            {a.label}
                          </Button>
                          );
                        })}
                      {canEdit && (d.canEditRow?.(row) ?? true) ? (
                        <Button size="sm" variant="ghost" onClick={() => openEdit(row)} aria-label={`Edit ${d.label(row)}`}>
                          <Pencil aria-hidden="true" className="size-3.5" />
                          Edit
                        </Button>
                      ) : null}
                      {canDelete && (d.canDeleteRow?.(row) ?? true) ? (
                        <Button size="sm" variant="ghost" className="hover:text-danger" onClick={() => openDelete(row)} aria-label={`Delete ${d.label(row)}`}>
                          <Trash2 aria-hidden="true" className="size-3.5" />
                          Delete
                        </Button>
                      ) : null}
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {state === 'ready' && total > 0 ? (
        <nav className="flex items-center justify-between text-sm text-fg-muted" aria-label="Pagination">
          <span>
            Showing {from}–{to} of {total}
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

      {editing ? (
        <Sheet open title={editing.mode === 'create' ? `Add ${d.singular}` : `Edit ${d.singular}`} onClose={close}>
          <form onSubmit={(e) => void submit(e)} className="flex flex-1 flex-col gap-4" noValidate>
            {editing.mode === 'edit' && d.editExtra ? d.editExtra(editing.row as T, { setValue: (key, value) => setValues((prev) => ({ ...prev, [key]: value })) }) : null}
            {d.fields.filter((f) => isShown(f, values)).map((f) =>
              f.kind === 'orderedList' && f.remote && optionsClient ? (
                <OrderedPicker
                  key={f.key}
                  label={f.label}
                  required={f.required}
                  hint={f.hint}
                  error={fieldErrors[f.key]}
                  value={decodePicked(values[f.key])}
                  onChange={(list) => setValues((prev) => ({ ...prev, [f.key]: encodePicked(list) }))}
                  search={(q) => searchRemote(optionsClient, f, q)}
                  max={f.maxItems ?? 50}
                />
              ) : f.remote?.search && optionsClient ? (
                <SearchPicker
                  key={f.key}
                  label={f.label}
                  required={f.required}
                  hint={f.hint}
                  error={fieldErrors[f.key]}
                  value={String(values[f.key] ?? '')}
                  onChange={(v) => setValues({ ...values, [f.key]: v })}
                  search={(q) => searchRemote(optionsClient, f, q)}
                  describe={(id) => describeRemote(optionsClient, f, id, editing.mode === 'edit' ? (editing.row as Record<string, unknown>) : undefined)}
                />
              ) : f.kind === 'custom' && f.editor && optionsClient ? (
                <f.editor key={f.key} field={f} value={values[f.key] ?? ''} error={fieldErrors[f.key]} values={values} client={optionsClient} onChange={(v) => setValues((prev) => ({ ...prev, [f.key]: v }))} />
              ) : f.placeholders && optionsClient ? (
                <PlaceholderField key={f.key} field={f} source={f.placeholders} values={values} error={fieldErrors[f.key]} client={optionsClient} onChange={(v) => setValues((prev) => ({ ...prev, [f.key]: v }))} />
              ) : (
                <FieldControl
                  key={f.key}
                  field={f}
                  value={values[f.key] ?? ''}
                  error={fieldErrors[f.key]}
                  options={withCurrent(f, remote[f.key], String(values[f.key] ?? ''), editing.mode === 'edit' ? (editing.row as Record<string, unknown>) : undefined)}
                  onChange={(v) => setValues({ ...values, [f.key]: v })}
                />
              ),
            )}
            {formError ? (
              <p role="alert" className="text-sm text-danger">
                {formError}
              </p>
            ) : null}
            <div className="sticky -bottom-8 -mx-8 -mb-8 mt-auto flex gap-2 border-t border-line-subtle bg-surface px-8 py-4">
              <Button type="submit" loading={saving}>
                Save
              </Button>
              <Button type="button" variant="secondary" onClick={close}>
                Cancel
              </Button>
            </div>
          </form>
        </Sheet>
      ) : null}

      {viewing && d.detail ? (
        <Sheet open title={d.label(viewing)} onClose={() => setViewing(null)}>
          <dl className="divide-y divide-line-subtle text-sm">
            {d.detail(viewing).map((item) => (
              <div key={item.label} className="grid grid-cols-[9rem_1fr] gap-3 py-2.5">
                <dt className="text-fg-muted">{item.label}</dt>
                <dd className="text-fg">{item.value}</dd>
              </div>
            ))}
          </dl>
        </Sheet>
      ) : null}

      {customOpen && d.customCreate && optionsClient ? (
        <Sheet open title={d.customCreate.label} onClose={() => setCustomOpen(false)}>
          {d.customCreate.render({ optionsClient, done: finishCustom, close: () => setCustomOpen(false) })}
        </Sheet>
      ) : null}

      {acting ? (
        <ConfirmDialog open title={acting.action.confirm(acting.row).title} onClose={() => setActing(null)}>
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void runAction();
            }}
          >
            <p className="text-sm text-fg-muted">{acting.action.confirm(acting.row).body}</p>
            {acting.action.form ? (
              <div className="mt-4 flex flex-col gap-4">
                {acting.action.form.fields.map((f) => (
                  <FieldControl key={f.key} field={f} value={actionValues[f.key] ?? ''} error={actionErrors[f.key]} onChange={(v) => setActionValues((prev) => ({ ...prev, [f.key]: v }))} />
                ))}
              </div>
            ) : null}
            {formError ? (
              <p role="alert" className="mt-3 text-sm text-danger">
                {formError}
              </p>
            ) : null}
            <div className="mt-5 flex gap-2">
              <Button type="submit" variant={acting.action.destructive ? 'destructive' : 'primary'} loading={saving}>
                {acting.action.label}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setActing(null)}>
                Cancel
              </Button>
            </div>
          </form>
        </ConfirmDialog>
      ) : null}

      {deleting ? (
        <ConfirmDialog open title={`Delete ${d.singular}?`} onClose={() => setDeleting(null)}>
          <p className="text-sm text-fg-muted">“{d.label(deleting)}” will be removed from the list.</p>
          {formError ? (
            <p role="alert" className="mt-3 text-sm text-danger">
              {formError}
            </p>
          ) : null}
          <div className="mt-5 flex gap-2">
            <Button variant="destructive" loading={saving} onClick={() => void confirmDelete()}>
              Delete
            </Button>
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
          </div>
        </ConfirmDialog>
      ) : null}
    </section>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
