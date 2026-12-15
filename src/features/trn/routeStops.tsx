import { ApiError } from '../../crud/client';
import type { CrudDescriptor, FormValues } from '../../crud/descriptor';
import { formatStopDistance, kmToMetres, metresToKm, stopDistanceProblem } from './distance';

export interface RouteStop {
  id: string;
  routeId: string;
  routeCode: string;
  routeName: string;
  stopId: string;
  stopCode: string;
  stopName: string;
  stopNumber: number;
  stopType: 'pickup' | 'drop' | 'both';
  pickupArrival: string | null;
  pickupDeparture: string | null;
  dropArrival: string | null;
  dropDeparture: string | null;
  distanceFromPreviousMeters: number | null;
  remarks: string | null;
  status: 'active' | 'inactive';
}

export const STOP_TYPES = [
  { value: 'both', label: 'Pickup and drop' },
  { value: 'pickup', label: 'Pickup only' },
  { value: 'drop', label: 'Drop only' },
];
const STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];
const stopTypeLabel = (v: string) => STOP_TYPES.find((t) => t.value === v)?.label ?? '—';
const text = (v: string | number | boolean | undefined) => String(v ?? '').trim();
const orNull = (v: string | number | boolean | undefined) => text(v) || null;

/** "07:10–07:12", one time when the bus does not wait, or a dash. */
export function timeSpan(arrival: string | null, departure: string | null): string {
  if (!arrival && !departure) return '—';
  if (!arrival || !departure || arrival === departure) return (arrival ?? departure)!;
  return `${arrival}\u2013${departure}`;
}

/** A time span kept on one line, so "07:10–07:12" never breaks at the dash. */
const oneLine = (t: string) => <span className="whitespace-nowrap">{t}</span>;

/** The typed gap from the previous stop in whole metres, or null when blank; a bad value stops the save at the field. */
function distanceInput(v: string | number | boolean | undefined): number | null {
  const typed = String(v ?? '');
  const problem = stopDistanceProblem(typed);
  if (problem) throw new ApiError(400, 'validation_failed', { distanceFromPreviousMeters: problem }, problem);
  return typed.trim() === '' ? null : kmToMetres(typed, 3);
}

/** The position typed in the form: blank is 0, which the server reads as "after the last stop". */
const position = (v: string | number | boolean | undefined) => (text(v) === '' ? 0 : Number(v));

/**
 * TRN-19 Route stops: which stops a route calls at, in order, and when. The route list links here with ?routeId=…, so
 * the list opens on that route's stops in stop-number order (the server's default sort is route, then stop number).
 */
export const routeStopsDescriptor: CrudDescriptor<RouteStop> = {
  singular: 'route stop',
  title: 'Route stops',
  endpoint: '/transport-route-stop-mappings',
  permissions: {
    view: 'trn.transport_route_stop_mappings.view',
    create: 'trn.transport_route_stop_mappings.create',
    edit: 'trn.transport_route_stop_mappings.edit',
    delete: 'trn.transport_route_stop_mappings.delete',
  },
  defaultSort: 'routeName,stopNumber',
  searchPlaceholder: 'Search by route or stop',
  label: (r) => `${r.stopName} on ${r.routeName}`,
  columns: [
    { key: 'routeName', label: 'Route', sort: 'routeName' },
    { key: 'stopNumber', label: 'No.', sort: 'stopNumber' },
    { key: 'stopName', label: 'Stop', sort: 'stopName', render: (r) => `${r.stopName} (${r.stopCode})` },
    { key: 'stopType', label: 'Students', sort: 'stopType', render: (r) => stopTypeLabel(r.stopType) },
    { key: 'pickup', label: 'Pickup', render: (r) => timeSpan(r.pickupArrival, r.pickupDeparture), cell: (r) => oneLine(timeSpan(r.pickupArrival, r.pickupDeparture)) },
    { key: 'drop', label: 'Drop', render: (r) => timeSpan(r.dropArrival, r.dropDeparture), cell: (r) => oneLine(timeSpan(r.dropArrival, r.dropDeparture)) },
    { key: 'distanceFromPreviousMeters', label: 'From previous', render: (r) => formatStopDistance(r.distanceFromPreviousMeters) },
    { key: 'status', label: 'Status', render: (r) => (r.status === 'active' ? 'Active' : 'Inactive') },
  ],
  fields: [
    {
      key: 'routeId',
      label: 'Route',
      kind: 'select',
      required: true,
      remote: { endpoint: '/transport-routes', value: 'id', label: 'name' },
      hint: 'Cannot be changed later. To move a stop, remove it here and add it to the other route.',
    },
    {
      key: 'stopId',
      label: 'Stop',
      kind: 'select',
      required: true,
      remote: { endpoint: '/transport-stops', value: 'id', label: 'name', detail: 'code', search: true, currentLabel: 'stopName' },
      hint: 'A stop can be on a route only once.',
    },
    {
      key: 'stopNumber',
      label: 'Stop number (0 = at the end)',
      kind: 'number',
      min: 0,
      max: 200,
      step: 1,
      defaultValue: 0,
      hint: 'Leave 0 to add the stop at the end, after the last one. 1 puts it first. A number already in use puts this stop there and moves that stop and the ones after it one place down.',
    },
    { key: 'stopType', label: 'Students here', kind: 'select', required: true, defaultValue: 'both', options: STOP_TYPES },
    { key: 'pickupArrival', label: 'Morning pickup: bus arrives', kind: 'time', hint: 'Times must not go back as the stop number rises.' },
    { key: 'pickupDeparture', label: 'Morning pickup: bus leaves', kind: 'time' },
    { key: 'dropArrival', label: 'Afternoon drop: bus arrives', kind: 'time' },
    { key: 'dropDeparture', label: 'Afternoon drop: bus leaves', kind: 'time' },
    {
      key: 'distanceFromPreviousMeters',
      label: 'Distance from the previous stop, in km',
      kind: 'number',
      min: 0,
      max: 500,
      step: 0.001,
      hint: 'Optional. Up to three decimals: 0.35 is 350 m.',
    },
    { key: 'remarks', label: 'Remarks', kind: 'textarea', maxLength: 500 },
    { key: 'status', label: 'Status', kind: 'select', required: true, defaultValue: 'active', options: STATUSES },
  ],
  filters: [
    { key: 'routeId', label: 'Routes', kind: 'select', remote: { endpoint: '/transport-routes', value: 'id', label: 'name' } },
    { key: 'stopType', label: 'Students', kind: 'select', options: STOP_TYPES },
    { key: 'status', label: 'Status', kind: 'select', options: STATUSES },
  ],
  toForm: (r): FormValues => ({
    routeId: r.routeId,
    stopId: r.stopId,
    stopNumber: r.stopNumber,
    stopType: r.stopType,
    pickupArrival: r.pickupArrival ?? '',
    pickupDeparture: r.pickupDeparture ?? '',
    dropArrival: r.dropArrival ?? '',
    dropDeparture: r.dropDeparture ?? '',
    distanceFromPreviousMeters: r.distanceFromPreviousMeters === null ? '' : metresToKm(r.distanceFromPreviousMeters),
    remarks: r.remarks ?? '',
    status: r.status,
  }),
  toInput: (v) => ({
    routeId: text(v.routeId),
    stopId: text(v.stopId),
    stopNumber: position(v.stopNumber),
    stopType: text(v.stopType) || 'both',
    pickupArrival: orNull(v.pickupArrival),
    pickupDeparture: orNull(v.pickupDeparture),
    dropArrival: orNull(v.dropArrival),
    dropDeparture: orNull(v.dropDeparture),
    distanceFromPreviousMeters: distanceInput(v.distanceFromPreviousMeters),
    remarks: orNull(v.remarks),
    status: text(v.status) || 'active',
  }),
};
