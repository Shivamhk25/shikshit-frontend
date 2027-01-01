import type { ComponentType, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { CrudClient } from './client';
/**
 * A master-data screen is described, not coded. The descriptor says what the resource is called, which permissions
 * guard it, which columns the table shows and which fields the form has; CrudPage does the rest (paging, sorting,
 * search, side-sheet form, field errors, permission-aware controls, empty/error states).
 */

// `orderedList` is an ordered, de-duplicated list of records picked from `remote` (with `search`); its form value is the
// JSON text made by crud/orderedList.ts.
/** `yearsMonths`: an age typed as years and months and sent as whole months (see `yearsMonths.ts`); `max` is in months. */
/** `decimal` is typed as text and checked before sending: at most `places` decimals (default 2), within `min`/`max`. */
export type FieldKind = 'text' | 'textarea' | 'number' | 'decimal' | 'date' | 'datetime' | 'time' | 'select' | 'checkbox' | 'custom' | 'yearsMonths' | 'orderedList';

/** Builds a client for another resource, for lookups. */
export type OptionsClient = (endpoint: string) => CrudClient<Record<string, unknown> & { id: string }, never>;

/** What a hand-written editor (`kind: 'custom'`) receives: its value, its server refusal and a way to change it. */
export interface CustomFieldProps {
  field: FieldDef;
  value: string | number | boolean;
  error?: string;
  values: FormValues;
  client: OptionsClient;
  onChange: (v: string | number | boolean) => void;
}

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  hint?: string;
  /** For `select`: allowed values and their labels. An optional select offers an empty choice. */
  options?: { value: string; label: string }[];
  /** For an optional `select`: what the empty choice reads (default "—"), for example "All classes". */
  emptyLabel?: string;
  maxLength?: number;
  /** For `text`: upper-case what is typed (registration numbers, codes stored in capitals). */
  upperCase?: boolean;
  min?: number;
  max?: number;
  /** For `number`: the step (0.5 for half credits). */
  step?: number;
  /** For `orderedList`: the most records the list may hold. */
  maxItems?: number;
  /** For `decimal`: how many decimal places are allowed (default 2). */
  places?: number;
  /** For `select`: load the options from another resource's list endpoint instead of listing them here. */
  remote?: { endpoint: string; value: string; label: string; /** Too many to load whole: the person searches instead (students, guardians). */ search?: boolean; /** A second field shown in brackets after the label, to tell two people (or two routes) with the same name apart. */ detail?: string; /** Searches shorter than this (but not empty) are not sent; the server refuses them. */ minChars?: number; /** The key on the edited row that holds the label of the current value, for lookups that have no single-record endpoint; for a plain select, it keeps a current value the filtered options leave out (an inactive route the rate already has). */ currentLabel?: string; /** For a plain select: the key on the edited row with that current value's detail (its code). */ currentDetail?: string; /** Sent with the options request, to offer only some rows (`{ status: 'active' }`). */ filters?: Record<string, string>; /** Said after the current value when `filters` leave it out ("inactive"). */ filteredOut?: string } & RemoteExtras;
  /** The starting value of a new item. A function is called each time the form opens (for "now"). */
  defaultValue?: string | number | boolean | (() => string);
  /** Show the field only while this holds for the form's current values (a route picker only for a route rate). */
  visible?: (values: FormValues) => boolean;
  /** Show the field only while another field of the form has this value (a weekday only for weekly rosters). */
  showWhen?: { key: string; equals: string };
  /** For `text` and `textarea`: the text may use {{placeholders}}; the list shows under the field and a click inserts one. */
  placeholders?: PlaceholderSource;
  /** For `custom`: the hand-written editor (an ordered list, a set of tick boxes). A list is kept as one comma-joined string. */
  editor?: ComponentType<CustomFieldProps>;
}

/** One name a template's text may use, as the server lists it: written in the text as {{name}}. */
export interface Placeholder {
  name: string;
  label: string;
  example: string;
}

/**
 * Where a field's placeholders come from: GET `{endpoint}/{id}` answering `{ items: Placeholder[] }`. `from` may depend on
 * the form (the document kind of a print template); null means "not yet", and `waiting` says what to do first.
 */
export interface PlaceholderSource {
  from: (values: FormValues) => { endpoint: string; id: string } | null;
  waiting?: string;
  /** Show the list open when the form opens (the main text); otherwise it opens on request. */
  open?: boolean;
}

/**
 * Extra ways to shape options loaded from another resource. `format` builds the label from the whole row ("Class 5 A").
 * `sectionScoped` names a resource ("asg.assignments"): when every scope the person holds for it is a class section,
 * only those class sections are offered (the option values must be class-section ids). The server checks it again.
 */
export interface RemoteExtras {
  format?: (row: Record<string, unknown>) => string;
  sectionScoped?: string;
}

/** The colour of a pill: green for live or done, amber for needs attention, blue for waiting, red for refused, grey for ended. */
export type Tone = 'success' | 'warning' | 'info' | 'danger' | 'neutral';

export interface ColumnDef<T> {
  key: string;
  label: string;
  /** Sort key sent to the API; omit when the column is not sortable. */
  sort?: string;
  render?: (row: T) => string;
  /** A small pill after the cell text ("From roster"); nothing when it returns null. */
  badge?: (row: T) => string | null;
  /** Richer content for the cell (pills); `render` stays the plain-text version. */
  cell?: (row: T) => ReactNode;
  /** Shows the cell as a pill of this tone (with `render` as its text), like the status column. */
  tone?: (row: T) => Tone;
}

/**
 * An action on one row that calls the server and changes nothing in the form: a POST to `endpoint(row)` after a
 * confirmation, with an empty body or the values of `form`. It shows only to people who hold `permission`, on rows
 * `visible` accepts.
 */
export interface RowAction<T> {
  key: string;
  label: string;
  permission: string;
  visible?: (row: T) => boolean;
  endpoint: (row: T) => string;
  /** The question asked before the call. */
  confirm: (row: T) => { title: string; body: string };
  /** What to tell the person once it worked, from the server's answer. */
  success: (result: Record<string, unknown>) => string;
  /** Fields asked for in the confirmation (a new code for a copy); `toInput` builds the request body from them. */
  form?: { fields: FieldDef[]; toInput: (values: FormValues) => Record<string, unknown> };
  /** Icon before the label; a new-file icon when omitted. */
  icon?: LucideIcon;
  /** The action cannot be undone (a withdrawal): the confirm button is red. */
  destructive?: boolean;
}

/** What the list shows right now: the sort, the search sent to the server and the filter values. */
export interface ListQuery {
  sort: string;
  q: string;
  filters: Record<string, string>;
}

/** What a custom "add" form gets from the page: clients for other endpoints, and the two ways to finish. */
export interface CreateContext {
  optionsClient: (endpoint: string) => CrudClient<Record<string, unknown> & { id: string }, never>;
  /** Closes the sheet, tells the person `message` and reloads the list. */
  done: (message: string) => void;
  close: () => void;
}

/** A link in a row's Actions cell that opens another screen (no server call). Shown to people who hold `permission`, on rows `visible` accepts. */
export interface RowLink<T> {
  key: string;
  label: string;
  permission: string;
  visible?: (row: T) => boolean;
  href: (row: T) => string;
  /** Icon before the label; a person-with-tick when omitted. */
  icon?: LucideIcon;
}

/**
 * A filter above the table. A select sends its value as a query parameter; a toggle sends "true" when ticked; a date
 * sends the day chosen (YYYY-MM-DD); a link filter is set only from the address bar by another screen and shows as a
 * chip that clears it.
 */
export interface FilterDef {
  key: string;
  label: string;
  kind: 'select' | 'toggle' | 'date' | 'link';
  options?: { value: string; label: string }[];
  /** Options loaded from another resource's list endpoint; `detail` is shown in brackets after the label. Rows without a value are skipped and repeats shown once (route shifts). */
  remote?: { endpoint: string; value: string; label: string; detail?: string } & RemoteExtras;
  /** A new item starts with this filter's value in the form field of the same key (bands added inside one grade scale). */
  prefill?: boolean;
}

export interface CrudDescriptor<T> {
  /** Singular name for buttons and dialogs: "room". */
  singular: string;
  title: string;
  /** Plural for counts and empty states, when the title is not one ("Entrance exam mapping" counts "class mappings"). Defaults to the title in lower case. */
  plural?: string;
  endpoint: string;
  /** Permission codes; the server enforces them, the page only hides what the user cannot use. */
  permissions: { view: string; create: string; edit: string; delete: string };
  columns: ColumnDef<T>[];
  fields: FieldDef[];
  defaultSort: string;
  searchPlaceholder: string;
  /** Text identifying a row in the delete confirmation. */
  label: (row: T) => string;
  /** Maps a stored row to form values. */
  toForm: (row: T) => FormValues;
  /** Maps form values to the request body. */
  toInput: (values: FormValues) => Record<string, unknown>;
  /** Checks run before saving; a message per field key stops the save and nothing is sent. The server checks again. */
  validate?: (values: FormValues) => Record<string, string>;
  /** Filters shown beside the search box; their values are sent with every list request. */
  filters?: FilterDef[];
  /** Extra buttons in each row's Actions cell. */
  rowActions?: RowAction<T>[];
  /** Extra links in each row's Actions cell, for hand-offs to another screen. */
  rowLinks?: RowLink<T>[];
  /**
   * Shown at the top of the edit sheet for an existing row (for example a student's photo). `form.setValue` changes a
   * field of the open form, for an extra that changes the record behind the form's back.
   */
  editExtra?: (row: T, form: { setValue: (key: string, value: string | number | boolean) => void }) => ReactNode;
  /** Rows are never edited or deleted on this screen (only row actions change them), whatever the person may do. */
  fixedRows?: boolean;
  /** Hides Edit on rows this returns false for (a sent circular). The server still refuses the change. */
  canEditRow?: (row: T) => boolean;
  /** Hides Delete on rows this returns false for. The server still refuses the delete. */
  canDeleteRow?: (row: T) => boolean;
  /** Label and value pairs shown in a read-only sheet when the first cell of a row is clicked. */
  detail?: (row: T) => { label: string; value: string }[];
  /** Replaces the fields form behind the add button, for a create that is not one record (a batch). */
  customCreate?: { label: string; render: (ctx: CreateContext) => ReactNode };
  /** Extra controls at the end of the search and filter row, given the list's current query (an export of what is shown). */
  toolbar?: (list: ListQuery) => ReactNode;
  /** Plain words for the server's problem codes on save or delete (409 day_closed), instead of its detail text. */
  errorMessages?: Record<string, string>;
}

export type FormValues = Record<string, string | number | boolean>;

/** Whether a field is on the form right now (see `FieldDef.showWhen`). */
export const isShown = (f: FieldDef, values: FormValues): boolean =>
  (!f.visible || f.visible(values)) && (!f.showWhen || String(values[f.showWhen.key] ?? '') === f.showWhen.equals);
/** A list form value (`custom` editors keep ids or codes as one comma-joined string) and back. */
export const splitList = (v: string | number | boolean | undefined): string[] => String(v ?? '').split(',').filter(Boolean);
export const joinList = (items: readonly string[]): string => items.join(',');

/** Starting values for a new item. */
export function blankValues(fields: FieldDef[]): FormValues {
  const out: FormValues = {};
  for (const f of fields) out[f.key] = (typeof f.defaultValue === 'function' ? f.defaultValue() : f.defaultValue) ?? (f.kind === 'checkbox' ? false : '');
  return out;
}

/** Filter choices from another resource's rows: rows without a value are skipped, a value seen before is not repeated. */
export function distinctOptions(rows: Record<string, unknown>[], value: string, label: string): { value: string; label: string }[] {
  const seen = new Set<string>();
  return rows.flatMap((row) => {
    const v = row[value];
    if (v === null || v === undefined || String(v).trim() === '') return [];
    const key = String(v).trim().toLowerCase();
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ value: String(v).trim(), label: String(row[label] ?? v).trim() }];
  });
}

/** Why a `decimal` field's value cannot be sent, or null when it can (empty is allowed unless the field is required). */
export function decimalError(f: FieldDef, raw: string | number | boolean | undefined): string | null {
  const v = String(raw ?? '').trim();
  if (v === '') return f.required ? `Enter the ${f.label.toLowerCase()}.` : null;
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(v)) return 'Enter a number, for example 8.5.';
  const places = f.places ?? 2;
  if ((v.split('.')[1] ?? '').length > places) return places === 0 ? 'Enter a whole number.' : `Use at most ${places} decimal places.`;
  const n = Number(v);
  if (f.min !== undefined && n < f.min) return `Enter ${f.min} or more.`;
  if (f.max !== undefined && n > f.max) return `Enter ${f.max} or less.`;
  return null;
}

/** Field errors found before anything is sent (decimal fields only; the server checks everything again). */
export function checkFields(fields: FieldDef[], values: FormValues): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    if (f.kind !== 'decimal') continue;
    const e = decimalError(f, values[f.key]);
    if (e) out[f.key] = e;
  }
  return out;
}

/** A decimal form value as the number to send, or null when it was left empty. */
export function decimalValue(v: string | number | boolean | undefined): number | null {
  const s = String(v ?? '').trim();
  return s === '' ? null : Number(s);
}
