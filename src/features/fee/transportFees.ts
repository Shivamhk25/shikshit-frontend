import { createElement, Fragment } from 'react';
import type { CrudDescriptor, FieldDef, FormValues } from '../../crud/descriptor';
import { Pill } from '../../design-system';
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
  /** The route or stop name (route and stop only). With the transport module, the linked route's or stop's name, or the old text of a rate not linked yet. */
  appliesToRef?: string | null;
  /** With the transport module (A-32): the route or stop the rate points at. */
  routeId?: string | null;
  routeCode?: string | null;
  routeName?: string | null;
  stopId?: string | null;
  stopCode?: string | null;
  stopName?: string | null;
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

type AppliesTo = Pick<TransportFee, 'appliesTo' | 'appliesToRef' | 'studentCodes' | 'routeId' | 'routeCode' | 'routeName' | 'stopId' | 'stopCode' | 'stopName'>;

/** A route or stop rate that names its route or stop in text only (from before the transport module had them). */
export const isUnlinked = (r: AppliesTo) => (r.appliesTo === 'route' && !r.routeId) || (r.appliesTo === 'stop' && !r.stopId);

/** "One route: North loop (R-04)" for a linked rate, "One route: North loop" for text, "Chosen students (3)". */
export function appliesToText(r: AppliesTo): string {
  const base = label(APPLIES_TO, r.appliesTo);
  const linked = r.appliesTo === 'route' ? [r.routeName, r.routeCode] : r.appliesTo === 'stop' ? [r.stopName, r.stopCode] : [];
  if (linked[0]) return `${base}: ${linked[0]}${linked[1] ? ` (${linked[1]})` : ''}`;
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

const ROUTE_HINT = 'Only active routes are offered. A route a rate uses cannot be deleted while the rate points at it.';
/**
 * Founder answer A-42 (c): a rate may only be linked to an active route or stop, so the pickers offer only those. A rate
 * already linked to one made inactive later keeps it: the edit sheet shows its name marked "inactive".
 */
const ACTIVE_ONLY = { filters: { status: 'active' }, filteredOut: 'inactive' };

/**
 * Transport fees when the institute has the transport module (A-32): a route rate picks a route and a stop rate a stop
 * from Transport instead of typing a name, the list says which rates are still named in text only, and a filter finds
 * them. Without the module the screen is exactly `transportFeesDescriptor`.
 */
export function transportFeesDescriptorFor(trn: boolean): CrudDescriptor<TransportFee> {
  const d = transportFeesDescriptor;
  if (!trn) return d;
  const pickers: FieldDef[] = [
    { key: 'routeId', label: 'Route', kind: 'select', required: true, hint: ROUTE_HINT, visible: (v) => v.appliesTo === 'route', remote: { endpoint: '/transport-routes', value: 'id', label: 'name', detail: 'code', ...ACTIVE_ONLY, currentLabel: 'routeName', currentDetail: 'routeCode' } },
    { key: 'stopId', label: 'Stop', kind: 'select', required: true, hint: 'Type part of the stop name or code. Only active stops are offered. A stop a rate uses cannot be deleted while the rate points at it.', visible: (v) => v.appliesTo === 'stop', remote: { endpoint: '/transport-stops', value: 'id', label: 'name', detail: 'code', search: true, ...ACTIVE_ONLY, currentLabel: 'stopName' } },
  ];
  return {
    ...d,
    columns: d.columns.map((c) =>
      c.key === 'appliesTo'
        ? { ...c, cell: (r) => (isUnlinked(r) ? createElement(Fragment, null, appliesToText(r), ' ', createElement(Pill, { tone: 'warning', children: 'Not linked' })) : appliesToText(r)) }
        : c,
    ),
    filters: [...(d.filters ?? []), { key: 'unlinked', label: 'Not linked to a route or stop', kind: 'toggle' }],
    fields: d.fields.flatMap((f) => (f.key === 'appliesToRef' ? pickers : [f])),
    // A rate named before Transport had its routes: say what it was called, so the right route or stop can be picked.
    editExtra: (r) =>
      isUnlinked(r) && r.appliesToRef
        ? createElement('p', { className: 'rounded-md border border-warning-line bg-warning-bg px-3 py-2 text-sm text-fg' }, `This rate names “${r.appliesToRef}” in text. Choose the ${r.appliesTo} it means.`)
        : null,
    toForm: (r) => {
      const form = d.toForm(r);
      delete form.appliesToRef;
      return { ...form, routeId: r.routeId ?? '', stopId: r.stopId ?? '' };
    },
    // The server takes the route or stop by id now; the typed name is not sent.
    toInput: (v) => {
      const input = d.toInput(v);
      delete input.appliesToRef;
      return { ...input, routeId: v.appliesTo === 'route' ? orNull(v.routeId) : null, stopId: v.appliesTo === 'stop' ? orNull(v.stopId) : null };
    },
  };
}
