import { describe, expect, test } from 'bun:test';
import { countMonthlyStudents } from '../src/lib/time-entries';
import type { TimeEntry } from '../src/lib/types';

const entry = (changes: Partial<TimeEntry> = {}): TimeEntry => ({
  id: 'entry-1', profileId: 'profile-1', date: '2026-12-01',
  hours: 1, minutes: 30, publications: 0, videos: 0, note: '', ...changes
});

describe('monthly student count', () => {
  test('handles an empty month and existing records without visits', () => {
    expect(countMonthlyStudents([], 'profile-1', '2026-12')).toBe(0);
    expect(countMonthlyStudents([entry()], 'profile-1', '2026-12')).toBe(0);
  });

  test('counts an individual once across multiple days, even if renamed', () => {
    const entries = [
      entry({ visitedStudies: [{ id: 'a', name: 'Ana' }, { id: 'a', name: 'Ana' }] }),
      entry({ id: 'entry-2', date: '2026-12-04', visitedStudies: [{ id: 'a', name: 'Ana Pérez' }, { id: 'b', name: 'Luis' }] })
    ];
    expect(countMonthlyStudents(entries, 'profile-1', '2026-12')).toBe(2);
  });

  test('keeps distinct students with the same name and excludes revisits', () => {
    const entries = [entry({
      visitedStudies: [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Ana' }],
      visitedRevisits: [{ id: 'c', name: 'Carlos' }]
    })];
    expect(countMonthlyStudents(entries, 'profile-1', '2026-12')).toBe(2);
    expect(countMonthlyStudents([entry({ visitedRevisits: [{ id: 'c', name: 'Carlos' }] })], 'profile-1', '2026-12')).toBe(0);
  });

  test('excludes other profiles, months and years', () => {
    const visits = { visitedStudies: [{ id: 'a', name: 'Ana' }] };
    const entries = [
      entry({ ...visits, date: '2026-11-30' }),
      entry({ ...visits, date: '2027-12-01' }),
      entry({ ...visits, profileId: 'profile-2' }),
      entry({ ...visits, date: '2026-12-31' })
    ];
    expect(countMonthlyStudents(entries, 'profile-1', '2026-12')).toBe(1);
  });

  test('updates when visits are removed or the last daily record is deleted', () => {
    const first = entry({ visitedStudies: [{ id: 'a', name: 'Ana' }] });
    const second = entry({ id: 'entry-2', date: '2026-12-05', visitedStudies: [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Luis' }] });
    expect(countMonthlyStudents([first, second], 'profile-1', '2026-12')).toBe(2);
    expect(countMonthlyStudents([first, { ...second, visitedStudies: [] }], 'profile-1', '2026-12')).toBe(1);
    expect(countMonthlyStudents([{ ...second, visitedStudies: [] }], 'profile-1', '2026-12')).toBe(0);
  });
});
