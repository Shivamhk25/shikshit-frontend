import type { CrudDescriptor, FormValues } from '../../crud/descriptor';
import { formatPaise, fromHundredths, toHundredths } from './money';

export interface TransportFee {
  id: string;
  code: string;
  chargeType: 'fixed' | 'per_km';
  transportType: 'bus' | 'van' | 'auto' | 'other';
  /** Paise; per kilometre when the charge type is per_km. */
  amount: number;
  currency: string;
  billingFrequency: string;
  appliesTo: 'all' | 'new_students' | 'existing_students' | 'transport_users' | 'route' | 'stop' | 'chosen_students';
  /** The route or stop name (route and stop only). */
  appliesToRef?: string | null;
  /** The chosen students' codes, comma-separated (chosen_students only). */
  studentCodes?: string | null;
  effectiveFrom: string;
  effectiveUntil: string | null;
  remarks: string | null;
  status: 'active' | 'inactive';
}

export const TRANSPORT_TYPES = [
  { value: 'bus', label: 'Bus' },
  { value: 'van', label: 'Van' },
  { value: 'auto', label: 'Auto' },
  { value: 'other', label: 'Other' },
];
export const FREQUENCIES = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'half_yearly', label: 'Half yearly' },
  { value: 'annually', label: 'Annually' },
  { value: 'once', label: 'Once' },
];
export const APPLIES_TO = [
  { value: 'all', label: 'All students' },
  { value: 'new_students', label: 'New students' },
  { value: 'existing_students', label: 'Existing students' },
  { value: 'transport_users', label: 'Students who use transport' },
  { value: 'route', label: 'One route' },
  { value: 'stop', label: 'One stop' },
  { value: 'chosen_students', label: 'Chosen students' },
];

/** "One route: North loop", "Chosen students (3)". */
export function appliesToText(r: Pick<TransportFee, 'appliesTo' | 'appliesToRef' | 'studentCodes'>): string {
  const base = label(APPLIES_TO, r.appliesTo);
  if ((r.appliesTo === 'route' || r.appliesTo === 'stop') && r.appliesToRef) return `${base}: ${r.appliesToRef}`;
  if (r.appliesTo === 'chosen_students' && r.studentCodes) return `${base} (${r.studentCodes.split(',').length})`;
  return base;
}

const label = (list: { value: string; label: string }[], v: string) => list.find((x) => x.value === v)?.label ?? v;
const text = (v: string | number | boolean | undefined) => String(v ?? '').trim();
const orNull = (v: string | number | boolean | undefined) => text(v) || null;

/** "₹1,500" or "₹12 per km". */
export function rateText(r: Pick<TransportFee, 'chargeType' | 'amount'>): string {
  return r.chargeType === 'per_km' ? `${formatPaise(r.amount)} per km` : formatPaise(r.amount);
}

/** FEE-12 Transport fees: reference rates, typed in rupees and sent in paise. They are not billed to students yet. */
export const transportFeesDescriptor: CrudDescriptor<TransportFee> = {
  singular: 'transport fee',
  title: 'Transport fees',
  endpoint: '/transport-fees',
  permissions: { view: 'fee.transport_fees.view', create: 'fee.transport_fees.create', edit: 'fee.transport_fees.edit', delete: 'fee.transport_fees.delete' },
  defaultSort: 'code',
  searchPlaceholder: 'Search by code or remarks',
  label: (r) => r.code,
  columns: [
    { key: 'code', label: 'Code', sort: 'code' },
    { key: 'amount', label: 'Amount', sort: 'amount', render: rateText },
    { key: 'transportType', label: 'Transport', render: (r) => label(TRANSPORT_TYPES, r.transportType) },
    { key: 'billingFrequency', label: 'Billed', render: (r) => label(FREQUENCIES, r.billingFrequency) },
    { key: 'appliesTo', label: 'Applies to', render: appliesToText },
    { key: 'effectiveFrom', label: 'From', sort: 'effectiveFrom' },
    { key: 'effectiveUntil', label: 'Until', render: (r) => r.effectiveUntil ?? 'Open-ended' },
    { key: 'status', label: 'Status', render: (r) => (r.status === 'active' ? 'Active' : 'Inactive') },
  ],
  filters: [
    { key: 'chargeType', label: 'Charge', kind: 'select', options: [{ value: 'fixed', label: 'Fixed' }, { value: 'per_km', label: 'Per km' }] },
    { key: 'transportType', label: 'Transport', kind: 'select', options: TRANSPORT_TYPES },
  ],
  fields: [
    { key: 'code', label: 'Code', kind: 'text', required: true, maxLength: 20 },
    { key: 'chargeType', label: 'Charge type', kind: 'select', required: true, defaultValue: 'fixed', options: [{ value: 'fixed', label: 'Fixed amount' }, { value: 'per_km', label: 'Rate per kilometre' }] },
    { key: 'transportType', label: 'Transport type', kind: 'select', required: true, defaultValue: 'bus', options: TRANSPORT_TYPES },
    { key: 'amount', label: 'Amount (₹)', kind: 'number', required: true, min: 0.01, step: 0.01, hint: 'For a rate per kilometre, the rupees charged for each kilometre.' },
    { key: 'billingFrequency', label: 'Billing frequency', kind: 'select', required: true, defaultValue: 'monthly', options: FREQUENCIES },
    { key: 'appliesTo', label: 'Applies to', kind: 'select', required: true, defaultValue: 'all', options: APPLIES_TO },
    { key: 'appliesToRef', label: 'Route or stop name', kind: 'text', maxLength: 100, hint: 'Only for “One route” or “One stop”, until routes are set up in Transport.' },
    { key: 'studentCodes', label: 'Chosen students', kind: 'textarea', maxLength: 6000, hint: 'Only for “Chosen students”: student codes separated by commas or new lines (at most 500).' },
    { key: 'effectiveFrom', label: 'Effective from', kind: 'date', required: true },
    { key: 'effectiveUntil', label: 'Effective until', kind: 'date', hint: 'Leave empty if it has no end.' },
    { key: 'remarks', label: 'Remarks', kind: 'textarea', maxLength: 500 },
    { key: 'status', label: 'Status', kind: 'select', required: true, defaultValue: 'active', options: [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }] },
  ],
  toForm: (r): FormValues => ({ code: r.code, chargeType: r.chargeType, transportType: r.transportType, amount: fromHundredths(r.amount), billingFrequency: r.billingFrequency,
    appliesTo: r.appliesTo, appliesToRef: r.appliesToRef ?? '', studentCodes: r.studentCodes ?? '', effectiveFrom: r.effectiveFrom, effectiveUntil: r.effectiveUntil ?? '', remarks: r.remarks ?? '', status: r.status }),
  toInput: (v) => ({
    code: text(v.code),
    chargeType: text(v.chargeType) || 'fixed',
    transportType: text(v.transportType) || 'bus',
    amount: toHundredths(v.amount),
    billingFrequency: text(v.billingFrequency) || 'monthly',
    appliesTo: text(v.appliesTo) || 'all',
    appliesToRef: orNull(v.appliesToRef),
    studentCodes: orNull(v.studentCodes),
    effectiveFrom: text(v.effectiveFrom),
    effectiveUntil: orNull(v.effectiveUntil),
    remarks: orNull(v.remarks),
    status: text(v.status) || 'active',
  }),
};
