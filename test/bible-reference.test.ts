import { describe, expect, test } from 'bun:test';
import {
  bibleReferenceMatchScore,
  formatBibleReference,
  isCompleteBibleReference,
  normalizeSearch,
  parseBibleReference
} from '../src/lib/bible-reference';

describe('Bible references', () => {
  test('parses and canonicalizes an exact verse', () => {
    const reference = parseBibleReference('  GÉNESIS  1:2  ');
    expect(reference).toEqual({ book: 'Génesis', chapter: 1, verse: 2, endVerse: null });
    expect(formatBibleReference(reference!)).toBe('Génesis 1:2');
  });

  test('parses ranges and chapter-only searches', () => {
    expect(formatBibleReference(parseBibleReference('Juan 5:28-29')!)).toBe('Juan 5:28-29');
    expect(parseBibleReference('Salmos 23')).toEqual({ book: 'Salmos', chapter: 23, verse: null, endVerse: null });
  });

  test('parses a verse after a space when the colon is omitted', () => {
    expect(formatBibleReference(parseBibleReference('1 Corintios 15 33')!)).toBe('1 Corintios 15:33');
    expect(formatBibleReference(parseBibleReference('1 Corintios 15 33-35')!)).toBe('1 Corintios 15:33-35');
    expect(formatBibleReference(parseBibleReference('Génesis 1 2')!)).toBe('Génesis 1:2');
  });

  test('requires a complete book, chapter, and verse before searching', () => {
    for (const value of ['', '1', '1 Cor', '1 Corintios', '1 Corintios 15', '1 Corintios 15:', '1 Corintios 15 33-', 'Salmos 23', 'principio']) {
      expect(isCompleteBibleReference(value)).toBe(false);
    }
    for (const value of ['1 Corintios 15 33', '1 Corintios 15:33', '1 Corintios 15 33-35', 'Génesis 1:2']) {
      expect(isCompleteBibleReference(value)).toBe(true);
    }
  });

  test('accepts the alternate book titles used by the NWT EPUB', () => {
    expect(formatBibleReference(parseBibleReference('El Cantar de los Cantares 2:1')!)).toBe('Cantares 2:1');
    expect(formatBibleReference(parseBibleReference('Ageo 1:2')!)).toBe('Hageo 1:2');
  });

  test('rejects reversed ranges', () => {
    expect(parseBibleReference('Génesis 1:3-2')).toBeNull();
  });

  test('ranks exact references without matching other chapters or verses', () => {
    const query = parseBibleReference('Génesis 1:2')!;
    expect(bibleReferenceMatchScore('Génesis 1:2', query)).toBe(3);
    expect(bibleReferenceMatchScore('Génesis 1:1-3', query)).toBe(2);
    expect(bibleReferenceMatchScore('Génesis 1:1', query)).toBeNull();
    expect(bibleReferenceMatchScore('Génesis 11:2', query)).toBeNull();
    expect(bibleReferenceMatchScore('Éxodo 1:2', query)).toBeNull();
  });

  test('matches every verse contained in a requested range', () => {
    const query = parseBibleReference('Génesis 1:1-3')!;
    expect(bibleReferenceMatchScore('Génesis 1:1-3', query)).toBe(3);
    expect(bibleReferenceMatchScore('Génesis 1:2', query)).toBe(1);
    expect(bibleReferenceMatchScore('Génesis 1:4', query)).toBeNull();
  });

  test('normalizes accents and whitespace for text search', () => {
    expect(normalizeSearch('  Génesis\u00a01:2  ')).toBe('genesis 1:2');
  });
});
