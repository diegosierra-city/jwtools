import { describe, expect, test } from 'bun:test';
import { addDays, expectedMonthMinutes, expectedServiceYearMinutes, formatLongDate, formatMonthYear, formatShortDate, formatShortMonth, fromDateKey, getMonthGrid, getServiceYear, getWeekDays, initials, isPastMonth, minutesToLabel, startOfWeek, toDateKey, totalMinutes } from '../src/lib/dates';

describe('local calendar dates', () => {
  test('uses the local calendar day instead of a UTC shift', () => {
    const date = new Date(2026, 10, 24, 23, 30);
    expect(toDateKey(date)).toBe('2026-11-24');
    expect(toDateKey(fromDateKey('2026-11-24'))).toBe('2026-11-24');
  });

  test('starts weeks on Monday, including Sundays', () => {
    expect(toDateKey(startOfWeek(new Date(2026, 10, 24)))).toBe('2026-11-23');
    expect(getWeekDays(new Date(2026, 10, 24)).map(toDateKey)).toEqual([
      '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26',
      '2026-11-27', '2026-11-28', '2026-11-29'
    ]);
  });

  test('builds a fixed six-week month grid', () => {
    const grid = getMonthGrid(new Date(2026, 10, 24));
    expect(grid).toHaveLength(42);
    expect(toDateKey(grid[0])).toBe('2026-10-26');
    expect(toDateKey(grid[41])).toBe('2026-12-06');
  });

  test('crosses month and year boundaries', () => {
    expect(toDateKey(addDays(new Date(2026, 11, 31), 1))).toBe('2027-01-01');
  });

  test('formats calendar keys and ISO timestamps without a UTC shift', () => {
    expect(formatShortDate('2026-11-24')).toBe('24 nov');
    expect(formatShortDate(new Date(2026, 10, 24, 23, 30).toISOString())).toBe('24 nov');
  });

  test('uses Spanish sentence case for dates and months', () => {
    const date = new Date(2026, 10, 24);
    expect(formatLongDate(date)).toBe('martes, 24 de noviembre');
    expect(formatMonthYear(date)).toBe('noviembre de 2026');
  });
});

describe('time and label helpers', () => {
  test('adds hours and minutes and formats the total', () => {
    expect(totalMinutes({ hours: 2, minutes: 30 })).toBe(150);
    expect(minutesToLabel(150)).toBe('2h 30m');
    expect(minutesToLabel(45)).toBe('45m');
    expect(minutesToLabel(-10)).toBe('0m');
  });

  test('prorates the monthly goal through the current, past, and future months', () => {
    const today = new Date(2026, 10, 26);
    expect(expectedMonthMinutes(3000, new Date(2026, 10, 1), today)).toBe(2600);
    expect(expectedMonthMinutes(3000, new Date(2026, 9, 1), today)).toBe(3000);
    expect(expectedMonthMinutes(3000, new Date(2026, 11, 1), today)).toBe(0);
  });

  test('uses the actual day count for leap-year months', () => {
    expect(expectedMonthMinutes(3000, new Date(2028, 1, 1), new Date(2028, 1, 28))).toBe(2897);
  });

  test('builds the service year from September through August', () => {
    const serviceYear = getServiceYear(new Date(2026, 11, 1));
    expect(serviceYear.label).toBe('2026–2027');
    expect(serviceYear.months.map(toDateKey)).toEqual([
      '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01',
      '2027-01-01', '2027-02-01', '2027-03-01', '2027-04-01',
      '2027-05-01', '2027-06-01', '2027-07-01', '2027-08-01'
    ]);
    expect(getServiceYear(new Date(2026, 7, 31)).label).toBe('2025–2026');
    expect(getServiceYear(new Date(2026, 8, 1)).label).toBe('2026–2027');
  });

  test('counts only completed months toward the annual expected goal', () => {
    for (const day of [1, 26, 31]) {
      const today = new Date(2026, 11, day);
      expect(expectedServiceYearMinutes(3000, today, today)).toBe(9000);
    }
    expect(expectedServiceYearMinutes(3000, new Date(2027, 7, 31), new Date(2027, 8, 1))).toBe(36000);
    expect(expectedServiceYearMinutes(3000, new Date(2027, 8, 1), new Date(2026, 11, 1))).toBe(0);
  });

  test('changes the annual expected goal only after a month closes', () => {
    for (const [date, completedMonths] of [
      [new Date(2026, 8, 1), 0],
      [new Date(2026, 8, 30), 0],
      [new Date(2026, 9, 1), 1],
      [new Date(2027, 0, 1), 4],
      [new Date(2027, 7, 31), 11],
      [new Date(2027, 8, 1), 0]
    ] as const) {
      expect(expectedServiceYearMinutes(3000, date, date)).toBe(completedMonths * 3000);
    }
  });

  test('identifies past months and short month labels', () => {
    const today = new Date(2026, 11, 1);
    expect(isPastMonth(new Date(2026, 10, 1), today)).toBe(true);
    expect(isPastMonth(new Date(2026, 11, 1), today)).toBe(false);
    expect(isPastMonth(new Date(2027, 0, 1), today)).toBe(false);
    expect(formatShortMonth(new Date(2026, 10, 1))).toBe('nov');
  });

  test('builds initials from the first two names', () => {
    expect(initials('Carlos Mendoza')).toBe('CM');
    expect(initials(' Lucía  Fernández Ramírez ')).toBe('LF');
  });
});
