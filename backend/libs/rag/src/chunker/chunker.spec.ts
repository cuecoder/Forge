import { chunkText } from './recursive-chunker';

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

describe('chunkText', () => {
  describe('empty and trivial inputs', () => {
    const cases: { name: string; input: string; expected: string[] }[] = [
      { name: 'empty string', input: '', expected: [] },
      { name: 'whitespace only', input: '   \n\n  \t ', expected: [] },
      { name: 'short text', input: 'hello world', expected: ['hello world'] },
      {
        name: 'text with surrounding whitespace',
        input: '  hello world  ',
        expected: ['hello world'],
      },
    ];

    it.each(cases)('$name', ({ input, expected }) => {
      expect(chunkText(input)).toEqual(expected);
    });
  });

  describe('size limits', () => {
    const words = Array.from({ length: 200 }, (_, i) => `word${i}`);
    const sentenceText = words.join(' ');
    const paragraphText = Array.from(
      { length: 12 },
      (_, i) => `Paragraph ${i} has some content that fills the line.`,
    ).join('\n\n');

    const cases: {
      name: string;
      input: string;
      chunkSize: number;
      chunkOverlap: number;
    }[] = [
      { name: 'words', input: sentenceText, chunkSize: 100, chunkOverlap: 30 },
      { name: 'words small', input: sentenceText, chunkSize: 40, chunkOverlap: 10 },
      {
        name: 'paragraphs',
        input: paragraphText,
        chunkSize: 120,
        chunkOverlap: 20,
      },
      { name: 'zero overlap', input: sentenceText, chunkSize: 64, chunkOverlap: 0 },
    ];

    it.each(cases)(
      '$name: every chunk fits within chunkSize',
      ({ input, chunkSize, chunkOverlap }) => {
        const chunks = chunkText(input, { chunkSize, chunkOverlap });
        expect(chunks.length).toBeGreaterThan(1);
        for (const chunk of chunks) {
          expect(chunk.length).toBeGreaterThan(0);
          expect(chunk.length).toBeLessThanOrEqual(chunkSize);
        }
      },
    );

    it('preserves every word across chunks', () => {
      const chunks = chunkText(sentenceText, { chunkSize: 100, chunkOverlap: 30 });
      const combined = chunks.join(' ');
      for (const word of words) {
        expect(combined).toContain(word);
      }
    });

    it('splits paragraphs on blank lines before smaller separators', () => {
      const text = 'First paragraph here.\n\nSecond paragraph here.';
      const chunks = chunkText(text, { chunkSize: 30, chunkOverlap: 0 });
      expect(chunks).toEqual(['First paragraph here.', 'Second paragraph here.']);
    });
  });

  describe('overlap', () => {
    it('carries tail content from the previous chunk into the next', () => {
      const words = Array.from({ length: 200 }, (_, i) => `word${i}`);
      const text = words.join(' ');
      const chunks = chunkText(text, { chunkSize: 100, chunkOverlap: 30 });
      expect(chunks.length).toBeGreaterThan(2);
      for (let i = 1; i < chunks.length; i += 1) {
        const firstWord = chunks[i].split(' ')[0];
        expect(chunks[i - 1]).toContain(firstWord);
      }
    });

    it('starts overlap at a whitespace boundary (no torn words)', () => {
      const words = Array.from({ length: 200 }, (_, i) => `word${i}`);
      const text = words.join(' ');
      const chunks = chunkText(text, { chunkSize: 100, chunkOverlap: 30 });
      const vocabulary = new Set(words);
      for (const chunk of chunks) {
        for (const token of chunk.split(' ')) {
          expect(vocabulary.has(token)).toBe(true);
        }
      }
    });

    it('produces disjoint chunks when overlap is zero', () => {
      const text = Array.from({ length: 50 }, (_, i) => `tok${i}`).join(' ');
      const chunks = chunkText(text, { chunkSize: 40, chunkOverlap: 0 });
      const rejoined = chunks.join(' ');
      const tokens = rejoined.split(' ');
      expect(new Set(tokens).size).toBe(tokens.length);
    });
  });

  describe('overlap clamping', () => {
    const cases: { name: string; chunkSize: number; chunkOverlap: number }[] = [
      { name: 'overlap equals size', chunkSize: 50, chunkOverlap: 50 },
      { name: 'overlap exceeds size', chunkSize: 50, chunkOverlap: 500 },
    ];

    it.each(cases)('$name still terminates and respects size', ({ chunkSize, chunkOverlap }) => {
      const text = Array.from({ length: 100 }, (_, i) => `item${i}`).join(' ');
      const chunks = chunkText(text, { chunkSize, chunkOverlap });
      expect(chunks.length).toBeGreaterThan(1);
      for (const chunk of chunks) {
        expect(chunk.length).toBeLessThanOrEqual(chunkSize);
      }
      expect(chunks[chunks.length - 1]).toContain('item99');
    });
  });

  describe('unicode and long tokens', () => {
    it('hard-splits a single unbroken long token', () => {
      const token = 'x'.repeat(95);
      const chunks = chunkText(token, { chunkSize: 10, chunkOverlap: 0 });
      expect(chunks.join('')).toBe(token);
      for (const chunk of chunks) {
        expect(chunk.length).toBeLessThanOrEqual(10);
      }
    });

    it('never splits surrogate pairs when hard-splitting', () => {
      const token = '😀'.repeat(25); // 50 UTF-16 code units, no whitespace
      const chunks = chunkText(token, { chunkSize: 7, chunkOverlap: 0 });
      expect(chunks.join('')).toBe(token);
      for (const chunk of chunks) {
        expect(chunk.length).toBeLessThanOrEqual(7);
        expect(isLowSurrogate(chunk.charCodeAt(0))).toBe(false);
        expect(isHighSurrogate(chunk.charCodeAt(chunk.length - 1))).toBe(false);
      }
    });

    it('handles long tokens embedded in normal text', () => {
      const text = `start ${'y'.repeat(60)} end`;
      const chunks = chunkText(text, { chunkSize: 20, chunkOverlap: 0 });
      for (const chunk of chunks) {
        expect(chunk.length).toBeLessThanOrEqual(20);
      }
      expect(chunks.join('')).toContain('y'.repeat(60));
    });
  });
});
