import { describe, expect, test } from 'bun:test';
import { parsePassages, stripRtf } from '../src/lib/bible';

describe('RTF cleanup', () => {
  test('decodes unicode accents and paragraph controls', () => {
    expect(stripRtf(String.raw`{\rtf1\ansi Jes\'fas 5:28\par No os maravill\'e9is.}`)).toBe('Jesús 5:28\nNo os maravilléis.');
  });

  test('discards metadata groups and keeps fallback characters out', () => {
    const rtf = String.raw`{\rtf1\ansi {\fonttbl{\f0 Times New Roman;}}{\info{\title Oculta}}G\u233?nesisG\u233?nesis\par Cap\u237?tulo 1\par 2 \u160?Ahora bien, la tierra no ten\u237?a forma.}`;
    expect(stripRtf(rtf)).toBe('GénesisGénesis\nCapítulo 1\n2 Ahora bien, la tierra no tenía forma.');
  });

  test('recognizes a repeated RTF book title and chapter verses', () => {
    const rtf = String.raw`{\rtf1\ansi {\fonttbl{\f0 Times New Roman;}}G\u233?nesisG\u233?nesis\par Cap\u237?tulo 1\par 1 \u160?En el principio, Dios cre\u243? los cielos y la tierra.\par 2 \u160?Ahora bien, la tierra no ten\u237?a forma y estaba vac\u237?a.}`;
    const passages = parsePassages(stripRtf(rtf), 'profile', 'source');
    expect(passages.map((passage) => passage.reference)).toEqual(['Génesis 1:1', 'Génesis 1:2']);
    expect(passages[1].text).toBe('Ahora bien, la tierra no tenía forma y estaba vacía.');
  });
});

describe('Bible passage parsing', () => {
  test('extracts an explicit reference with a verse range', () => {
    const passages = parsePassages('Juan 5:28-29 — No os maravilléis de esto.', 'profile', 'source');
    expect(passages).toHaveLength(1);
    expect(passages[0].reference).toBe('Juan 5:28-29');
    expect(passages[0].text).toBe('No os maravilléis de esto.');
    expect(passages[0].search).toContain('maravilleis');
  });

  test('uses book and chapter headings for verse-numbered lines', () => {
    const passages = parsePassages('Juan\n5\n28 La primera frase.\n29 La segunda frase.', 'profile', 'source');
    expect(passages.map((passage) => passage.reference)).toEqual(['Juan 5:28', 'Juan 5:29']);
    expect(passages.map((passage) => passage.text)).toEqual(['La primera frase.', 'La segunda frase.']);
  });

  test('deduplicates repeated passages', () => {
    const passages = parsePassages('Juan 5:28 Texto repetido\nJuan 5:28 Texto repetido', 'profile', 'source');
    expect(passages).toHaveLength(1);
  });

  test('splits consecutive verses flattened onto one line', () => {
    const passages = parsePassages('Juan\n5\n28 La primera frase. 29 La segunda frase.', 'profile', 'source');
    expect(passages.map((passage) => passage.reference)).toEqual(['Juan 5:28', 'Juan 5:29']);
    expect(passages.map((passage) => passage.text)).toEqual(['La primera frase.', 'La segunda frase.']);
  });

  test('normalizes singular Psalm headings and accented chapter labels', () => {
    const passages = parsePassages('Salmo\nCapítulo 23\n1 El Señor es mi pastor.', 'profile', 'source');
    expect(passages[0].reference).toBe('Salmos 23:1');
  });

  test('preserves prose that precedes an inline reference', () => {
    const prose = 'Una nota suficientemente larga antes de la referencia Juan 5:28 y su explicación.';
    const passages = parsePassages(prose, 'profile', 'source');
    expect(passages[0].reference).toBe('Fragmento 1');
    expect(passages[0].text).toBe(prose);
  });

  test('keeps searchable fragments when no verses are structured', () => {
    const passages = parsePassages('Un fragmento suficientemente largo para poder buscarlo después de importar el documento.', 'profile', 'source');
    expect(passages).toHaveLength(1);
    expect(passages[0].reference).toBe('Fragmento 1');
    expect(passages[0].text).toContain('fragmento suficientemente largo');
  });

  test('retains unstructured prose alongside structured citations', () => {
    const prose = 'Una introducción suficientemente larga que también debe permanecer disponible en la Biblia importada.';
    const passages = parsePassages(`${prose}\nJuan 5:28 — No os maravilléis de esto.`, 'profile', 'source');
    expect(passages.map((passage) => passage.reference)).toEqual(['Juan 5:28', 'Fragmento 2']);
    expect(passages[1].text).toBe(prose);
  });

  test('does not truncate fallback-only imports', () => {
    const text = Array.from({ length: 5001 }, (_, index) => `Fragmento largo número ${index + 1} con texto suficiente para conservarlo.`).join('\n');
    const passages = parsePassages(text, 'profile', 'source');
    expect(passages).toHaveLength(5001);
    expect(passages.at(-1)?.reference).toBe('Fragmento 5001');
  });
});
