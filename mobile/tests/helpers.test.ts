import {
  attentionReasons,
  percentText,
  periodRange,
  ratingText,
  rowSummary,
} from '@/features/reports/period';
import type { ClassRow } from '@/features/reports/types';
import { activityText, overdueText, whenText } from '@/features/dashboard/text';
import { badgeText, notificationTarget } from '@/features/notifications/target';
import {
  firstRescheduleDay,
  spreadPages,
  validatePlan,
  validateReschedule,
  validateResult,
} from '@/features/revision/form';
import { groupByDate, revisionState } from '@/features/revision/status';
import type { Revision } from '@/features/revision/types';
import { emptyMistakeForm, validateCheck, validateMistakeForm } from '@/features/mistakes/form';
import { isOutstanding, mistakeHeading } from '@/features/mistakes/status';
import { byDueDate, dueState, dueText } from '@/features/homework/due';
import { validateHomeworkForm, validateReview } from '@/features/homework/form';
import { monthGrid } from '@/features/attendance/month';
import { buildBulk, emptyRow, isBlankRow, rowErrors } from '@/features/today/lessons';
import { hasArabic, startsRtl } from '@/components/ui';
import { defaultMode, emptyForm, validateProgressForm } from '@/features/progress/form';
import { formatPortion, groupByMonth, stars } from '@/features/progress/format';
import { validateParentForm } from '@/features/accounts/form';
import { accountStatus } from '@/features/accounts/status';
import { validateStudentForm } from '@/features/students/form';
import { t, tOr } from '@/i18n';
import {
  addDays,
  addMonths,
  formatDate,
  formatMonth,
  isIsoDate,
  monthEnd,
  todayIso,
  weekdayIndex,
} from '@/utils/dates';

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

describe('parent form', () => {
  it('accepts a username or a phone number as login ID and maps to the API shape', () => {
    expect(
      validateParentForm({ fullName: ' Maryam ', loginId: '+923001234567', phone: '' }),
    ).toEqual({
      ok: true,
      input: { full_name: 'Maryam', login_id: '+923001234567', phone: null },
    });
    expect(
      validateParentForm({ fullName: 'M', loginId: 'maryam.s', phone: '0300-1234567' }).ok,
    ).toBe(true);
  });

  it('rejects what the server would reject', () => {
    const checked = validateParentForm({ fullName: '', loginId: 'ab', phone: '12' });
    expect(checked.ok).toBe(false);
    expect(Object.keys(checked.ok ? {} : checked.errors).sort()).toEqual([
      'fullName',
      'loginId',
      'phone',
    ]);
    expect(validateParentForm({ fullName: 'M', loginId: 'with space', phone: '' }).ok).toBe(false);
  });
});

it('account status labels', () => {
  expect(accountStatus({ is_active: false, must_change_password: true }).label).toBe(
    'Switched off',
  );
  expect(accountStatus({ is_active: true, must_change_password: true }).label).toBe(
    'Not signed in yet',
  );
  expect(accountStatus({ is_active: true, must_change_password: false }).tone).toBe('success');
});

describe('progress helpers', () => {
  const surahs = [
    { id: 1, name_en: 'Al-Fatiha', name_ar: 'الفاتحة', ayah_count: 7 },
    { id: 78, name_en: 'An-Naba', name_ar: 'النبأ', ayah_count: 40 },
    { id: 79, name_en: "An-Nazi'at", name_ar: 'النازعات', ayah_count: 46 },
  ];
  const none = {
    surah_from: null,
    ayah_from: null,
    surah_to: null,
    ayah_to: null,
    page_from: null,
    page_to: null,
    book_lesson: null,
    portion_text: null,
  };

  it('formats every kind of portion', () => {
    expect(formatPortion({ ...none, surah_from: 1, surah_to: 1 }, surahs)).toBe('Al-Fatiha');
    expect(
      formatPortion({ ...none, surah_from: 78, surah_to: 78, ayah_from: 1, ayah_to: 16 }, surahs),
    ).toBe('An-Naba 1–16');
    expect(
      formatPortion({ ...none, surah_from: 78, ayah_from: 31, surah_to: 79, ayah_to: 10 }, surahs),
    ).toBe("An-Naba 31 – An-Nazi'at 10");
    expect(formatPortion({ ...none, page_from: 21, page_to: 22 })).toBe('Pages 21–22');
    expect(formatPortion({ ...none, page_from: 21 })).toBe('Page 21');
    expect(formatPortion({ ...none, book_lesson: 7, portion_text: 'Harakat' })).toBe(
      'Lesson 7 · Harakat',
    );
    expect(formatPortion({ ...none, surah_from: 99, surah_to: 99 })).toBe('Surah 99');
  });

  it('draws ratings as stars', () => {
    expect(stars(4)).toBe('★★★★☆');
    expect(stars(null)).toBe('');
  });

  it('groups entries by month, newest first', () => {
    const at = (id: string, date: string) => ({ id, entry_date: date }) as never;
    expect(
      groupByMonth([at('a', '2026-03-14'), at('b', '2026-03-01'), at('c', '2026-01-30')]).map(
        (group) => [group.title, group.data.length],
      ),
    ).toEqual([
      ['March 2026', 2],
      ['January 2026', 1],
    ]);
  });

  it('validates the lesson form like the server', () => {
    const base = { ...emptyForm('2026-03-14'), subjectId: 's' };
    expect(
      validateProgressForm({ ...base, surahFrom: 1, ayahFrom: '1', ayahTo: '7' }, surahs).ok,
    ).toBe(true);
    const tooFar = validateProgressForm(
      { ...base, surahFrom: 1, ayahFrom: '1', ayahTo: '8' },
      surahs,
    );
    expect(tooFar.ok ? {} : tooFar.errors).toEqual({ ayah_to: 'Enter an ayah from 1 to 7.' });
    const backwards = validateProgressForm(
      { ...base, surahFrom: 78, ayahFrom: '10', ayahTo: '5' },
      surahs,
    );
    expect(backwards.ok ? {} : backwards.errors).toEqual({
      ayah_to: 'The last ayah cannot come before the first.',
    });
    const pages = validateProgressForm({ ...base, mode: 'pages', pageFrom: '605' }, surahs);
    expect(pages.ok ? {} : pages.errors).toEqual({ page_from: 'Enter a page from 1 to 604.' });
    const text = validateProgressForm({ ...base, mode: 'text' }, surahs);
    expect(text.ok ? {} : text.errors).toEqual({ portion_text: 'Describe what was covered.' });
    const lesson = validateProgressForm({ ...base, mode: 'lesson', bookLesson: '3' }, surahs);
    expect(lesson.ok && lesson.input).toMatchObject({ book_lesson: 3, surah_from: null });
  });

  it('picks the usual measure for each kind of subject', () => {
    expect(defaultMode('hifz')).toBe('ayahs');
    expect(defaultMode('qaida')).toBe('lesson');
    expect(defaultMode('dua')).toBe('text');
  });

  it('detects Arabic and its direction', () => {
    expect(hasArabic('Good. ما شاء الله')).toBe(true);
    expect(startsRtl('Good. ما شاء الله')).toBe(false);
    expect(startsRtl('ممتاز, well done')).toBe(true);
    expect(hasArabic('Well done')).toBe(false);
  });

  it('formats months and unknown keys', () => {
    expect(formatMonth('2026-12-09')).toBe('December 2026');
    expect(tOr('history.action.void', 'x')).toBe('voided');
    expect(tOr('history.action.mystery', 'mystery')).toBe('mystery');
  });
});

describe('attendance and Today helpers', () => {
  it('does calendar arithmetic across months and years', () => {
    expect(addDays('2026-03-31', 1)).toBe('2026-04-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addMonths('2026-12-09', 1)).toBe('2027-01-01');
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-01');
    expect(monthEnd('2028-02-10')).toBe('2028-02-29');
    expect(weekdayIndex('2026-12-07')).toBe(0); // a Monday
  });

  it('lays a month out in Monday-first weeks', () => {
    const weeks = monthGrid('2026-02-14'); // 1 Feb 2026 is a Sunday
    expect(weeks).toHaveLength(5);
    expect(weeks[0]).toEqual([null, null, null, null, null, null, '2026-02-01']);
    expect(weeks[4].filter(Boolean)).toEqual([
      '2026-02-23',
      '2026-02-24',
      '2026-02-25',
      '2026-02-26',
      '2026-02-27',
      '2026-02-28',
    ]);
    expect(weeks.flat().filter(Boolean)).toHaveLength(28);
  });

  it('skips blank lesson rows and checks the rest', () => {
    const shared = {
      date: '2026-03-14',
      subjectId: 's',
      lessonType: 'sabaq' as const,
      mode: 'lesson' as const,
    };
    const result = buildBulk(
      [
        { studentId: 'a', row: { ...emptyRow(), bookLesson: '4' } },
        { studentId: 'b', row: emptyRow() },
        { studentId: 'c', row: { ...emptyRow(), rating: '3' } },
      ],
      shared,
      [],
    );
    expect(result.ok ? {} : result.errors).toEqual({
      c: { book_lesson: 'Enter the lesson number.' },
    });
    expect(isBlankRow(emptyRow(), 'ayahs')).toBe(true);
    const fine = buildBulk(
      [{ studentId: 'a', row: { ...emptyRow(), bookLesson: '4' } }],
      shared,
      [],
    );
    expect(fine.ok && fine.entries).toEqual([
      expect.objectContaining({ student_id: 'a', book_lesson: 4, entry_date: '2026-03-14' }),
    ]);
  });

  it('puts server row errors back on their students', () => {
    expect(
      rowErrors(
        [
          { field: 'entries.1.ayah_to', issue: 'Surah 78 has 40 ayahs.' },
          { field: 'entries.0.student_id', issue: 'Student not found.' },
          { field: 'entries.7.ayah_to', issue: 'no such row' },
          { field: 'subject_id', issue: 'not a row' },
        ],
        ['a', 'b'],
      ),
    ).toEqual({ a: { student: 'Student not found.' }, b: { ayah_to: 'Surah 78 has 40 ayahs.' } });
    expect(rowErrors([{ field: 'records.0.student_id', issue: 'x' }], ['a'], 'records')).toEqual({
      a: { student: 'x' },
    });
  });
});

describe('homework helpers', () => {
  const item = (status: string, due_on: string) =>
    ({ status, due_on, created_at: '2026-03-01T00:00:00Z' }) as never;

  it('works out whether homework is overdue, due today, upcoming or reviewed', () => {
    expect(dueState(item('assigned', '2026-03-13'), '2026-03-14')).toBe('overdue');
    expect(dueState(item('assigned', '2026-03-14'), '2026-03-14')).toBe('today');
    expect(dueState(item('assigned', '2026-03-15'), '2026-03-14')).toBe('upcoming');
    expect(dueState(item('completed', '2026-03-01'), '2026-03-14')).toBe('reviewed');
    expect(dueText(item('assigned', '2026-03-13'), '2026-03-14')).toBe(
      'Overdue · was due 13 Mar 2026',
    );
    expect(dueText(item('excused', '2026-03-13'), '2026-03-14')).toBe('Excused');
  });

  it('sorts to-do homework by due date', () => {
    const sorted = byDueDate([
      { id: 'b', due_on: '2026-03-20', created_at: '1' },
      { id: 'a', due_on: '2026-03-02', created_at: '2' },
    ]);
    expect(sorted.map((x) => x.id)).toEqual(['a', 'b']);
  });

  it('checks the homework form', () => {
    const base = {
      title: ' Learn Al-Asr ',
      instructions: '',
      subjectId: '',
      assignedOn: '2026-03-14',
      dueOn: '2026-03-15',
    };
    const ok = validateHomeworkForm(base);
    expect(ok.ok && ok.input).toEqual({
      title: 'Learn Al-Asr',
      instructions: null,
      subject_id: null,
      assigned_on: '2026-03-14',
      due_on: '2026-03-15',
    });
    const bad = validateHomeworkForm({ ...base, title: ' ', dueOn: '2026-03-01' });
    expect(bad.ok ? {} : bad.errors).toEqual({
      title: 'Give the homework a title.',
      due_on: 'The due date cannot be before the assigned date.',
    });
  });

  it('checks a review and drops the rating for excused homework', () => {
    const values = {
      status: 'excused' as const,
      reviewedOn: '2026-03-14',
      rating: '4' as const,
      remarks: '',
    };
    const excused = validateReview(values, '2026-03-10');
    expect(excused.ok && excused.input).toEqual({
      status: 'excused',
      reviewed_on: '2026-03-14',
      quality_rating: null,
      review_remarks: null,
    });
    const early = validateReview({ ...values, status: '', reviewedOn: '2026-03-01' }, '2026-03-10');
    expect(early.ok ? {} : early.errors).toEqual({
      status: 'Choose how the homework went.',
      reviewed_on: 'The review date cannot be before the assigned date.',
    });
  });
});

describe('mistake helpers', () => {
  it('checks the mistake form, with an optional location', () => {
    const base = {
      ...emptyMistakeForm('2026-03-14'),
      category: 'tajweed' as const,
      description: ' Ghunnah ',
    };
    const plain = validateMistakeForm(base, []);
    expect(plain.ok && plain.input).toMatchObject({
      description: 'Ghunnah',
      surah_from: null,
      page_from: null,
      severity: 'minor',
    });
    const pages = validateMistakeForm({ ...base, mode: 'pages', pageFrom: '605' }, []);
    expect(pages.ok ? {} : pages.errors).toEqual({ page_from: 'Enter a page from 1 to 604.' });
    const missing = validateMistakeForm(emptyMistakeForm('2026-03-14'), []);
    expect(missing.ok ? {} : missing.errors).toEqual({
      category: 'Choose what kind of mistake it is.',
      description: 'Describe the mistake.',
    });
  });

  it('checks a correction check', () => {
    expect(
      validateCheck({ result: 'improving', checkedOn: '2026-03-14', remarks: '' }, '2026-03-10'),
    ).toEqual({
      ok: true,
      input: { result: 'improving', checked_on: '2026-03-14', remarks: null },
    });
    const early = validateCheck({ result: '', checkedOn: '2026-03-01', remarks: '' }, '2026-03-10');
    expect(early.ok ? {} : early.errors).toEqual({
      result: 'Choose how it went.',
      checked_on: 'The check cannot be before the mistake was noticed.',
    });
  });

  it('names mistakes by severity and kind', () => {
    expect(mistakeHeading({ severity: 'major', category: 'makharij' })).toBe('Major · Makharij');
    expect(isOutstanding({ status: 'improving' })).toBe(true);
    expect(isOutstanding({ status: 'corrected' })).toBe(false);
  });
});

describe('revision helpers', () => {
  it('spreads pages evenly, earlier days taking the extra page', () => {
    expect(spreadPages(1, 20, 5, '2026-03-01').map((d) => [d.page_from, d.page_to])).toEqual([
      [1, 4],
      [5, 8],
      [9, 12],
      [13, 16],
      [17, 20],
    ]);
    expect(spreadPages(1, 11, 3, '2026-03-30')).toEqual([
      { scheduled_for: '2026-03-30', page_from: 1, page_to: 4 },
      { scheduled_for: '2026-03-31', page_from: 5, page_to: 8 },
      { scheduled_for: '2026-04-01', page_from: 9, page_to: 11 },
    ]);
    expect(spreadPages(7, 8, 5, '2026-03-01')).toHaveLength(2); // never more days than pages
  });

  it('checks the plan', () => {
    const plan = { startOn: '2026-03-01', pageFrom: '5', pageTo: '4', days: '15', subjectId: '' };
    const checked = validatePlan(plan);
    expect(checked.ok ? {} : checked.errors).toEqual({
      pageTo: 'The last page cannot come before the first.',
      days: 'Enter 1 to 14 days.',
    });
  });

  it('works out where a revision stands', () => {
    const at = (scheduled_for: string, status: Revision['status'] = 'pending') =>
      revisionState({ scheduled_for, status }, '2026-03-10');
    expect(at('2026-03-09')).toBe('overdue');
    expect(at('2026-03-10')).toBe('today');
    expect(at('2026-03-11')).toBe('upcoming');
    expect(at('2026-03-09', 'done')).toBe('done');
  });

  it('groups by date in order', () => {
    const rows = [
      { scheduled_for: '2026-03-01', n: 1 },
      { scheduled_for: '2026-03-01', n: 2 },
      { scheduled_for: '2026-03-03', n: 3 },
    ];
    expect(groupByDate(rows).map((g) => [g.date, g.items.map((i) => i.n)])).toEqual([
      ['2026-03-01', [1, 2]],
      ['2026-03-03', [3]],
    ]);
  });

  it('checks results and reschedules', () => {
    const done = validateResult(
      { status: 'done', completedOn: '2026-03-10', rating: '3', remarks: '' },
      '2026-03-09',
      '2026-03-10',
    );
    expect(done).toEqual({
      ok: true,
      input: { status: 'done', completed_on: '2026-03-10', quality_rating: 3, remarks: null },
    });
    const cancelled = validateResult(
      { status: 'cancelled', completedOn: '2026-03-10', rating: '3', remarks: ' Ill ' },
      '2026-03-20',
      '2026-03-10',
    );
    expect(cancelled).toEqual({ ok: true, input: { status: 'cancelled', remarks: 'Ill' } });
    const future = validateResult(
      { status: 'done', completedOn: '2026-03-11', rating: '', remarks: '' },
      '2026-03-09',
      '2026-03-10',
    );
    expect(future.ok ? {} : future.errors).toEqual({
      completed_on: 'The day it was done cannot be in the future.',
    });
    expect(firstRescheduleDay('2026-03-05', '2026-03-10')).toBe('2026-03-10');
    expect(firstRescheduleDay('2026-03-12', '2026-03-10')).toBe('2026-03-13');
    const early = validateReschedule(
      { scheduledFor: '2026-03-12', remarks: '' },
      '2026-03-12',
      '2026-03-10',
    );
    expect(early.ok ? {} : early.errors).toEqual({
      scheduled_for: 'Choose a later day than the one it was scheduled for.',
    });
  });
});

describe('notification helpers', () => {
  it('shows a badge only for unread notifications, capped at 99+', () => {
    expect(badgeText(undefined)).toBeUndefined();
    expect(badgeText(0)).toBeUndefined();
    expect(badgeText(7)).toBe('7');
    expect(badgeText(150)).toBe('99+');
  });

  it("opens each kind on the reader's screen", () => {
    expect(notificationTarget('parent', { type: 'absence_recorded' })).toBe('/parent/attendance');
    expect(notificationTarget('parent', { type: 'mistake_corrected' })).toBe('/parent/mistakes');
    expect(notificationTarget('student', { type: 'progress_recorded' })).toBe('/student/lessons');
    expect(notificationTarget('student', { type: 'revision_due' })).toBe('/student/revision');
    expect(notificationTarget('student', { type: 'absence_recorded' })).toBeNull();
    expect(notificationTarget('parent', { type: 'general' })).toBeNull();
  });
});

describe('dashboard text (MU-059)', () => {
  const at = (hours: number, day = 10) => new Date(2026, 11, day, hours, 5).toISOString();
  const now = new Date(2026, 11, 10, 18, 0);
  const line = (overrides: Record<string, unknown>) => ({
    action: 'create',
    entity_type: 'progress_entry',
    entity_id: 'e1',
    student_id: 's1',
    student_name: 'Aisha Khan',
    count: 1,
    created_at: at(9),
    ...overrides,
  });

  it('says overdue only when something is', () => {
    expect(overdueText(0)).toBeUndefined();
    expect(overdueText(2)).toBe('2 overdue');
  });

  it('gives the time today and the date before that', () => {
    expect(whenText(at(9), now)).toBe('09:05');
    expect(whenText(at(14, 9), now)).toBe('9 Dec 2026, 14:05');
  });

  it('describes each kind of work, merged repeats and unknown actions', () => {
    expect(activityText(line({}), now)).toEqual({
      title: 'Lesson recorded',
      subtitle: 'Aisha Khan · 09:05',
    });
    expect(activityText(line({ entity_type: 'revision', count: 4 }), now).subtitle).toBe(
      'Aisha Khan · ×4 · 09:05',
    );
    expect(
      activityText(
        line({ entity_type: 'attendance_record', count: 7, student_id: null, student_name: null }),
        now,
      ),
    ).toEqual({ title: 'Attendance marked', subtitle: '7 students · 09:05' });
    expect(activityText(line({ entity_type: 'mistake', action: 'check' }), now).title).toBe(
      'Mistake checked',
    );
    expect(activityText(line({ action: 'archive' }), now).title).toBe('Record changed');
  });
});

describe('report helpers (MU-060)', () => {
  const base: ClassRow = {
    student_id: 's',
    full_name: 'Aisha Khan',
    status: 'active',
    lessons: 3,
    average_rating: null,
    homework_rate: null,
    homework_reviewed: 0,
    mistakes_open: 0,
    attendance_rate: null,
    attendance_marked: 0,
    revision_rate: null,
    revision_counted: 0,
  };

  it('works out each period, across the year end', () => {
    expect(periodRange('thisMonth', '2026-12-10')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(periodRange('lastMonth', '2026-01-15')).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    });
    expect(periodRange('last3Months', '2026-02-10')).toEqual({
      from: '2025-12-01',
      to: '2026-02-28',
    });
  });

  it('shows a dash when nothing counted', () => {
    expect(percentText(null)).toBe('—');
    expect(percentText(0)).toBe('0%');
    expect(ratingText(null)).toBe('—');
    expect(ratingText(4)).toBe('4.0 / 5');
  });

  it('names each reason for attention, at the thresholds', () => {
    expect(attentionReasons(base)).toEqual([]);
    expect(
      attentionReasons({ ...base, attendance_rate: 80, homework_rate: 60, revision_rate: 60 }),
    ).toEqual([]);
    expect(
      attentionReasons({
        ...base,
        attendance_rate: 79,
        homework_rate: 59,
        revision_rate: 59,
        lessons: 0,
      }),
    ).toEqual(['Low attendance', 'Homework behind', 'Revision behind', 'No lessons']);
    expect(attentionReasons({ ...base, lessons: 0, status: 'paused' })).toEqual([]);
  });

  it('summarises a row without rates that do not exist', () => {
    expect(rowSummary(base)).toBe('3 lessons · attendance — · homework — · revision —');
  });
});

describe('newId (offline record ids, works in Expo Go)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { newId } = require('@/utils/uuid') as typeof import('@/utils/uuid');
  const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it('makes version-4 UUIDs from secure random bytes when the phone has them', () => {
    const ids = new Set(Array.from({ length: 200 }, () => newId()));
    expect(ids.size).toBe(200);
    ids.forEach((id) => expect(id).toMatch(V4));
    const fixed = newId({ getRandomValues: (bytes) => bytes.fill(0xff) });
    expect(fixed).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
  });

  it('still makes them without a secure random source', () => {
    expect(newId(undefined)).toMatch(V4);
    expect(newId({})).toMatch(V4);
  });
});
