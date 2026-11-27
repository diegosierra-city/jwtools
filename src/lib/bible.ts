import JSZip from 'jszip';
import { db, makeId } from './db';
import {
  BIBLE_BOOKS,
  normalizeSearch,
  parseBibleReference,
  titleCaseBook
} from './bible-reference';
import type { BiblePassage, BibleSource } from './types';

export { BIBLE_BOOKS } from './bible-reference';

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const IGNORED_RTF_GROUPS = new Set([
  'fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'object', 'header', 'footer',
  'headerl', 'headerr', 'footerl', 'footerr', 'footnote', 'annotation', 'generator'
]);

function isIgnoredRtfGroup(input: string, openingBrace: number) {
  let cursor = openingBrace + 1;
  while (/\s/.test(input[cursor] ?? '')) cursor += 1;
  if (input[cursor] !== '\\') return false;
  cursor += 1;
  if (input[cursor] === '*') return true;
  const control = input.slice(cursor).match(/^[a-z]+/i)?.[0].toLowerCase();
  return Boolean(control && IGNORED_RTF_GROUPS.has(control));
}

export function stripRtf(input: string) {
  let output = '';
  let ignored = false;
  const groups: boolean[] = [];

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (character === '{') {
      groups.push(ignored);
      ignored = ignored || isIgnoredRtfGroup(input, index);
      continue;
    }
    if (character === '}') {
      ignored = groups.pop() ?? false;
      continue;
    }
    if (character !== '\\') {
      if (!ignored) output += character;
      continue;
    }

    const next = input[index + 1];
    if (next === "'" && /^[0-9a-f]{2}$/i.test(input.slice(index + 2, index + 4))) {
      if (!ignored) output += String.fromCharCode(parseInt(input.slice(index + 2, index + 4), 16));
      index += 3;
      continue;
    }
    if (next === 'u') {
      const match = input.slice(index).match(/^\\u(-?\d+)/);
      if (match) {
        const value = Number(match[1]);
        if (!ignored) output += String.fromCharCode(value < 0 ? value + 65536 : value);
        index += match[0].length - 1;
        if (input[index + 1] === '?') index += 1;
        else if (input[index + 1] === ' ') index += 1;
        continue;
      }
    }
    if (next && !/[a-z]/i.test(next)) {
      if (!ignored && (next === '\\' || next === '{' || next === '}')) output += next;
      if (!ignored && next === '~') output += '\u00a0';
      if (!ignored && next === '_') output += '-';
      index += 1;
      continue;
    }

    const control = input.slice(index).match(/^\\([a-z]+)(-?\d+)? ?/i);
    if (!control) {
      index += 1;
      continue;
    }
    const word = control[1].toLowerCase();
    if (!ignored && (word === 'par' || word === 'line')) output += '\n';
    if (!ignored && word === 'tab') output += ' ';
    index += control[0].length - 1;
  }

  return output
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function parsePassages(text: string, profileId: string, sourceId: string): BiblePassage[] {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const booksPattern = [...BIBLE_BOOKS, 'Salmo', 'Ageo', 'El Cantar de los Cantares']
    .sort((a, b) => b.length - a.length)
    .map(escapeRegex)
    .join('|');
  const explicitPattern = new RegExp(`^\\s*((?:[1-3]\\s*)?(?:${booksPattern}))\\s*(\\d{1,3})\\s*:\\s*(\\d{1,3})(?:\\s*[-–]\\s*(\\d{1,3}))?\\b`, 'i');
  const headingPattern = new RegExp(`^(?:libro\\s+)?((?:[1-3]\\s*)?(?:${booksPattern}))(?:\\s+(?:cap[ií]tulo\\s+)?(\\d{1,3}))?(?:\\s*\\1)?$`, 'i');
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

interface EpubDocument {
  path: string;
  text: string;
}

async function readEpubDocuments(file: File): Promise<EpubDocument[]> {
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

  let paths: string[] = [];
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
    paths = spine.map((id) => manifest.get(id)).filter((path): path is string => Boolean(path))
      .map((path) => resolveZipPath(rootfile, path))
      .filter((path) => Boolean(zip.file(path)));
  }

  if (paths.length === 0) {
    paths = Object.keys(zip.files)
      .filter((path) => /\.(x?html)$/i.test(path) && !/(nav|toc)/i.test(path))
      .sort();
  }

  const documents: EpubDocument[] = [];
  for (const path of paths) {
    const entry = zip.file(path);
    if (!entry) continue;
    documents.push({ path, text: await entry.async('text') });
  }
  return documents;
}

export async function extractEpubText(file: File) {
  const documents = await readEpubDocuments(file);
  const blocks = documents.map(({ text }) => {
    const html = new DOMParser().parseFromString(text, 'application/xhtml+xml');
    return extractEpubBlocks(html);
  });
  const text = blocks.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!text) throw new Error('El EPUB no contiene texto legible.');
  return text;
}

function epubVerseText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue ?? '';
  if (node.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
    return Array.from(node.childNodes).map(epubVerseText).join('');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const element = node as Element;
  if (element.tagName.toLowerCase() === 'sup' || element.classList.contains('pageNum')) return '';
  if (element.getAttribute('epub:type') === 'noteref') return '';
  const content = Array.from(element.childNodes).map(epubVerseText).join('');
  if (element.tagName.toLowerCase() === 'br') return '\n';
  return /^(p|div|li|blockquote|h[1-6])$/i.test(element.tagName) ? `${content}\n` : content;
}

function extractEpubChapter(html: Document, profileId: string, sourceId: string) {
  const title = html.querySelector('title')?.textContent?.trim() ?? '';
  const titleReference = parseBibleReference(title) ?? parseBibleReference(`${title} 1`);
  const markerElements = Array.from(html.querySelectorAll('span[id]'))
    .filter((marker) => /^chapter\d+_verse\d+$/.test(marker.id));
  if (!titleReference || markerElements.length === 0) return [];
  const footnoteBoundary = html.querySelector('.groupFootnote');
  const passages: BiblePassage[] = [];

  markerElements.forEach((marker, index) => {
    const match = marker.id.match(/^chapter(\d+)_verse(\d+)$/)!;
    const range = html.createRange();
    range.setStartAfter(marker);
    const nextBoundary = markerElements[index + 1] ?? footnoteBoundary;
    if (nextBoundary) range.setEndBefore(nextBoundary);
    else range.setEnd(html.body, html.body.childNodes.length);

    const content = epubVerseText(range.cloneContents()).replace(/\s+/g, ' ').trim();
    if (content.length < 3) return;
    const reference = `${titleReference.book} ${Number(match[1])}:${Number(match[2])}`;
    passages.push({
      id: makeId(),
      profileId,
      sourceId,
      reference,
      text: content,
      search: normalizeSearch(`${reference} ${content}`)
    });
  });

  return passages;
}

export async function extractEpubPassages(file: File, profileId: string, sourceId: string) {
  const documents = await readEpubDocuments(file);
  const passages: BiblePassage[] = [];
  for (const document of documents) {
    const html = new DOMParser().parseFromString(document.text, 'application/xhtml+xml');
    passages.push(...extractEpubChapter(html, profileId, sourceId));
  }
  if (passages.length > 0) return passages;

  const text = documents.map((document) => {
    const html = new DOMParser().parseFromString(document.text, 'application/xhtml+xml');
    return extractEpubBlocks(html);
  }).join('\n');
  return parsePassages(text, profileId, sourceId);
}

export async function importBibleFile(file: File, profileId: string) {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension !== 'epub' && extension !== 'rtf') {
    throw new Error('Selecciona un archivo EPUB o RTF.');
  }

  const sourceId = makeId();
  const passages = extension === 'epub'
    ? await extractEpubPassages(file, profileId, sourceId)
    : parsePassages(stripRtf(await file.text()), profileId, sourceId);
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
