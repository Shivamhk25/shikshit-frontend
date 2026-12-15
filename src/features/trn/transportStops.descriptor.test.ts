import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { transportStopsDescriptor, type TransportStop } from './transportStops';

const row = {"id":"id-1","code":"ST-01","name":"Laxmi Nagar Chowk","zone":"East","landmark":"Opposite the metro station","latitude":28.630567,"longitude":77.277376,"description":null,"status":"active"} as TransportStop;

describe('transportStops descriptor', () => {
  it('uses the trn.transport_stops permissions and the /transport-stops endpoint', () => {
    expect(transportStopsDescriptor.endpoint).toBe('/transport-stops');
    expect(Object.values(transportStopsDescriptor.permissions)).toEqual(['view', 'create', 'edit', 'delete'].map((a) => `trn.transport_stops.${a}`));
  });

  it('sends exactly the form fields, and a row round-trips through the form', () => {
    const keys = transportStopsDescriptor.fields.map((f) => f.key).sort();
    expect(Object.keys(transportStopsDescriptor.toInput(blankValues(transportStopsDescriptor.fields))).sort()).toEqual(keys);
    expect(Object.keys(transportStopsDescriptor.toForm(row)).sort()).toEqual(keys);
    expect(transportStopsDescriptor.toInput(transportStopsDescriptor.toForm(row))).toMatchObject({"code":"ST-01","name":"Laxmi Nagar Chowk","zone":"East"});
  });

  it('shows every column for a row and labels it for the delete question', () => {
    for (const c of transportStopsDescriptor.columns) expect(String(c.render ? c.render(row) : row[c.key as keyof TransportStop] ?? '')).not.toBe('undefined');
    expect(transportStopsDescriptor.label(row)).toBe(row.name);
  });

  it('is registered with its permission, path and icon', () => {
    expect(registry.transport_stops?.permission).toBe('trn.transport_stops.view');
    expect(registry.transport_stops?.web?.path).toBe('/transport-stops');
    expect(NAV_ICONS.transport_stops).toBeDefined();
  });
});
