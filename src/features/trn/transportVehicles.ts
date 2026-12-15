import type { CrudDescriptor, FormValues } from '../../crud/descriptor';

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
    description: orNull(v.description),
    status: text(v.status) || 'active',
  }),
};
