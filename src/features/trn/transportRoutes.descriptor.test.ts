import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { transportRoutesDescriptor, type TransportRoute } from './transportRoutes';

const row = {"id":"id-1","code":"R-01","name":"East Delhi loop","runs":"both","origin":"Laxmi Nagar Chowk","destination":"School main gate","distanceMeters":12500,"estimatedMinutes":45,"description":null,"status":"active"} as TransportRoute;

describe('transportRoutes descriptor', () => {
  it('uses the trn.transport_routes permissions and the /transport-routes endpoint', () => {
    expect(transportRoutesDescriptor.endpoint).toBe('/transport-routes');
    expect(Object.values(transportRoutesDescriptor.permissions)).toEqual(['view', 'create', 'edit', 'delete'].map((a) => `trn.transport_routes.${a}`));
  });

  it('sends exactly the form fields, and a row round-trips through the form', () => {
    const keys = transportRoutesDescriptor.fields.map((f) => f.key).sort();
    expect(Object.keys(transportRoutesDescriptor.toInput({ ...blankValues(transportRoutesDescriptor.fields), distanceMeters: '12.5' })).sort()).toEqual(keys);
    expect(Object.keys(transportRoutesDescriptor.toForm(row)).sort()).toEqual(keys);
    expect(transportRoutesDescriptor.toInput(transportRoutesDescriptor.toForm(row))).toMatchObject({"code":"R-01","name":"East Delhi loop","runs":"both","distanceMeters":12500});
  });

  it('shows every column for a row and labels it for the delete question', () => {
    for (const c of transportRoutesDescriptor.columns) expect(String(c.render ? c.render(row) : row[c.key as keyof TransportRoute] ?? '')).not.toBe('undefined');
    expect(transportRoutesDescriptor.label(row)).toBe(row.name);
  });

  it('is registered with its permission, path and icon', () => {
    expect(registry.transport_routes?.permission).toBe('trn.transport_routes.view');
    expect(registry.transport_routes?.web?.path).toBe('/transport-routes');
    expect(NAV_ICONS.transport_routes).toBeDefined();
  });
});
