import type { CrudDescriptor, FormValues } from '../../crud/descriptor';
import { Pill, type PillTone } from '../../design-system';
import { formatDate } from '../adm/dates';
import { todayInIndia } from '../att/capture';

export interface RouteVehicle {
  id: string;
  routeId: string;
  routeCode: string;
  routeName: string;
  vehicleId: string;
  vehicleCode: string;
  registrationNumber: string;
  seats: number;
  vehicleStatus: 'active' | 'under_maintenance' | 'inactive';
  effectiveFrom: string;
  effectiveTo: string | null;
  morningTripStart: string | null;
  eveningTripStart: string | null;
  status: 'active' | 'inactive';
  remarks: string | null;
  otherVehiclesOnRoute: number;
}

const STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];
const text = (v: string | number | boolean | undefined) => String(v ?? '').trim();
const orNull = (v: string | number | boolean | undefined) => text(v) || null;

/**
 * What a transport manager should check about one assignment, in reading order: the seats, then each conflict the
 * server reports (the vehicle is not in service; other vehicles run the same route on some of these days). An
 * assignment with no conflict says so.
 */
export function assignmentChecks(r: Pick<RouteVehicle, 'seats' | 'vehicleStatus' | 'otherVehiclesOnRoute'>): { tone: PillTone; text: string }[] {
  const out: { tone: PillTone; text: string }[] = [{ tone: 'neutral', text: `${r.seats} ${r.seats === 1 ? 'seat' : 'seats'}` }];
  if (r.vehicleStatus === 'under_maintenance') out.push({ tone: 'warning', text: 'Vehicle under maintenance' });
  if (r.vehicleStatus === 'inactive') out.push({ tone: 'danger', text: 'Vehicle out of use' });
  if (r.otherVehiclesOnRoute > 0)
    out.push({ tone: 'info', text: `${r.otherVehiclesOnRoute} other ${r.otherVehiclesOnRoute === 1 ? 'vehicle' : 'vehicles'} on this route` });
  if (out.length === 1) out.push({ tone: 'success', text: 'No conflicts' });
  return out;
}

/** "1 Apr 2026 to 31 Mar 2027", or "From 1 Apr 2026" when there is no last day. */
export const period = (r: Pick<RouteVehicle, 'effectiveFrom' | 'effectiveTo'>) =>
  r.effectiveTo ? `${formatDate(r.effectiveFrom)} to ${formatDate(r.effectiveTo)}` : `From ${formatDate(r.effectiveFrom)}`;

const trips = (r: RouteVehicle) =>
  [r.morningTripStart ? `Morning ${r.morningTripStart}` : '', r.eveningTripStart ? `Evening ${r.eveningTripStart}` : ''].filter(Boolean).join(', ') || '—';

/**
 * TRN-16 Route vehicles: which vehicle runs which route, and from when. The server refuses one vehicle on two routes on
 * the same day; that message (400, field vehicleId) shows under the vehicle field. Other vehicles on the same route
 * are allowed and shown as a pill to check.
 */
export const routeVehiclesDescriptor: CrudDescriptor<RouteVehicle> = {
  singular: 'route vehicle',
  title: 'Route vehicles',
  endpoint: '/transport-route-vehicle-mappings',
  permissions: {
    view: 'trn.transport_route_vehicle_mappings.view',
    create: 'trn.transport_route_vehicle_mappings.create',
    edit: 'trn.transport_route_vehicle_mappings.edit',
    delete: 'trn.transport_route_vehicle_mappings.delete',
  },
  defaultSort: 'routeName,effectiveFrom',
  searchPlaceholder: 'Search by route, vehicle or remarks',
  label: (r) => `${r.vehicleCode} on ${r.routeName}`,
  columns: [
    { key: 'routeName', label: 'Route', sort: 'routeName' },
    { key: 'vehicleCode', label: 'Vehicle', sort: 'vehicleCode', render: (r) => `${r.vehicleCode} · ${r.registrationNumber}` },
    { key: 'effectiveFrom', label: 'Period', sort: 'effectiveFrom', render: period },
    { key: 'trips', label: 'Trips start', render: trips },
    {
      key: 'checks',
      label: 'Checks',
      render: (r) => assignmentChecks(r).map((c) => c.text).join(', '),
      cell: (r) => (
        <span className="flex flex-wrap gap-1.5">
          {assignmentChecks(r).map((c) => (
            <Pill key={c.text} tone={c.tone}>
              {c.text}
            </Pill>
          ))}
        </span>
      ),
    },
    { key: 'status', label: 'Status', render: (r) => (r.status === 'active' ? 'Active' : 'Inactive') },
  ],
  fields: [
    { key: 'routeId', label: 'Route', kind: 'select', required: true, remote: { endpoint: '/transport-routes', value: 'id', label: 'name' } },
    {
      key: 'vehicleId',
      label: 'Vehicle',
      kind: 'select',
      required: true,
      remote: { endpoint: '/transport-vehicles', value: 'id', label: 'code', detail: 'registrationNumber', search: true, currentLabel: 'vehicleCode' },
      hint: 'A vehicle runs one route at a time. A route can have several vehicles.',
    },
    { key: 'effectiveFrom', label: 'First day', kind: 'date', required: true, defaultValue: () => todayInIndia() },
    { key: 'effectiveTo', label: 'Last day', kind: 'date', hint: 'Included. Leave empty for until further notice.' },
    { key: 'morningTripStart', label: 'Morning trip starts', kind: 'time' },
    { key: 'eveningTripStart', label: 'Evening trip starts', kind: 'time' },
    { key: 'remarks', label: 'Remarks', kind: 'textarea', maxLength: 500 },
    { key: 'status', label: 'Status', kind: 'select', required: true, defaultValue: 'active', options: STATUSES },
  ],
  filters: [
    { key: 'routeId', label: 'Routes', kind: 'select', remote: { endpoint: '/transport-routes', value: 'id', label: 'name' } },
    { key: 'status', label: 'Status', kind: 'select', options: STATUSES },
  ],
  toForm: (r): FormValues => ({
    routeId: r.routeId,
    vehicleId: r.vehicleId,
    effectiveFrom: r.effectiveFrom,
    effectiveTo: r.effectiveTo ?? '',
    morningTripStart: r.morningTripStart ?? '',
    eveningTripStart: r.eveningTripStart ?? '',
    remarks: r.remarks ?? '',
    status: r.status,
  }),
  toInput: (v) => ({
    routeId: text(v.routeId),
    vehicleId: text(v.vehicleId),
    effectiveFrom: text(v.effectiveFrom),
    effectiveTo: orNull(v.effectiveTo),
    morningTripStart: orNull(v.morningTripStart),
    eveningTripStart: orNull(v.eveningTripStart),
    remarks: orNull(v.remarks),
    status: text(v.status) || 'active',
  }),
};
