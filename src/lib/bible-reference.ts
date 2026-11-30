export const BIBLE_BOOKS = [
  'Génesis', 'Éxodo', 'Levítico', 'Números', 'Deuteronomio', 'Josué', 'Jueces', 'Rut',
  '1 Samuel', '2 Samuel', '1 Reyes', '2 Reyes', '1 Crónicas', '2 Crónicas', 'Esdras',
  'Nehemías', 'Ester', 'Job', 'Salmos', 'Proverbios', 'Eclesiastés', 'Cantares',
  'Isaías', 'Jeremías', 'Lamentaciones', 'Ezequiel', 'Daniel', 'Oseas', 'Joel', 'Amós',
  'Abdías', 'Jonás', 'Miqueas', 'Nahúm', 'Habacuc', 'Sofonías', 'Hageo', 'Zacarías',
  'Malaquías', 'Mateo', 'Marcos', 'Lucas', 'Juan', 'Hechos', 'Romanos', '1 Corintios',
  '2 Corintios', 'Gálatas', 'Efesios', 'Filipenses', 'Colosenses', '1 Tesalonicenses',
  '2 Tesalonicenses', '1 Timoteo', '2 Timoteo', 'Tito', 'Filemón', 'Hebreos', 'Santiago',
  '1 Pedro', '2 Pedro', '1 Juan', '2 Juan', '3 Juan', 'Judas', 'Apocalipsis'
];

const BOOK_ALIASES: Record<string, string> = {
  salmo: 'Salmos',
  ageo: 'Hageo',
  cantar: 'Cantares',
  'cantar de los cantares': 'Cantares',
  'el cantar de los cantares': 'Cantares'
};

const REFERENCE_BOOKS = [...new Set([...BIBLE_BOOKS, ...Object.keys(BOOK_ALIASES)])]
  .sort((a, b) => b.length - a.length);

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const booksPattern = REFERENCE_BOOKS.map(escapeRegex).join('|');
const referencePattern = new RegExp(
  `^\\s*((?:[1-3]\\s*)?(?:${booksPattern}))\\s+(\\d{1,3})(?:(?:\\s*:\\s*|\\s+)(\\d{1,3})(?:\\s*[-–]\\s*(\\d{1,3}))?)?\\s*$`,
  'i'
);

export interface BibleReference {
  book: string;
  chapter: number;
  verse: number | null;
  endVerse: number | null;
}

export function normalizeSearch(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function titleCaseBook(value: string) {
  const normalized = value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ').trim();
  const alias = BOOK_ALIASES[normalized];
  if (alias) return alias;
  return BIBLE_BOOKS.find((book) => {
    const candidate = book.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    return candidate === normalized;
  }) ?? value.trim().replace(/\s+/g, ' ');
}

export function parseBibleReference(value: string): BibleReference | null {
  const match = value.match(referencePattern);
  if (!match) return null;
  const chapter = Number(match[2]);
  const verse = match[3] ? Number(match[3]) : null;
  const endVerse = match[4] ? Number(match[4]) : null;
  if (chapter < 1 || (verse !== null && verse < 1) || (endVerse !== null && endVerse < verse!)) return null;
  return { book: titleCaseBook(match[1]), chapter, verse, endVerse };
}

export function isCompleteBibleReference(value: string) {
  const reference = parseBibleReference(value);
  return reference !== null && reference.verse !== null;
}

export function formatBibleReference(reference: BibleReference) {
  const base = `${reference.book} ${reference.chapter}`;
  if (reference.verse === null) return base;
  return `${base}:${reference.verse}${reference.endVerse ? `-${reference.endVerse}` : ''}`;
}

export function bibleReferenceMatchScore(passageReference: string, query: BibleReference) {
  const passage = parseBibleReference(passageReference);
  if (!passage || passage.book !== query.book || passage.chapter !== query.chapter) return null;
  if (query.verse === null) return 1;
  if (passage.verse === null) return null;

  const queryEnd = query.endVerse ?? query.verse;
  const passageEnd = passage.endVerse ?? passage.verse;
  if (passage.verse === query.verse && passageEnd === queryEnd) return 3;
  if (passage.verse <= query.verse && passageEnd >= queryEnd) return 2;
  if (query.verse <= passage.verse && passage.verse <= queryEnd) return 1;
  return null;
}

export interface BiblePassageReference {
  id: string;
  sourceId: string;
  reference: string;
  text: string;
  search: string;
}

export function groupBiblePassageRange<T extends BiblePassageReference>(passages: T[], query: BibleReference): T[] {
  const queryVerse = query.verse;
  if (queryVerse === null) return passages;
  const queryEnd = query.endVerse ?? queryVerse;
  if (queryEnd === queryVerse) return passages;

  const groups = new Map<string, T[]>();
  for (const passage of passages) {
    const group = groups.get(passage.sourceId) ?? [];
    group.push(passage);
    groups.set(passage.sourceId, group);
  }

  return Array.from(groups.values()).map((group) => {
    const exact = group.find((passage) => {
      const parsed = parseBibleReference(passage.reference);
      return parsed?.verse === queryVerse && (parsed.endVerse ?? parsed.verse) === queryEnd;
    });
    if (exact) return exact;

    const covering = group.find((passage) => {
      const parsed = parseBibleReference(passage.reference);
      return parsed !== null && parsed.verse !== null && parsed.verse <= queryVerse && (parsed.endVerse ?? parsed.verse) >= queryEnd;
    });
    if (covering) return covering;

    const verses = new Map<number, T>();
    for (const passage of group) {
      const parsed = parseBibleReference(passage.reference);
      if (!parsed || parsed.verse === null || parsed.endVerse !== null) continue;
      if (parsed.verse < queryVerse || parsed.verse > queryEnd) continue;
      if (!verses.has(parsed.verse)) verses.set(parsed.verse, passage);
    }

    const ordered = Array.from(verses.entries()).sort(([left], [right]) => left - right);
    if (ordered.length === 0) return group[0];
    const firstVerse = ordered[0][0];
    const lastVerse = ordered[ordered.length - 1][0];
    const reference = formatBibleReference({ ...query, verse: firstVerse, endVerse: lastVerse === firstVerse ? null : lastVerse });
    const text = ordered.map(([, passage]) => passage.text.trim()).filter(Boolean).join(' ');
    return {
      ...ordered[0][1],
      id: `${ordered[0][1].sourceId}:${reference}`,
      reference,
      text,
      search: normalizeSearch(`${reference} ${text}`)
    };
  });
}

export function compareBibleReferences(left: string, right: string) {
  const a = parseBibleReference(left);
  const b = parseBibleReference(right);
  if (!a || !b) return left.localeCompare(right, 'es');
  const bookDifference = BIBLE_BOOKS.indexOf(a.book) - BIBLE_BOOKS.indexOf(b.book);
  return bookDifference || a.chapter - b.chapter || (a.verse ?? 0) - (b.verse ?? 0) || (a.endVerse ?? 0) - (b.endVerse ?? 0);
}
