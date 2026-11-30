import { describe, expect, it } from 'vitest';
import { blankValues, type CrudDescriptor } from '../../crud/descriptor';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { ageRange, entranceExamMappingDescriptor, entranceExamsDescriptor, mappingHref, type EntranceExam, type EntranceExamMapping } from './entrance';

const exam: EntranceExam = {
  id: 'ee1', code: 'EEX-000001', yearId: 'y2', yearName: '2027-28', title: 'Class 6 admission test', examDate: '2027-02-14', examCentre: 'Hall 2',
  startTime: '10:00', endTime: '11:30', maxMarks: 100, passingMarks: 40, instructions: null, classCount: 2,
};
const mapping: EntranceExamMapping = {
  id: 'm1', entranceExamId: 'ee1', entranceExamCode: 'EEX-000001', entranceExamTitle: 'Class 6 admission test', yearId: 'y2', yearName: '2027-28', classId: 'c6', classCode: 'VI', className: 'Class 6',
  minAgeMonths: 42, maxAgeMonths: 53, ageOnDate: '2027-03-31',
};

const sameKeys = <T,>(d: CrudDescriptor<T>, row: T) => {
  const keys = d.fields.map((f) => f.key).sort();
  expect(Object.keys(d.toInput(blankValues(d.fields))).sort()).toEqual(keys);
  expect(Object.keys(d.toForm(row)).sort()).toEqual(keys);
};
const perms = (r: string) => ['view', 'create', 'edit', 'delete'].map((a) => `exm.${r}.${a}`);

describe('entrance exam descriptors', () => {
  it('use their own permissions; the Classes link needs the mapping view permission', () => {
    expect(Object.values(entranceExamsDescriptor.permissions)).toEqual(perms('entrance_exams'));
    expect(Object.values(entranceExamMappingDescriptor.permissions)).toEqual(perms('entrance_exam_mapping'));
    expect(entranceExamsDescriptor.rowLinks?.[0]).toMatchObject({ key: 'classes', permission: 'exm.entrance_exam_mapping.view' });
  });

  it('entrance exams round-trip, send blank optional text as null and never send the code', () => {
    const d = entranceExamsDescriptor;
    sameKeys(d, exam);
    expect(d.toInput(d.toForm(exam))).toEqual({
      title: 'Class 6 admission test', yearId: 'y2', examDate: '2027-02-14', startTime: '10:00', endTime: '11:30', examCentre: 'Hall 2', maxMarks: 100, passingMarks: 40, instructions: null,
    });
    expect(d.toInput(blankValues(d.fields))).toMatchObject({ examCentre: null, instructions: null, maxMarks: null, passingMarks: null });
    expect(d.fields.some((f) => f.key === 'code')).toBe(false);
    // half marks (founder answer A-30 d): up to two decimals, sent as a number; maximum marks stay whole
    expect(d.toInput({ ...d.toForm(exam), passingMarks: '32.5' })).toMatchObject({ passingMarks: 32.5, maxMarks: 100 });
    expect(d.fields.find((f) => f.key === 'passingMarks')?.step).toBe(0.01);
    expect(d.fields.filter((f) => f.kind === 'time').map((f) => [f.key, f.required])).toEqual([['startTime', true], ['endTime', true]]);
    const col = (k: string) => d.columns.find((c) => c.key === k)?.render?.(exam);
    expect(col('examDate')).toBe('14 Feb 2027, 10:00–11:30');
    expect(col('maxMarks')).toBe('40 / 100');
    expect(col('examCentre')).toBe('Hall 2');
    expect(d.columns.find((c) => c.key === 'examCentre')?.render?.({ ...exam, examCentre: null })).toBe('—');
    expect(d.rowLinks?.[0]?.href(exam)).toBe('/entrance-exam-mapping?entranceExamId=ee1');
    expect(mappingHref('a b')).toBe('/entrance-exam-mapping?entranceExamId=a%20b');
  });

  it('mappings send the exam and class, and a new mapping starts with the filtered exam', () => {
    const d = entranceExamMappingDescriptor;
    sameKeys(d, mapping);
    expect(d.toInput(d.toForm(mapping))).toEqual({ entranceExamId: 'ee1', classId: 'c6', minAgeMonths: 42, maxAgeMonths: 53, ageOnDate: '2027-03-31' });
    expect(d.toForm(mapping)).toMatchObject({ minAgeMonths: '3|6', maxAgeMonths: '4|5' });
    // Update replaces every field: an empty age is sent as null, never left out.
    expect(d.toInput(blankValues(d.fields))).toEqual({ entranceExamId: '', classId: '', minAgeMonths: null, maxAgeMonths: null, ageOnDate: null });
    expect(d.toInput({ ...d.toForm(mapping), minAgeMonths: '3|', maxAgeMonths: '|' })).toMatchObject({ minAgeMonths: 36, maxAgeMonths: null });
    expect(d.filters?.find((f) => f.key === 'entranceExamId')?.prefill).toBe(true);
    expect(d.label(mapping)).toBe('Class 6 for Class 6 admission test');
  });

  it('the Age column reads as years and months on the date, or Any age', () => {
    const age = (m: Partial<EntranceExamMapping>) => entranceExamMappingDescriptor.columns.find((c) => c.key === 'age')?.render?.({ ...mapping, ...m });
    expect(age({})).toBe('3 y 6 m – 4 y 5 m on 31 Mar 2027');
    expect(age({ minAgeMonths: null, maxAgeMonths: null, ageOnDate: null })).toBe('Any age');
    expect(age({ maxAgeMonths: null })).toBe('At least 3 y 6 m on 31 Mar 2027');
    expect(age({ minAgeMonths: null, maxAgeMonths: 48 })).toBe('At most 4 y on 31 Mar 2027');
    expect(age({ minAgeMonths: 0, maxAgeMonths: 11 })).toBe('0 m – 11 m on 31 Mar 2027');
    expect(ageRange({ minAgeMonths: 36, maxAgeMonths: 36, ageOnDate: null })).toBe('3 y – 3 y');
  });

  it('are registered with the server ids; the mapping is web only', () => {
    expect(registry.entrance_exams).toMatchObject({ permission: 'exm.entrance_exams.view', module: 'exm', parity: 'Companion', web: { path: '/entrance-exams' }, mobile: { route: '/entrance-exams' } });
    expect(registry.entrance_exam_mapping).toMatchObject({ permission: 'exm.entrance_exam_mapping.view', module: 'exm', parity: 'Web-only', web: { path: '/entrance-exam-mapping' } });
    expect(registry.entrance_exam_mapping?.mobile).toBeUndefined();
    expect(NAV_ICONS.entrance_exams).toBeDefined();
    expect(NAV_ICONS.entrance_exam_mapping).toBeDefined();
  });
});
