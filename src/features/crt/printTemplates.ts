import type { CrudDescriptor, FormValues, PlaceholderSource } from '../../crud/descriptor';

export interface PrintTemplate {
  id: string;
  code: string;
  documentKind: 'fee_receipt' | 'transfer_certificate';
  title: string;
  note: string | null;
  noteOnlyWhenApplies: boolean;
  signedBy: string | null;
  perPage: number;
  footerNote: string | null;
  description: string | null;
  isDefault: boolean;
  printQr: boolean;
  status: 'active' | 'inactive';
}

/** The documents the product prints today (the server's fixed list). */
export const DOCUMENT_KINDS = [
  { value: 'fee_receipt', label: 'Fee receipt' },
  { value: 'transfer_certificate', label: 'Transfer certificate' },
];
const kindLabel = (v: string) => DOCUMENT_KINDS.find((k) => k.value === v)?.label ?? '—';
const text = (v: string | number | boolean | undefined) => String(v ?? '').trim();
const orNull = (v: string | number | boolean | undefined) => text(v) || null;

/** The tokens follow the chosen document: GET /print-templates/tokens/{kind}. */
const tokens = (open: boolean): PlaceholderSource => ({
  from: (v) => (DOCUMENT_KINDS.some((k) => k.value === v.documentKind) ? { endpoint: '/print-templates/tokens', id: String(v.documentKind) } : null),
  waiting: 'Choose the document first; each one has its own tokens.',
  open,
});

/**
 * CRT-05 Print templates: how a printed document looks (title, small print, signatory, copies per page, footer, QR).
 * One active template per document is the default; a second one is refused (another_default) on the default tick box.
 */
export const printTemplatesDescriptor: CrudDescriptor<PrintTemplate> = {
  singular: 'print template',
  title: 'Print templates',
  endpoint: '/print-templates',
  permissions: { view: 'crt.print_templates.view', create: 'crt.print_templates.create', edit: 'crt.print_templates.edit', delete: 'crt.print_templates.delete' },
  defaultSort: 'documentKind,title',
  searchPlaceholder: 'Search by title or code',
  label: (r) => r.title,
  filters: [
    { key: 'documentKind', label: 'Documents', kind: 'select', options: DOCUMENT_KINDS },
    { key: 'isDefault', label: 'Defaults only', kind: 'toggle' },
    {
      key: 'status',
      label: 'Statuses',
      kind: 'select',
      options: [
        { value: 'active', label: 'Active' },
        { value: 'inactive', label: 'Inactive' },
      ],
    },
  ],
  columns: [
    { key: 'code', label: 'Code', sort: 'code' },
    { key: 'documentKind', label: 'Document', sort: 'documentKind', render: (r) => kindLabel(r.documentKind) },
    { key: 'title', label: 'Title', sort: 'title' },
    { key: 'signedBy', label: 'Signed by', render: (r) => r.signedBy ?? '—' },
    { key: 'perPage', label: 'Copies per page', render: (r) => String(r.perPage) },
    { key: 'isDefault', label: 'Default', render: (r) => (r.isDefault ? 'Yes' : 'No') },
    { key: 'status', label: 'Status', render: (r) => (r.status === 'active' ? 'Active' : 'Inactive') },
  ],
  fields: [
    { key: 'code', label: 'Code', kind: 'text', required: true, maxLength: 20 },
    { key: 'documentKind', label: 'Document', kind: 'select', required: true, options: DOCUMENT_KINDS },
    { key: 'title', label: 'Title', kind: 'text', required: true, maxLength: 150 },
    { key: 'note', label: 'Note (small print)', kind: 'textarea', maxLength: 1000, hint: 'Plain text. It may use the tokens of the document.', placeholders: tokens(true) },
    { key: 'noteOnlyWhenApplies', label: 'Print the note only when every token in it has a value', kind: 'checkbox', defaultValue: false },
    { key: 'signedBy', label: 'Signed by', kind: 'text', maxLength: 100, hint: 'The label under the signature line, for example Cashier.' },
    { key: 'perPage', label: 'Copies per page', kind: 'number', required: true, min: 1, max: 4, defaultValue: 1, hint: 'Copies on one A4 page, for example 2 for a school copy and a parent copy.' },
    { key: 'footerNote', label: 'Footer note', kind: 'textarea', maxLength: 500, placeholders: tokens(false) },
    { key: 'isDefault', label: 'Use this template by default for its document', kind: 'checkbox', defaultValue: false, hint: 'Each document has at most one default, and it must be active.' },
    { key: 'printQr', label: 'Print a QR code on the document', kind: 'checkbox', defaultValue: false },
    { key: 'description', label: 'Description', kind: 'textarea', maxLength: 500 },
    {
      key: 'status',
      label: 'Status',
      kind: 'select',
      required: true,
      defaultValue: 'active',
      options: [
        { value: 'active', label: 'Active' },
        { value: 'inactive', label: 'Inactive' },
      ],
    },
  ],
  toForm: (r): FormValues => ({
    code: r.code,
    documentKind: r.documentKind,
    title: r.title,
    note: r.note ?? '',
    noteOnlyWhenApplies: r.noteOnlyWhenApplies,
    signedBy: r.signedBy ?? '',
    perPage: r.perPage,
    footerNote: r.footerNote ?? '',
    isDefault: r.isDefault,
    printQr: r.printQr,
    description: r.description ?? '',
    status: r.status,
  }),
  toInput: (v) => ({
    code: text(v.code),
    documentKind: text(v.documentKind),
    title: text(v.title),
    note: orNull(v.note),
    noteOnlyWhenApplies: v.noteOnlyWhenApplies === true,
    signedBy: orNull(v.signedBy),
    perPage: Number(v.perPage || 1),
    footerNote: orNull(v.footerNote),
    isDefault: v.isDefault === true,
    printQr: v.printQr === true,
    description: orNull(v.description),
    status: text(v.status) || 'active',
  }),
};
