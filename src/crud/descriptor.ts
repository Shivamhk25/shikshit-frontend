import type { ComponentType, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { CrudClient } from './client';
/**
 * A master-data screen is described, not coded. The descriptor says what the resource is called, which permissions
 * guard it, which columns the table shows and which fields the form has; CrudPage does the rest (paging, sorting,
 * search, side-sheet form, field errors, permission-aware controls, empty/error states).
 */

export type FieldKind = 'text' | 'textarea' | 'number' | 'date' | 'datetime' | 'select' | 'checkbox' | 'custom';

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
  min?: number;
  max?: number;
  /** For `number`: the step (0.5 for half credits). */
  step?: number;
  /** For `select`: load the options from another resource's list endpoint instead of listing them here. */
  remote?: { endpoint: string; value: string; label: string; /** Too many to load whole: the person searches instead (students, guardians). */ search?: boolean; /** A second field shown in brackets after the label, to tell two people with the same name apart. */ detail?: string; /** Searches shorter than this (but not empty) are not sent; the server refuses them. */ minChars?: number; /** The key on the edited row that holds the label of the current value, for lookups that have no single-record endpoint. */ currentLabel?: string };
  /** The starting value of a new item. A function is called each time the form opens (for "now"). */
  defaultValue?: string | number | boolean | (() => string);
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

export interface ColumnDef<T> {
  key: string;
  label: string;
  /** Sort key sent to the API; omit when the column is not sortable. */
  sort?: string;
  render?: (row: T) => string;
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
  icon?: LucideIcon;
}

/** A link in a row's Actions cell that opens another screen (no server call). Shown to people who hold `permission`, on rows `visible` accepts. */
export interface RowLink<T> {
  key: string;
  label: string;
  permission: string;
  visible?: (row: T) => boolean;
  href: (row: T) => string;
}

/** A filter above the table. A select sends its value as a query parameter; a toggle sends "true" when ticked. */
export interface FilterDef {
  key: string;
  label: string;
  kind: 'select' | 'toggle';
  options?: { value: string; label: string }[];
  /** Options loaded from another resource's list endpoint. */
  remote?: { endpoint: string; value: string; label: string };
}

export interface CrudDescriptor<T> {
  /** Singular name for buttons and dialogs: "room". */
  singular: string;
  title: string;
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
}

export type FormValues = Record<string, string | number | boolean>;

/** A list form value (`custom` editors keep ids or codes as one comma-joined string) and back. */
export const splitList = (v: string | number | boolean | undefined): string[] => String(v ?? '').split(',').filter(Boolean);
export const joinList = (items: readonly string[]): string => items.join(',');

/** Starting values for a new item. */
export function blankValues(fields: FieldDef[]): FormValues {
  const out: FormValues = {};
  for (const f of fields) out[f.key] = (typeof f.defaultValue === 'function' ? f.defaultValue() : f.defaultValue) ?? (f.kind === 'checkbox' ? false : '');
  return out;
}
