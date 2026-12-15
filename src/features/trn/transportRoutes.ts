import { BusFront, ListOrdered } from 'lucide-react';
import { ApiError } from '../../crud/client';
import type { CrudDescriptor, FormValues } from '../../crud/descriptor';
import { distanceProblem, formatKm, kmToMetres, metresToKm } from './distance';

export interface TransportRoute {
  id: string;
  code: string;
  name: string;
  runs: 'pickup' | 'drop' | 'both';
  origin: string;
  destination: string;
  distanceMeters: number;
  estimatedMinutes: number;
  /** Optional, for example "Morning shift" (A-32). */
  shift: string | null;
  description: string | null;
  status: 'active' | 'inactive';
}

const RUNS = [
  { value: 'pickup', label: 'Morning pickup' },
  { value: 'drop', label: 'Drop after school' },
  { value: 'both', label: 'Pickup and drop' },
];
const runsLabel = (v: string | null) => RUNS.find((t) => t.value === v)?.label ?? '—';
const text = (v: string | number | boolean | undefined) => String(v ?? '').trim();
const orNull = (v: string | number | boolean | undefined) => text(v) || null;

/** A typed distance in metres; a bad value stops the save with a message under the field, in kilometres. */
function distanceInput(v: string | number | boolean | undefined): number {
  const typed = String(v ?? '');
  const problem = distanceProblem(typed);
  if (problem) throw new ApiError(400, 'validation_failed', { distanceMeters: problem }, problem);
  return kmToMetres(typed)!;
}

/**
 * TRN-14 Transport Routes. Started from scripts/gen_screen.mjs (scripts/screens/transport-routes.json), then edited by
 * hand: the distance is kilometres in the form and the list, metres in the API (./distance). Do not regenerate.
 */
export const transportRoutesDescriptor: CrudDescriptor<TransportRoute> = {
  singular: 'route',
  title: 'Transport routes',
  endpoint: '/transport-routes',
  permissions: { view: 'trn.transport_routes.view', create: 'trn.transport_routes.create', edit: 'trn.transport_routes.edit', delete: 'trn.transport_routes.delete' },
  defaultSort: 'code',
  searchPlaceholder: 'Search by code, name, start or end',
  label: (r) => r.name,
  columns: [
    { key: 'code', label: 'Code', sort: 'code' },
    { key: 'name', label: 'Name', sort: 'name' },
    { key: 'runs', label: 'Runs', sort: 'runs', render: (r) => runsLabel(r.runs) },
    { key: 'origin', label: 'From' },
    { key: 'destination', label: 'To' },
    { key: 'distanceMeters', label: 'Distance', sort: 'distanceMeters', render: (r) => formatKm(r.distanceMeters) },
    { key: 'estimatedMinutes', label: 'Time', sort: 'estimatedMinutes', render: (r) => `${r.estimatedMinutes}\u00a0min` },
    { key: 'shift', label: 'Shift', render: (r) => r.shift ?? '—' },
    { key: 'status', label: 'Status', render: (r) => (r.status === 'active' ? 'Active' : 'Inactive') },
  ],
  fields: [
    { key: 'code', label: 'Code', kind: 'text', required: true, maxLength: 20, hint: 'Short and unique, for example R-04.' },
    { key: 'name', label: 'Name', kind: 'text', required: true, maxLength: 100 },
    { key: 'runs', label: 'Runs', kind: 'select', required: true, defaultValue: 'both', options: RUNS },
    { key: 'origin', label: 'Starts at', kind: 'text', required: true, maxLength: 200 },
    { key: 'destination', label: 'Ends at', kind: 'text', required: true, maxLength: 200 },
    { key: 'distanceMeters', label: 'Distance in km', kind: 'number', required: true, min: 0.1, max: 500, step: 0.1, hint: 'At most one decimal, for example 12.5.' },
    { key: 'estimatedMinutes', label: 'Time for one trip, in minutes', kind: 'number', required: true, min: 1, max: 600 },
    { key: 'shift', label: 'Shift', kind: 'text', maxLength: 30, hint: 'Optional, for example Morning shift.' },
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
  // Hand-offs to the route's stops (in stop-number order) and to the vehicles that run it, filtered on this route.
  rowLinks: [
    { key: 'stops', label: 'Stops', icon: ListOrdered, permission: 'trn.transport_route_stop_mappings.view', href: (r) => `/transport-route-stop-mappings?routeId=${encodeURIComponent(r.id)}` },
    { key: 'vehicles', label: 'Vehicles', icon: BusFront, permission: 'trn.transport_route_vehicle_mappings.view', href: (r) => `/transport-route-vehicle-mappings?routeId=${encodeURIComponent(r.id)}` },
  ],
  filters: [
    { key: 'runs', label: 'Runs', kind: 'select', options: [
      { value: 'pickup', label: 'Morning pickup' },
      { value: 'drop', label: 'Drop after school' },
      { value: 'both', label: 'Pickup and drop' },
    ] },
    // The shifts already in use, each once (the server matches the shift ignoring case).
    { key: 'shift', label: 'Shifts', kind: 'select', remote: { endpoint: '/transport-routes', value: 'shift', label: 'shift' } },
    { key: 'status', label: 'Status', kind: 'select', options: [
      { value: 'active', label: 'Active' },
      { value: 'inactive', label: 'Inactive' },
    ] },
  ],
  toForm: (r): FormValues => ({
    code: r.code,
    name: r.name,
    runs: r.runs,
    origin: r.origin,
    destination: r.destination,
    distanceMeters: metresToKm(r.distanceMeters),
    estimatedMinutes: r.estimatedMinutes,
    shift: r.shift ?? '',
    description: r.description ?? '',
    status: r.status,
  }),
  toInput: (v) => ({
    code: text(v.code),
    name: text(v.name),
    runs: text(v.runs) || 'both',
    origin: text(v.origin),
    destination: text(v.destination),
    distanceMeters: distanceInput(v.distanceMeters),
    estimatedMinutes: Number(v.estimatedMinutes),
    shift: orNull(v.shift),
    description: orNull(v.description),
    status: text(v.status) || 'active',
  }),
};
