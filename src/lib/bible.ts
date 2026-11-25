import JSZip from 'jszip';
import { db, makeId } from './db';
import type { BiblePassage, BibleSource } from './types';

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

function normalizeSearch(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function titleCaseBook(value: string) {
  const normalized = value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ');
  if (normalized === 'salmo') return 'Salmos';
  return BIBLE_BOOKS.find((book) => {
    const candidate = book.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    return candidate === normalized;
  }) ?? value;
}

export function stripRtf(input: string) {
  return input
    .replace(/\\'([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\u(-?\d+)\??/g, (_, value: string) => String.fromCharCode(Number(value) < 0 ? Number(value) + 65536 : Number(value)))
    .replace(/\{\\\*[^{}]*\}/g, '')
    .replace(/\\par\b\s?/gi, '\n')
    .replace(/\\line\b\s?/gi, '\n')
    .replace(/\\tab\b\s?/gi, ' ')
    .replace(/\\[a-z]+-?\d*\s?/gi, '')
    .replace(/\\[{}]/g, '')
    .replace(/[{}]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function parsePassages(text: string, profileId: string, sourceId: string): BiblePassage[] {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const booksPattern = [...BIBLE_BOOKS, 'Salmo'].sort((a, b) => b.length - a.length).map(escapeRegex).join('|');
  const explicitPattern = new RegExp(`^\\s*((?:[1-3]\\s*)?(?:${booksPattern}))\\s*(\\d{1,3})\\s*:\\s*(\\d{1,3})(?:\\s*[-–]\\s*(\\d{1,3}))?\\b`, 'i');
  const headingPattern = new RegExp(`^(?:libro\\s+)?((?:[1-3]\\s*)?(?:${booksPattern}))(?:\\s+(?:cap[ií]tulo\\s+)?(\\d{1,3}))?$`, 'i');
  const chapterPattern = /^(?:cap[ií]tulo\s+)?(\d{1,3})$/i;
  const versePattern = /^(\d{1,3})\s+(.+)$/;
  const passages: BiblePassage[] = [];
  const fragments: string[] = [];
  const seen = new Set<string>();
  let currentBook = '';
  let currentChapter = 0;

  const push = (reference: string, content: string) => {
    const cleanReference = reference.replace(/\s+/g, ' ').trim();
    const cleanContent = content.replace(/\s+/g, ' ').trim();
    if (!cleanContent || cleanContent.length < 3) return;
    const key = `${cleanReference}|${cleanContent}`;
    if (seen.has(key)) return;
    seen.add(key);
    passages.push({
      id: makeId(),
      profileId,
      sourceId,
      reference: cleanReference,
      text: cleanContent,
      search: normalizeSearch(`${cleanReference} ${cleanContent}`)
    });
  };

  const pushVerseSequence = (firstVerse: number, content: string) => {
    let verse = firstVerse;
    let rest = content.trim();
    while (rest) {
      const next = rest.match(/\s+(\d{1,3})\s+(?=[\p{Lu}¿¡“"])/u);
      if (!next || Number(next[1]) !== verse + 1) break;
      push(`${currentBook} ${currentChapter}:${verse}`, rest.slice(0, next.index));
      verse += 1;
      rest = rest.slice((next.index ?? 0) + next[0].length);
    }
    push(`${currentBook} ${currentChapter}:${verse}`, rest);
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const heading = line.match(headingPattern);
    if (heading) {
      currentBook = titleCaseBook(heading[1]);
      currentChapter = heading[2] ? Number(heading[2]) : 0;
      continue;
    }

    const chapter = line.match(chapterPattern);
    if (chapter && currentBook) {
      currentChapter = Number(chapter[1]);
      continue;
    }

    const explicit = line.match(explicitPattern);
    if (explicit) {
      const book = titleCaseBook(explicit[1]);
      const chapterNumber = Number(explicit[2]);
      const verse = Number(explicit[3]);
      const end = explicit[4] ? Number(explicit[4]) : null;
      const reference = `${book} ${chapterNumber}:${verse}${end ? `-${end}` : ''}`;
      const after = line.slice((explicit.index ?? 0) + explicit[0].length).replace(/^[\s,;:—–-]+/, '').trim();
      push(reference, after || lines[index + 1] || '');
      currentBook = book;
      currentChapter = chapterNumber;
      continue;
    }

    const verse = line.match(versePattern);
    if (verse && currentBook && currentChapter > 0) {
      pushVerseSequence(Number(verse[1]), verse[2]);
      continue;
    }

    if (line.length > 35) fragments.push(line);
  }

  const fragmentOffset = passages.length;
  return [
    ...passages,
    ...fragments.map((content, index) => ({
      id: makeId(),
      profileId,
      sourceId,
      reference: `Fragmento ${fragmentOffset + index + 1}`,
      text: content,
      search: normalizeSearch(content)
    }))
  ];
}

function resolveZipPath(base: string, path: string) {
  if (path.startsWith('/')) return path.slice(1);
  const parts = base.split('/').filter(Boolean);
  parts.pop();
  for (const part of path.split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '.') parts.push(part);
  }
  return parts.join('/');
}

function extractEpubBlocks(html: Document) {
  html.querySelectorAll('script, style').forEach((node) => node.remove());
  const selector = 'h1, h2, h3, h4, h5, h6, p, li, blockquote, div';
  const blocks = Array.from(html.querySelectorAll(selector))
    .filter((node) => !node.querySelector(selector))
    .map((node) => node.textContent?.trim())
    .filter(Boolean);
  return (blocks.length ? blocks.join('\n') : html.body.textContent ?? '').trim();
}

export async function extractEpubText(file: File) {
  const zip = await JSZip.loadAsync(file);
  const containerFile = zip.file('META-INF/container.xml');
  let rootfile = '';

  if (containerFile) {
    const container = new DOMParser().parseFromString(await containerFile.async('text'), 'application/xml');
    rootfile = container.querySelector('rootfile')?.getAttribute('full-path') ?? '';
  }

  if (!rootfile) {
    rootfile = Object.keys(zip.files).find((path) => path.toLowerCase().endsWith('.opf')) ?? '';
  }

  const documents: string[] = [];
  if (rootfile && zip.file(rootfile)) {
    const opf = new DOMParser().parseFromString(await zip.file(rootfile)!.async('text'), 'application/xml');
    const manifest = new Map<string, string>();
    opf.querySelectorAll('manifest > item').forEach((item) => {
      const id = item.getAttribute('id');
      const href = item.getAttribute('href');
      if (id && href) manifest.set(id, href);
    });
    const spine = Array.from(opf.querySelectorAll('spine > itemref'))
      .map((item) => item.getAttribute('idref'))
      .filter((id): id is string => Boolean(id));
    const paths = spine.map((id) => manifest.get(id)).filter((path): path is string => Boolean(path));
    for (const path of paths) {
      const resolved = resolveZipPath(rootfile, path);
      const entry = zip.file(resolved);
      if (!entry) continue;
      const html = new DOMParser().parseFromString(await entry.async('text'), 'application/xhtml+xml');
      documents.push(extractEpubBlocks(html));
    }
  }

  if (documents.length === 0) {
    const paths = Object.keys(zip.files)
      .filter((path) => /\.(x?html)$/i.test(path) && !/(nav|toc)/i.test(path))
      .sort();
    for (const path of paths) {
      const html = new DOMParser().parseFromString(await zip.file(path)!.async('text'), 'application/xhtml+xml');
      documents.push(extractEpubBlocks(html));
    }
  }

  const text = documents.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!text) throw new Error('El EPUB no contiene texto legible.');
  return text;
}

export async function importBibleFile(file: File, profileId: string) {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension !== 'epub' && extension !== 'rtf') {
    throw new Error('Selecciona un archivo EPUB o RTF.');
  }

  const text = extension === 'epub' ? await extractEpubText(file) : stripRtf(await file.text());
  const sourceId = makeId();
  const passages = parsePassages(text, profileId, sourceId);
  if (passages.length === 0) throw new Error('No se encontraron citas o fragmentos utilizables en el archivo.');

  const source: BibleSource = {
    id: sourceId,
    profileId,
    name: file.name.replace(/\.(epub|rtf)$/i, ''),
    format: extension,
    importedAt: new Date().toISOString(),
    passageCount: passages.length
  };

  await db.transaction('rw', db.profiles, db.bibleSources, db.biblePassages, async () => {
    if (!(await db.profiles.get(profileId))) throw new Error('El perfil ya no existe.');
    await db.bibleSources.put(source);
    for (let index = 0; index < passages.length; index += 1000) {
      await db.biblePassages.bulkAdd(passages.slice(index, index + 1000));
    }
  });

  return { source, count: passages.length };
}
