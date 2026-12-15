import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { transportVehiclesDescriptor, type TransportVehicle } from './transportVehicles';

const row = {"id":"id-1","code":"BUS-07","registrationNumber":"DL 1P C 4521","vehicleType":"bus","make":"Tata","model":"Starbus","color":"Yellow","seatingCapacity":40,"fuelType":"cng","isOwned":true,"description":null,"status":"active"} as TransportVehicle;

describe('transportVehicles descriptor', () => {
  it('uses the trn.transport_vehicles permissions and the /transport-vehicles endpoint', () => {
    expect(transportVehiclesDescriptor.endpoint).toBe('/transport-vehicles');
    expect(Object.values(transportVehiclesDescriptor.permissions)).toEqual(['view', 'create', 'edit', 'delete'].map((a) => `trn.transport_vehicles.${a}`));
  });

  it('sends exactly the form fields, and a row round-trips through the form', () => {
    const keys = transportVehiclesDescriptor.fields.map((f) => f.key).sort();
    expect(Object.keys(transportVehiclesDescriptor.toInput(blankValues(transportVehiclesDescriptor.fields))).sort()).toEqual(keys);
    expect(Object.keys(transportVehiclesDescriptor.toForm(row)).sort()).toEqual(keys);
    expect(transportVehiclesDescriptor.toInput(transportVehiclesDescriptor.toForm(row))).toMatchObject({"code":"BUS-07","registrationNumber":"DL 1P C 4521","vehicleType":"bus"});
  });

  it('shows every column for a row and labels it for the delete question', () => {
    for (const c of transportVehiclesDescriptor.columns) expect(String(c.render ? c.render(row) : row[c.key as keyof TransportVehicle] ?? '')).not.toBe('undefined');
    expect(transportVehiclesDescriptor.label(row)).toBe(row.code);
  });

  it('sends the registration number in capitals with single spaces, however it was typed', () => {
    const v = { ...transportVehiclesDescriptor.toForm(row), registrationNumber: ' mh  12 ab 1234 ' };
    expect(transportVehiclesDescriptor.toInput(v).registrationNumber).toBe('MH 12 AB 1234');
  });

  it('is registered with its permission, path and icon', () => {
    expect(registry.transport_vehicles?.permission).toBe('trn.transport_vehicles.view');
    expect(registry.transport_vehicles?.web?.path).toBe('/transport-vehicles');
    expect(NAV_ICONS.transport_vehicles).toBeDefined();
  });
});
