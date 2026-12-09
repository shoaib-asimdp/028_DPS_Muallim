import { validateStudentForm } from '@/features/students/form';
import { t } from '@/i18n';
import { formatDate, isIsoDate, todayIso } from '@/utils/dates';

describe('dates', () => {
  it('accepts only real calendar dates', () => {
    expect(isIsoDate('2026-03-01')).toBe(true);
    expect(isIsoDate('2024-02-29')).toBe(true); // leap year
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('2026-13-01')).toBe(false);
    expect(isIsoDate('1/3/2026')).toBe(false);
    expect(isIsoDate('')).toBe(false);
  });

  it('formats the same on every device', () => {
    expect(formatDate('2026-03-01')).toBe('1 Mar 2026');
    expect(formatDate('2026-12-31')).toBe('31 Dec 2026');
    expect(formatDate('garbage')).toBe('garbage');
  });

  it('gives today in local time', () => {
    expect(todayIso(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('student form', () => {
  it('trims and maps to the API shape', () => {
    expect(
      validateStudentForm({ fullName: '  Zaid Ali ', enrolledOn: ' 2026-03-01 ', notes: '  ' }),
    ).toEqual({
      ok: true,
      input: { full_name: 'Zaid Ali', enrolled_on: '2026-03-01', muallim_notes: null },
    });
  });

  it('reports each problem on its field', () => {
    expect(
      validateStudentForm({ fullName: '', enrolledOn: '2026-02-30', notes: 'x'.repeat(2001) }),
    ).toEqual({
      ok: false,
      errors: {
        fullName: 'Enter the student’s name.',
        enrolledOn: 'Enter a date like 2026-03-01.',
        notes: 'Use at most 2000 characters.',
      },
    });
  });
});

it('t() fills placeholders and leaves unknown ones', () => {
  expect(t('students.count', { shown: 2, total: 5 })).toBe('2 of 5');
  expect(t('students.count', { shown: 2 })).toBe('2 of {total}');
});
