import { createElement } from 'react';
import type { CrudDescriptor, FormValues } from '../../crud/descriptor';
import { Pill, type PillTone } from '../../design-system';

export interface TransportVehicle {
  id: string;
  code: string;
  registrationNumber: string;
  vehicleType: 'bus' | 'mini_bus' | 'van' | 'auto' | 'car' | 'other';
  make: string | null;
  model: string | null;
  color: string | null;
  seatingCapacity: number;
  fuelType: 'diesel' | 'petrol' | 'cng' | 'lpg' | 'electric' | 'hybrid' | null;
  isOwned: boolean;
  /** Last valid days of the documents (A-32); any may be empty. */
  fitnessExpiresOn: string | null;
  permitExpiresOn: string | null;
  insuranceExpiresOn: string | null;
  pucExpiresOn: string | null;
  /** From the earliest of the four dates, worked out by the server in India time; null when none is recorded. */
  documentStatus: DocumentStatus | null;
  description: string | null;
  status: 'active' | 'under_maintenance' | 'inactive';
}

const VEHICLE_TYPES = [
  { value: 'bus', label: 'Bus' },
  { value: 'mini_bus', label: 'Mini bus' },
  { value: 'van', label: 'Van' },
  { value: 'auto', label: 'Auto rickshaw' },
  { value: 'car', label: 'Car' },
  { value: 'other', label: 'Other' },
];
const FUEL_TYPES = [
  { value: 'diesel', label: 'Diesel' },
  { value: 'petrol', label: 'Petrol' },
  { value: 'cng', label: 'CNG' },
  { value: 'lpg', label: 'LPG' },
  { value: 'electric', label: 'Electric' },
  { value: 'hybrid', label: 'Hybrid' },
];
const VEHICLE_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'under_maintenance', label: 'Under maintenance' },
  { value: 'inactive', label: 'Inactive' },
];
export type DocumentStatus = 'valid' | 'expiring_soon' | 'expired';
export const DOCUMENT_STATUSES: { value: DocumentStatus; label: string; tone: PillTone }[] = [
  { value: 'valid', label: 'Valid', tone: 'success' },
  { value: 'expiring_soon', label: 'Expires soon', tone: 'warning' },
  { value: 'expired', label: 'Expired', tone: 'danger' },
];
/** The documents column as text: "Valid", "Expires soon", "Expired", or a dash when no date is recorded. */
export const documentsText = (v: DocumentStatus | null | undefined) => DOCUMENT_STATUSES.find((d) => d.value === v)?.label ?? '—';
/** The documents column as a pill; nothing but a dash when no date is recorded. */
export function documentsCell(v: DocumentStatus | null | undefined) {
  const d = DOCUMENT_STATUSES.find((x) => x.value === v);
  return d ? createElement(Pill, { tone: d.tone, children: d.label }) : '—';
}
const DOCUMENT_DATES = [
  { key: 'fitnessExpiresOn', label: 'Fitness certificate valid until' },
  { key: 'permitExpiresOn', label: 'Permit valid until' },
  { key: 'insuranceExpiresOn', label: 'Insurance valid until' },
  { key: 'pucExpiresOn', label: 'PUC certificate valid until' },
] as const;
const vehicleTypeLabel = (v: string | null) => VEHICLE_TYPES.find((t) => t.value === v)?.label ?? '—';
const vehicleStatusLabel = (v: string | null) => VEHICLE_STATUSES.find((t) => t.value === v)?.label ?? '—';
const text = (v: string | number | boolean | undefined) => String(v ?? '').trim();
const orNull = (v: string | number | boolean | undefined) => text(v) || null;

/** A registration number as the API stores it: capitals, one space between groups. */
export const plate = (v: string | number | boolean | undefined) => text(v).toUpperCase().replace(/\s+/g, ' ');

/**
 * TRN-15 Transport Vehicles. Started from scripts/gen_screen.mjs (scripts/screens/transport-vehicles.json), then edited
 * by hand: the registration number is upper-cased as it is typed and when it is sent. Do not regenerate.
 */
export const transportVehiclesDescriptor: CrudDescriptor<TransportVehicle> = {
  singular: 'vehicle',
  title: 'Transport vehicles',
  endpoint: '/transport-vehicles',
  permissions: { view: 'trn.transport_vehicles.view', create: 'trn.transport_vehicles.create', edit: 'trn.transport_vehicles.edit', delete: 'trn.transport_vehicles.delete' },
  defaultSort: 'code',
  searchPlaceholder: 'Search by code, registration, make or model',
  label: (r) => r.code,
  columns: [
    { key: 'code', label: 'Code', sort: 'code' },
    { key: 'registrationNumber', label: 'Registration', sort: 'registrationNumber' },
    { key: 'vehicleType', label: 'Type', sort: 'vehicleType', render: (r) => vehicleTypeLabel(r.vehicleType) },
    { key: 'seatingCapacity', label: 'Seats', sort: 'seatingCapacity' },
    { key: 'isOwned', label: 'Ownership', render: (r) => (r.isOwned ? 'Owned' : 'Hired') },
    { key: 'documentStatus', label: 'Documents', render: (r) => documentsText(r.documentStatus), cell: (r) => documentsCell(r.documentStatus) },
    { key: 'status', label: 'Status', render: (r) => vehicleStatusLabel(r.status) },
  ],
  fields: [
    { key: 'code', label: 'Fleet number', kind: 'text', required: true, maxLength: 20, hint: 'The school\'s own number, for example BUS-07.' },
    {
      key: 'registrationNumber',
      label: 'Registration number',
      kind: 'text',
      required: true,
      maxLength: 15,
      upperCase: true,
      hint: 'As on the number plate, for example MH 12 AB 1234.',
    },
    { key: 'vehicleType', label: 'Type', kind: 'select', required: true, defaultValue: 'bus', options: VEHICLE_TYPES },
    { key: 'make', label: 'Make', kind: 'text', maxLength: 50 },
    { key: 'model', label: 'Model', kind: 'text', maxLength: 50 },
    { key: 'color', label: 'Colour', kind: 'text', maxLength: 30 },
    { key: 'seatingCapacity', label: 'Seats for passengers', kind: 'number', required: true, min: 1, max: 100, hint: 'Not counting the driver.' },
    { key: 'fuelType', label: 'Fuel', kind: 'select', options: FUEL_TYPES },
    { key: 'isOwned', label: 'Owned by the school (untick when hired or contracted)', kind: 'checkbox', defaultValue: true },
    ...DOCUMENT_DATES.map((d, i) => ({ key: d.key, label: d.label, kind: 'date' as const, hint: i === 0 ? 'Optional. The Transport managers are reminded 30 days before, 7 days before and on the day.' : undefined })),
    { key: 'description', label: 'Description', kind: 'textarea', maxLength: 500 },
    { key: 'status', label: 'Status', kind: 'select', required: true, defaultValue: 'active', options: VEHICLE_STATUSES },
  ],
  filters: [
    { key: 'vehicleType', label: 'Type', kind: 'select', options: [
      { value: 'bus', label: 'Bus' },
      { value: 'mini_bus', label: 'Mini bus' },
      { value: 'van', label: 'Van' },
      { value: 'auto', label: 'Auto rickshaw' },
      { value: 'car', label: 'Car' },
      { value: 'other', label: 'Other' },
    ] },
    { key: 'status', label: 'Status', kind: 'select', options: [
      { value: 'active', label: 'Active' },
      { value: 'under_maintenance', label: 'Under maintenance' },
      { value: 'inactive', label: 'Inactive' },
    ] },
    { key: 'documentStatus', label: 'Documents', kind: 'select', options: DOCUMENT_STATUSES.map(({ value, label }) => ({ value, label })) },
  ],
  toForm: (r): FormValues => ({
    code: r.code,
    registrationNumber: r.registrationNumber,
    vehicleType: r.vehicleType,
    make: r.make ?? '',
    model: r.model ?? '',
    color: r.color ?? '',
    seatingCapacity: r.seatingCapacity,
    fuelType: r.fuelType ?? '',
    isOwned: r.isOwned,
    ...Object.fromEntries(DOCUMENT_DATES.map((d) => [d.key, r[d.key] ?? ''])),
    description: r.description ?? '',
    status: r.status,
  }),
  toInput: (v) => ({
    code: text(v.code),
    registrationNumber: plate(v.registrationNumber),
    vehicleType: text(v.vehicleType) || 'bus',
    make: orNull(v.make),
    model: orNull(v.model),
    color: orNull(v.color),
    seatingCapacity: Number(v.seatingCapacity),
    fuelType: orNull(v.fuelType),
    isOwned: v.isOwned === true,
    ...Object.fromEntries(DOCUMENT_DATES.map((d) => [d.key, orNull(v[d.key])])),
    description: orNull(v.description),
    status: text(v.status) || 'active',
  }),
};
