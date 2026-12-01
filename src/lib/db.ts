import Dexie, { type Table } from 'dexie';
import {
  bibleReferenceMatchScore,
  compareBibleReferences,
  groupBiblePassageRange,
  normalizeSearch,
  parseBibleReference
} from './bible-reference';
import type {
  BiblePassage,
  BibleSource,
  MapLocation,
  MonthTotal,
  Note,
  NoteCategory,
  Profile,
  Revisit,
  RevisitCategory,
  Study,
  StudySession,
  Territory,
  TimeEntry
} from './types';

export function makeId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();

  // randomUUID is unavailable in insecure contexts on some mobile browsers.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

class ToolsDatabase extends Dexie {
  profiles!: Table<Profile, string>;
  timeEntries!: Table<TimeEntry, string>;
  monthTotals!: Table<MonthTotal, string>;
  revisitCategories!: Table<RevisitCategory, string>;
  revisits!: Table<Revisit, string>;
  studies!: Table<Study, string>;
  studySessions!: Table<StudySession, string>;
  territories!: Table<Territory, string>;
  locations!: Table<MapLocation, string>;
  noteCategories!: Table<NoteCategory, string>;
  notes!: Table<Note, string>;
  bibleSources!: Table<BibleSource, string>;
  biblePassages!: Table<BiblePassage, string>;

  constructor() {
    super('jw-tools');
    this.version(1).stores({
      profiles: 'id, name, createdAt',
      timeEntries: 'id, profileId, date, [profileId+date]',
      revisitCategories: 'id, profileId, name, [profileId+name]',
      revisits: 'id, profileId, categoryId, name, nextVisit, [profileId+name]',
      studies: 'id, profileId, name, nextSession, [profileId+name]',
      studySessions: 'id, profileId, studyId, date, [profileId+date]',
      territories: 'id, profileId, name, [profileId+name]',
      locations: 'id, profileId, territoryId, name, [profileId+name]',
      noteCategories: 'id, profileId, name, [profileId+name]',
      notes: 'id, profileId, categoryId, title, updatedAt, [profileId+updatedAt]',
      bibleSources: 'id, profileId, name, importedAt',
      biblePassages: 'id, profileId, sourceId, reference, [profileId+reference]'
    });
    this.version(2).stores({
      monthTotals: 'id, profileId, month, [profileId+month]'
    });
  }
}

export const db = new ToolsDatabase();

export async function listTimeEntries(profileId: string) {
  return db.timeEntries.where('profileId').equals(profileId).toArray();
}

export async function saveTimeEntry(entry: TimeEntry) {
  return db.transaction('rw', db.profiles, db.timeEntries, db.monthTotals, async () => {
    if (!(await db.profiles.get(entry.profileId))) throw new Error('El perfil ya no existe.');
    const manualTotal = await db.monthTotals.where('[profileId+month]').equals([entry.profileId, entry.date.slice(0, 7)]).first();
    if (manualTotal) throw new Error('Este mes tiene un total mensual. Elimínalo antes de registrar horas por día.');
    const sameDay = await db.timeEntries.where('[profileId+date]').equals([entry.profileId, entry.date]).toArray();
    const current = sameDay.find((item) => item.id === entry.id) ?? sameDay[0];
    const saved = current ? { ...entry, id: current.id } : entry;
    await db.timeEntries.put(saved);
    await Promise.all(sameDay.filter((item) => item.id !== saved.id).map((item) => db.timeEntries.delete(item.id)));
    return saved;
  });
}

export async function deleteTimeEntry(id: string) {
  await db.timeEntries.delete(id);
}

export async function listMonthTotals(profileId: string) {
  return db.monthTotals.where('profileId').equals(profileId).toArray();
}

export async function saveMonthTotal(total: MonthTotal) {
  return db.transaction('rw', db.profiles, db.timeEntries, db.monthTotals, async () => {
    if (!(await db.profiles.get(total.profileId))) throw new Error('El perfil ya no existe.');
    const dailyCount = await db.timeEntries
      .where('[profileId+date]')
      .between([total.profileId, `${total.month}-01`], [total.profileId, `${total.month}-31`], true, true)
      .count();
    if (dailyCount > 0) throw new Error('Este mes ya tiene registros diarios. No se puede guardar un total mensual.');
    const current = await db.monthTotals.where('[profileId+month]').equals([total.profileId, total.month]).first();
    const saved = current ? { ...total, id: current.id } : total;
    await db.monthTotals.put(saved);
    return saved;
  });
}

export async function deleteMonthTotal(id: string) {
  await db.monthTotals.delete(id);
}

export async function listRevisits(profileId: string) {
  return db.revisits.where('profileId').equals(profileId).toArray();
}

export async function saveRevisit(revisit: Revisit) {
  await db.revisits.put(revisit);
  return revisit;
}

export async function deleteRevisit(id: string) {
  await db.revisits.delete(id);
}

export async function listStudies(profileId: string) {
  return db.studies.where('profileId').equals(profileId).toArray();
}

export async function saveStudy(study: Study) {
  await db.studies.put(study);
  return study;
}

export async function deleteStudy(id: string) {
  await db.transaction('rw', db.studies, db.studySessions, async () => {
    await db.studySessions.where('studyId').equals(id).delete();
    await db.studies.delete(id);
  });
}

export async function listStudySessions(profileId: string) {
  return db.studySessions.where('profileId').equals(profileId).toArray();
}

export async function saveStudySession(session: StudySession, study: Study) {
  return db.transaction('rw', db.profiles, db.studies, db.studySessions, async () => {
    if (!(await db.profiles.get(session.profileId))) throw new Error('El perfil ya no existe.');
    if (study.id !== session.studyId || study.profileId !== session.profileId) throw new Error('La sesión no pertenece a este estudio.');
    await db.studies.put(study);
    await db.studySessions.put(session);
    return session;
  });
}

export async function listNotes(profileId: string) {
  return db.notes.where('profileId').equals(profileId).toArray();
}

export async function saveNote(note: Note) {
  return db.transaction('rw', db.profiles, db.notes, async () => {
    if (!(await db.profiles.get(note.profileId))) throw new Error('El perfil ya no existe.');
    const current = await db.notes.get(note.id);
    if (current && current.profileId !== note.profileId) throw new Error('Esta nota pertenece a otro perfil.');
    await db.notes.put(note);
    return note;
  });
}

export async function getNote(id: string, profileId: string) {
  const note = await db.notes.get(id);
  return note?.profileId === profileId ? note : null;
}

export async function deleteNote(id: string) {
  await db.notes.delete(id);
}

export async function listBiblePassages(profileId: string, query: string) {
  const [passages, sources] = await Promise.all([
    db.biblePassages.where('profileId').equals(profileId).toArray(),
    db.bibleSources.where('profileId').equals(profileId).toArray()
  ]);
  const sourceOrder = new Map(sources
    .sort((a, b) => b.importedAt.localeCompare(a.importedAt))
    .map((source, index) => [source.id, index]));
  const reference = parseBibleReference(query);
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  const seen = new Set<string>();

  const results = passages
    .map((passage) => {
      if (reference) {
        const score = bibleReferenceMatchScore(passage.reference, reference);
        return score === null ? null : { passage, score };
      }
      const search = normalizeSearch(passage.search);
      if (terms.length > 0 && !terms.every((term) => search.includes(term))) return null;
      return { passage, score: 0 };
    })
    .filter((match): match is { passage: BiblePassage; score: number } => Boolean(match))
    .filter(({ passage }) => {
      const key = `${normalizeSearch(passage.reference)}|${normalizeSearch(passage.text)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.score - a.score
      || (sourceOrder.get(a.passage.sourceId) ?? Number.MAX_SAFE_INTEGER) - (sourceOrder.get(b.passage.sourceId) ?? Number.MAX_SAFE_INTEGER)
      || compareBibleReferences(a.passage.reference, b.passage.reference))
    .map(({ passage }) => passage);

  return (reference ? groupBiblePassageRange(results, reference) : results).slice(0, reference ? 40 : 30);
}

export async function removeBibleSource(profileId: string, sourceId: string) {
  await db.transaction('rw', db.bibleSources, db.biblePassages, async () => {
    await db.biblePassages.where('sourceId').equals(sourceId).delete();
    await db.bibleSources.delete(sourceId);
  });
}

export async function deleteProfileData(profileId: string) {
  await db.transaction(
    'rw',
    [
      db.profiles,
      db.timeEntries,
      db.monthTotals,
      db.revisitCategories,
      db.revisits,
      db.studies,
      db.studySessions,
      db.territories,
      db.locations,
      db.noteCategories,
      db.notes,
      db.bibleSources,
      db.biblePassages
    ],
    async () => {
      await db.timeEntries.where('profileId').equals(profileId).delete();
      await db.monthTotals.where('profileId').equals(profileId).delete();
      await db.revisitCategories.where('profileId').equals(profileId).delete();
      await db.revisits.where('profileId').equals(profileId).delete();
      await db.studies.where('profileId').equals(profileId).delete();
      await db.studySessions.where('profileId').equals(profileId).delete();
      await db.territories.where('profileId').equals(profileId).delete();
      await db.locations.where('profileId').equals(profileId).delete();
      await db.noteCategories.where('profileId').equals(profileId).delete();
      await db.notes.where('profileId').equals(profileId).delete();
      await db.bibleSources.where('profileId').equals(profileId).delete();
      await db.biblePassages.where('profileId').equals(profileId).delete();
      await db.profiles.delete(profileId);
    }
  );
}
