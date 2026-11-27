import { describe, expect, test } from 'bun:test';
import {
  bibleReferenceMatchScore,
  formatBibleReference,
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
