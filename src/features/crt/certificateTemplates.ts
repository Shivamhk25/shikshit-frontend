import type { CrudDescriptor, FormValues, PlaceholderSource } from '../../crud/descriptor';

export interface CertificateTemplate {
  id: string;
  code: string;
  title: string;
  signedBy: string | null;
  printQr: boolean;
  salutation: string | null;
  description: string | null;
  body: string;
  status: 'active' | 'inactive';
}

const text = (v: string | number | boolean | undefined) => String(v ?? '').trim();
const orNull = (v: string | number | boolean | undefined) => text(v) || null;

/** The same fixed list for every school (GET /certificate-templates/placeholders). */
const CERTIFICATE_PLACEHOLDERS = { endpoint: '/certificate-templates', id: 'placeholders' };
const bodyPlaceholders: PlaceholderSource = { from: () => CERTIFICATE_PLACEHOLDERS, open: true };
const salutationPlaceholders: PlaceholderSource = { from: () => CERTIFICATE_PLACEHOLDERS };

/**
 * CRT-03 Certificate templates: the wording of a certificate (bonafide, character, conduct). The body is plain text
 * with {{placeholders}}; the server refuses HTML tags (markup_not_allowed) and unknown names (unknown_placeholder), and
 * both refusals show on the field. Template text is shown only as text, never as markup.
 */
export const certificateTemplatesDescriptor: CrudDescriptor<CertificateTemplate> = {
  singular: 'certificate template',
  title: 'Certificate templates',
  endpoint: '/certificate-templates',
  permissions: { view: 'crt.certificate_templates.view', create: 'crt.certificate_templates.create', edit: 'crt.certificate_templates.edit', delete: 'crt.certificate_templates.delete' },
  defaultSort: 'title',
  searchPlaceholder: 'Search by title or code',
  label: (r) => r.title,
  filters: [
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
    { key: 'title', label: 'Title', sort: 'title' },
    { key: 'signedBy', label: 'Signed by', render: (r) => r.signedBy ?? '—' },
    { key: 'printQr', label: 'QR code', render: (r) => (r.printQr ? 'Yes' : 'No') },
    { key: 'description', label: 'Description', render: (r) => r.description ?? '—' },
    { key: 'status', label: 'Status', render: (r) => (r.status === 'active' ? 'Active' : 'Inactive') },
  ],
  fields: [
    { key: 'code', label: 'Code', kind: 'text', required: true, maxLength: 20 },
    { key: 'title', label: 'Title', kind: 'text', required: true, maxLength: 150, hint: 'For example Bonafide certificate.' },
    { key: 'signedBy', label: 'Signed by', kind: 'text', maxLength: 100, hint: 'The label under the signature line, for example Principal.' },
    { key: 'salutation', label: 'Salutation', kind: 'text', maxLength: 200, hint: 'For example To whom it may concern.', placeholders: salutationPlaceholders },
    {
      key: 'body',
      label: 'Certificate text',
      kind: 'textarea',
      required: true,
      maxLength: 10000,
      hint: 'Plain text. Leave a blank line to start a new paragraph.',
      placeholders: bodyPlaceholders,
    },
    { key: 'printQr', label: 'Print a QR code on the certificate', kind: 'checkbox', defaultValue: false },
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
    title: r.title,
    signedBy: r.signedBy ?? '',
    salutation: r.salutation ?? '',
    body: r.body,
    printQr: r.printQr,
    description: r.description ?? '',
    status: r.status,
  }),
  toInput: (v) => ({
    code: text(v.code),
    title: text(v.title),
    signedBy: orNull(v.signedBy),
    salutation: orNull(v.salutation),
    // the body keeps its own line breaks and spacing; the server trims the ends
    body: String(v.body ?? ''),
    printQr: v.printQr === true,
    description: orNull(v.description),
    status: text(v.status) || 'active',
  }),
};
