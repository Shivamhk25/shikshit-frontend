import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { feeSchedulesDescriptor, lateFeeRulesDescriptor, pickedIds, type FeeSchedule, type FeeTypeChoice, type LateFeeRule } from './feeLinked';

const types: FeeTypeChoice[] = [
  { id: 't1', code: 'TF', name: 'Tuition fee', status: 'active' },
  { id: 't2', code: 'BUS', name: 'Bus fee', status: 'active' },
  { id: 't3', code: 'OLD', name: 'Old fee', status: 'inactive' },
];
const sched: FeeSchedule = { id: 's1', yearId: 'y1', yearName: '2026-27', name: 'Term 1', startDate: '2026-04-01', endDate: '2026-06-30', dueDate: '2026-04-10', feeTypes: [{ id: 't3', code: 'OLD', name: 'Old fee' }, { id: 't1', code: 'TF', name: 'Tuition fee' }], status: 'active' };
const rule: LateFeeRule = { id: 'r1', code: 'LATE', daysAfterDue: 10, valueType: 'fixed', value: 10000, maxCap: null, currency: 'INR', description: null, feeTypes: [{ id: 't2', code: 'BUS', name: 'Bus fee' }], status: 'active' };

describe('fee schedules and late fee rules', () => {
  it('offers one checkbox per fee type and marks inactive ones', () => {
    const d = feeSchedulesDescriptor(types);
    const boxes = d.fields.filter((f) => f.key.startsWith('ft:'));
    expect(boxes.map((f) => f.label)).toEqual(['TF — Tuition fee', 'BUS — Bus fee', 'OLD — Old fee (inactive)']);
  });
  it('keeps the fee types a schedule has, including an inactive one, and sends only ticked ones', () => {
    const d = feeSchedulesDescriptor(types);
    const form = d.toForm(sched);
    expect(pickedIds(form, types)).toEqual(['t1', 't3']);
    expect(d.toInput(form)).toMatchObject({ name: 'Term 1', dueDate: '2026-04-10', feeTypeIds: ['t1', 't3'] });
    expect(d.toInput(blankValues(d.fields)).feeTypeIds).toEqual([]);
    expect(d.columns.find((c) => c.key === 'feeTypes')?.render?.(sched)).toBe('Old fee, Tuition fee');
  });
  it('sends rule amounts in paise, an empty cap as no cap', () => {
    const d = lateFeeRulesDescriptor(types);
    const form = d.toForm(rule);
    expect(form.value).toBe('100');
    expect(d.toInput(form)).toMatchObject({ value: 10000, maxCap: null, daysAfterDue: 10, feeTypeIds: ['t2'] });
    expect(d.toInput({ ...form, maxCap: '250.75' }).maxCap).toBe(25075);
    expect(d.columns.find((c) => c.key === 'value')?.render?.(rule)).toBe('₹100');
  });
  it('are registered with their permissions, paths and icons', () => {
    expect(registry.fee_schedules?.permission).toBe('fee.fee_schedules.view');
    expect(registry.late_fee_rules?.web?.path).toBe('/late-fee-rules');
    expect(NAV_ICONS.fee_schedules).toBeDefined();
    expect(NAV_ICONS.late_fee_rules).toBeDefined();
  });
});
