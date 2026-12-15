import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { dailyDiaryDescriptor, type DailyDiaryEntry } from './dailyDiary';

const row = {"id":"id-1","classSectionId":"m1","className":"Class 5 A","date":"2026-11-25","subjectId":"sub1","subjectName":"Mathematics","period":2,"taught":"Fractions: adding unlike denominators","homework":"Exercise 4.2, questions 1 to 10","homeworkDue":"2026-11-26","familyNote":null,"teacherName":"Asha Verma"} as DailyDiaryEntry;

describe('dailyDiary descriptor', () => {
  it('uses the aca.daily_diary permissions and the /daily-diary-entries endpoint', () => {
    expect(dailyDiaryDescriptor.endpoint).toBe('/daily-diary-entries');
    expect(Object.values(dailyDiaryDescriptor.permissions)).toEqual(['view', 'create', 'edit', 'delete'].map((a) => `aca.daily_diary.${a}`));
  });

  it('sends exactly the form fields, and a row round-trips through the form', () => {
    const keys = dailyDiaryDescriptor.fields.map((f) => f.key).sort();
    expect(Object.keys(dailyDiaryDescriptor.toInput(blankValues(dailyDiaryDescriptor.fields))).sort()).toEqual(keys);
    expect(Object.keys(dailyDiaryDescriptor.toForm(row)).sort()).toEqual(keys);
    expect(dailyDiaryDescriptor.toInput(dailyDiaryDescriptor.toForm(row))).toMatchObject({"classSectionId":"m1","date":"2026-11-25","subjectId":"sub1"});
  });

  it('shows every column for a row and labels it for the delete question', () => {
    for (const c of dailyDiaryDescriptor.columns) expect(String(c.render ? c.render(row) : row[c.key as keyof DailyDiaryEntry] ?? '')).not.toBe('undefined');
    expect(dailyDiaryDescriptor.label(row)).toBe(row.className);
  });

  it('is registered with its permission, path and icon', () => {
    expect(registry.daily_diary?.permission).toBe('aca.daily_diary.view');
    expect(registry.daily_diary?.web?.path).toBe('/daily-diary-entries');
    expect(NAV_ICONS.daily_diary).toBeDefined();
  });
});
