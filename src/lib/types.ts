export interface Profile {
  id: string;
  name: string;
  color: string;
  monthlyGoal: number;
  createdAt: string;
}

export interface RecordedVisit {
  id: string;
  name: string;
}

export interface TimeEntry {
  id: string;
  profileId: string;
  date: string;
  hours: number;
  minutes: number;
  publications: number;
  videos: number;
  note: string;
  visitedStudies?: RecordedVisit[];
  visitedRevisits?: RecordedVisit[];
}

export interface MonthTotal {
  id: string;
  profileId: string;
  month: string;
  hours: number;
  minutes: number;
  note: string;
}

export interface RevisitCategory {
  id: string;
  profileId: string;
  name: string;
  color: string;
}

export interface Revisit {
  id: string;
  profileId: string;
  categoryId: string | null;
  name: string;
  phone: string;
  address: string;
  status: string;
  topic: string;
  note: string;
  lastVisit: string | null;
  nextVisit: string | null;
  createdAt: string;
}

export interface Study {
  id: string;
  profileId: string;
  name: string;
  status: string;
  schedule: string;
  publication: string;
  lesson: string;
  section: string;
  note: string;
  nextSession: string | null;
  createdAt: string;
}

export interface StudySession {
  id: string;
  profileId: string;
  studyId: string;
  date: string;
  durationMinutes: number;
  lesson: string;
  note: string;
}

export interface Territory {
  id: string;
  profileId: string;
  name: string;
  description: string;
  color: string;
}

export interface MapLocation {
  id: string;
  profileId: string;
  territoryId: string | null;
  name: string;
  address: string;
  type: 'Revisita' | 'Estudio' | 'Dirección';
  personName: string;
  note: string;
}

export interface NoteCategory {
  id: string;
  profileId: string;
  name: string;
  color: string;
}

export interface Note {
  id: string;
  profileId: string;
  categoryId: string | null;
  title: string;
  contentHtml: string;
  createdAt: string;
  updatedAt: string;
}

export interface BibleSource {
  id: string;
  profileId: string;
  name: string;
  format: 'epub' | 'rtf';
  importedAt: string;
  passageCount: number;
}

export interface BiblePassage {
  id: string;
  profileId: string;
  sourceId: string;
  reference: string;
  text: string;
  search: string;
}

export interface ProfileData {
  timeEntries: TimeEntry[];
  monthTotals: MonthTotal[];
  revisitCategories: RevisitCategory[];
  revisits: Revisit[];
  studies: Study[];
  studySessions: StudySession[];
  territories: Territory[];
  locations: MapLocation[];
  noteCategories: NoteCategory[];
  notes: Note[];
  bibleSources: BibleSource[];
}
