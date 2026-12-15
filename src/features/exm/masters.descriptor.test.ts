import { describe, expect, it } from 'vitest';
import { blankValues, type CrudDescriptor } from '../../crud/descriptor';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import {
  bandsHref, examWhen, examinationTypesDescriptor, gradeScaleOf, examinationsDescriptor, gradeBandsDescriptor, gradeScalesDescriptor,
  type Examination, type ExaminationType, type GradeScale, type GradeScaleBand,
} from './masters';

const type: ExaminationType = { id: 'et1', code: 'HY', name: 'Half-yearly', weightage: 3000, gradeScaleId: 'gs1', gradeScaleCode: 'N9', gradeScaleName: 'Nine-point', description: null, status: 'active' };
const scale: GradeScale = { id: 'gs1', code: 'N9', name: 'Nine-point', description: 'Board', bandCount: 2, status: 'active' };
const band: GradeScaleBand = { id: 'b1', scaleId: 'gs1', scaleName: 'Nine-point', grade: 'A2', minPercent: 8100, maxPercent: 9050, gradePoint: 9.5, color: null, remarks: null };
const exam: Examination = {
  id: 'x1', title: 'Maths UT1', examinationTypeId: 'et1', examinationTypeCode: 'UT', examinationTypeName: 'Unit test', termId: 't1', termTitle: 'Term 1', yearId: 'y1', yearName: '2026-27',
  classId: 'c5', className: 'Class 5', sectionId: 'sa', sectionName: 'A', subjectId: 's1', subjectName: 'Mathematics', teacherId: null, teacherName: null,
  examDate: '2026-12-04', startTime: '09:30', endTime: '10:30', maxMarks: 25, passingMarks: 9,
  gradeScaleId: null, gradeScaleCode: null, gradeScaleName: null, effectiveGradeScaleId: 'gs1', effectiveGradeScaleCode: 'N9', effectiveGradeScaleName: 'Nine-point',
};

const sameKeys = <T,>(d: CrudDescriptor<T>, row: T) => {
  const keys = d.fields.map((f) => f.key).sort();
  expect(Object.keys(d.toInput(blankValues(d.fields))).sort()).toEqual(keys);
  expect(Object.keys(d.toForm(row)).sort()).toEqual(keys);
};

describe('EXM descriptors', () => {
  it('use their own permissions; bands are guarded by the grade scale permissions', () => {
    const perms = (r: string) => ['view', 'create', 'edit', 'delete'].map((a) => `exm.${r}.${a}`);
    expect(Object.values(examinationTypesDescriptor.permissions)).toEqual(perms('examination_types'));
    expect(Object.values(gradeScalesDescriptor.permissions)).toEqual(perms('grade_scales'));
    expect(Object.values(gradeBandsDescriptor.permissions)).toEqual(perms('grade_scales'));
    expect(Object.values(examinationsDescriptor.permissions)).toEqual(perms('examinations'));
    expect(gradeScalesDescriptor.rowLinks?.[0]?.permission).toBe('exm.grade_scales.view');
  });

  it('examination types show and take weightage in percent, and send basis points', () => {
    const d = examinationTypesDescriptor;
    sameKeys(d, type);
    expect(d.toForm(type).weightage).toBe('30');
    expect(d.toInput({ ...d.toForm(type), weightage: '12.5' })).toEqual({ code: 'HY', name: 'Half-yearly', weightage: 1250, gradeScaleId: 'gs1', description: null, status: 'active' });
    expect(d.columns.find((c) => c.key === 'weightage')?.render?.(type)).toBe('30%');
  });

  it('examination types take an optional grade scale, offered from the active scales only (A-30 e)', () => {
    const d = examinationTypesDescriptor;
    expect(d.toInput({ ...d.toForm(type), gradeScaleId: '' }).gradeScaleId).toBeNull();
    const f = d.fields.find((x) => x.key === 'gradeScaleId');
    expect(f).toMatchObject({ kind: 'select', remote: { endpoint: '/grade-scales', filters: { status: 'active' }, currentLabel: 'gradeScaleName' } });
    expect(f?.required).toBeFalsy();
    const col = d.columns.find((c) => c.key === 'gradeScaleName')!;
    expect(col.render?.(type)).toBe('Nine-point');
    expect(col.render?.({ ...type, gradeScaleId: null, gradeScaleCode: null, gradeScaleName: null })).toBe('—');
  });

  it('grade scales link to their own bands', () => {
    sameKeys(gradeScalesDescriptor, scale);
    expect(gradeScalesDescriptor.toInput(gradeScalesDescriptor.toForm(scale))).toEqual({ code: 'N9', name: 'Nine-point', description: 'Board', status: 'active' });
    expect(gradeScalesDescriptor.rowLinks?.[0]?.href(scale)).toBe('/grade-scales/bands?scaleId=gs1');
    expect(bandsHref('a b')).toBe('/grade-scales/bands?scaleId=a%20b');
  });

  it('bands convert both ends between percent and basis points', () => {
    const d = gradeBandsDescriptor;
    sameKeys(d, band);
    expect(d.toForm(band)).toMatchObject({ minPercent: '81', maxPercent: '90.5', gradePoint: 9.5 });
    expect(d.toInput(d.toForm(band))).toEqual({ scaleId: 'gs1', grade: 'A2', minPercent: 8100, maxPercent: 9050, gradePoint: 9.5, color: null, remarks: null });
    expect(d.toInput({ ...d.toForm(band), gradePoint: '' }).gradePoint).toBeNull();
    expect(d.columns.find((c) => c.key === 'maxPercent')?.render?.(band)).toBe('90.5%');
    expect(d.filters?.find((f) => f.key === 'scaleId')?.prefill).toBe(true);
  });

  it('examinations send the picks, optional times as null and blank marks as null', () => {
    const d = examinationsDescriptor;
    sameKeys(d, exam);
    expect(d.toInput(d.toForm(exam))).toEqual({
      title: 'Maths UT1', examinationTypeId: 'et1', termId: 't1', classId: 'c5', sectionId: 'sa', subjectId: 's1', teacherId: null, examDate: '2026-12-04', startTime: '09:30', endTime: '10:30', maxMarks: 25, passingMarks: 9, gradeScaleId: null,
    });
    expect(d.toInput(blankValues(d.fields))).toMatchObject({ teacherId: null, startTime: null, endTime: null, maxMarks: null, passingMarks: null });
    expect(d.fields.find((f) => f.key === 'teacherId')?.remote).toMatchObject({ endpoint: '/colleagues', search: true, currentLabel: 'teacherName' });
    expect(examWhen(exam)).toBe('4 Dec 2026, 09:30–10:30');
    expect(examWhen({ ...exam, startTime: null, endTime: null })).toBe('4 Dec 2026');
    expect(d.label(exam)).toBe('Maths UT1 (Class 5 A, Mathematics)');
  });

  it('examinations send half marks as a number and an optional grade scale override (A-30 d, e)', () => {
    const d = examinationsDescriptor;
    expect(d.toInput({ ...d.toForm(exam), passingMarks: '32.5', gradeScaleId: 'gs2' })).toMatchObject({ passingMarks: 32.5, maxMarks: 25, gradeScaleId: 'gs2' });
    expect(d.fields.find((f) => f.key === 'passingMarks')).toMatchObject({ kind: 'number', step: 0.01 });
    expect(d.fields.find((f) => f.key === 'maxMarks')?.step).toBeUndefined();
    expect(d.fields.find((f) => f.key === 'gradeScaleId')).toMatchObject({ kind: 'select', remote: { filters: { status: 'active' }, currentLabel: 'gradeScaleName' } });
    expect(d.toForm({ ...exam, gradeScaleId: 'gs2', passingMarks: 32.5 })).toMatchObject({ gradeScaleId: 'gs2', passingMarks: 32.5 });
    expect(d.columns.find((c) => c.key === 'maxMarks')?.render?.({ ...exam, passingMarks: 32.5 })).toBe('32.5 / 25');
  });

  it('the Grade scale column shows the effective scale, and says when it comes from the type', () => {
    expect(gradeScaleOf(exam)).toBe('Nine-point (from type)');
    expect(gradeScaleOf({ gradeScaleId: 'gs2', effectiveGradeScaleName: 'Primary' })).toBe('Primary');
    expect(gradeScaleOf({ gradeScaleId: null, effectiveGradeScaleName: null })).toBe('—');
    expect(examinationsDescriptor.columns.find((c) => c.key === 'effectiveGradeScaleName')?.render).toBe(gradeScaleOf);
  });

  it('are registered with the server ids, permissions, paths and icons', () => {
    for (const [id, path] of [['examination_types', '/examination-types'], ['grade_scales', '/grade-scales'], ['examinations', '/examinations']] as const) {
      expect(registry[id]?.permission).toBe(`exm.${id}.view`);
      expect(registry[id]?.module).toBe('exm');
      expect(registry[id]?.web?.path).toBe(path);
      expect(NAV_ICONS[id]).toBeDefined();
    }
  });
});
