import type { TimeEntry } from './types';

export function countMonthlyStudents(entries: TimeEntry[], profileId: string, month: string) {
  const studentIds = new Set<string>();
  for (const entry of entries) {
    if (entry.profileId !== profileId || entry.date.slice(0, 7) !== month) continue;
    for (const student of entry.visitedStudies ?? []) studentIds.add(student.id);
  }
  return studentIds.size;
}
