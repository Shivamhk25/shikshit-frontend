import type { CrudDescriptor, FormValues } from '../../crud/descriptor';
import { formatValue, fromHundredths, toHundredths } from './money';

export interface ConcessionType {
  id: string;
  code: string;
  name: string;
  valueType: 'fixed' | 'percentage';
  /** Paise when fixed, basis points when a percentage. */
  defaultValue: number;
  currency: string;
  rteOnly: boolean;
  description: string | null;
  status: 'active' | 'inactive';
}

const text = (v: string | number | boolean | undefined) => String(v ?? '').trim();
const orNull = (v: string | number | boolean | undefined) => text(v) || null;

/** FEE-08 Concession Types. The value is typed in rupees or percent and sent in paise or basis points. */
export const concessionTypesDescriptor: CrudDescriptor<ConcessionType> = {
  singular: 'concession type',
  title: 'Concession types',
  endpoint: '/concession-types',
  permissions: { view: 'fee.concession_types.view', create: 'fee.concession_types.create', edit: 'fee.concession_types.edit', delete: 'fee.concession_types.delete' },
  defaultSort: 'name',
  searchPlaceholder: 'Search by name or code',
  label: (r) => r.name,
  columns: [
    { key: 'code', label: 'Code', sort: 'code' },
    { key: 'name', label: 'Name', sort: 'name' },
    { key: 'valueType', label: 'Type', sort: 'valueType', render: (r) => (r.valueType === 'percentage' ? 'Percentage' : 'Fixed amount') },
    { key: 'defaultValue', label: 'Default value', render: (r) => formatValue(r.valueType, r.defaultValue) },
    { key: 'rteOnly', label: 'RTE only', render: (r) => (r.rteOnly ? 'Yes' : 'No') },
    { key: 'status', label: 'Status', render: (r) => (r.status === 'active' ? 'Active' : 'Inactive') },
  ],
  fields: [
    { key: 'code', label: 'Code', kind: 'text', required: true, maxLength: 20 },
    { key: 'name', label: 'Name', kind: 'text', required: true, maxLength: 100 },
    { key: 'valueType', label: 'Type', kind: 'select', required: true, defaultValue: 'fixed', options: [{ value: 'fixed', label: 'Fixed amount (₹)' }, { value: 'percentage', label: 'Percentage (%)' }] },
    { key: 'defaultValue', label: 'Default value', kind: 'number', required: true, min: 0, step: 0.01, hint: 'In rupees for a fixed amount, in percent (up to 100) for a percentage.' },
    { key: 'rteOnly', label: 'Only for RTE students', kind: 'checkbox', defaultValue: false },
    { key: 'description', label: 'Description', kind: 'textarea', maxLength: 500 },
    { key: 'status', label: 'Status', kind: 'select', required: true, defaultValue: 'active', options: [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }] },
  ],
  toForm: (r): FormValues => ({ code: r.code, name: r.name, valueType: r.valueType, defaultValue: fromHundredths(r.defaultValue), rteOnly: r.rteOnly, description: r.description ?? '', status: r.status }),
  toInput: (v) => ({
    code: text(v.code),
    name: text(v.name),
    valueType: text(v.valueType) || 'fixed',
    defaultValue: toHundredths(v.defaultValue),
    rteOnly: v.rteOnly === true,
    description: orNull(v.description),
    status: text(v.status) || 'active',
  }),
};
