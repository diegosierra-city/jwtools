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

export function compareBibleReferences(left: string, right: string) {
  const a = parseBibleReference(left);
  const b = parseBibleReference(right);
  if (!a || !b) return left.localeCompare(right, 'es');
  const bookDifference = BIBLE_BOOKS.indexOf(a.book) - BIBLE_BOOKS.indexOf(b.book);
  return bookDifference || a.chapter - b.chapter || (a.verse ?? 0) - (b.verse ?? 0) || (a.endVerse ?? 0) - (b.endVerse ?? 0);
}
