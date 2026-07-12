import { extractText } from './extractor';

const HTML_FIXTURE = `
<html>
  <head>
    <title>Support Handbook</title>
    <style>.hidden { display: none; }</style>
    <script>console.log('tracking-code-should-not-appear');</script>
  </head>
  <body>
    <nav>Home | About | Contact</nav>
    <h1>Welcome to Support</h1>
    <p>First paragraph of the handbook.</p>


    <div>Second block with details.</div>
    <noscript>Enable JavaScript please</noscript>
    <footer>Copyright 2026</footer>
  </body>
</html>
`;

describe('extractText', () => {
  describe('html', () => {
    it('extracts title from <title> and strips script/style/nav/footer', async () => {
      const result = await extractText({
        buffer: Buffer.from(HTML_FIXTURE, 'utf8'),
        mimeType: 'text/html',
      });

      expect(result.title).toBe('Support Handbook');
      expect(result.text).toContain('Welcome to Support');
      expect(result.text).toContain('First paragraph of the handbook.');
      expect(result.text).toContain('Second block with details.');
      expect(result.text).not.toContain('tracking-code-should-not-appear');
      expect(result.text).not.toContain('display: none');
      expect(result.text).not.toContain('Home | About | Contact');
      expect(result.text).not.toContain('Enable JavaScript please');
      expect(result.text).not.toContain('Copyright 2026');
    });

    it('separates blocks with newlines and collapses 3+ newlines', async () => {
      const result = await extractText({
        buffer: Buffer.from(HTML_FIXTURE, 'utf8'),
        mimeType: 'text/html; charset=utf-8',
      });

      expect(result.text).toMatch(
        /Welcome to Support\s*\n+\s*First paragraph of the handbook\./,
      );
      expect(result.text).not.toMatch(/\n{3,}/);
      expect(result.text.startsWith('\n')).toBe(false);
      expect(result.text.endsWith('\n')).toBe(false);
    });

    it('falls back to the first h1 when <title> is missing', async () => {
      const html = '<html><body><h1>Only Heading</h1><p>Body</p></body></html>';
      const result = await extractText({
        buffer: Buffer.from(html, 'utf8'),
        mimeType: 'text/html',
      });
      expect(result.title).toBe('Only Heading');
    });
  });

  describe('plain text family', () => {
    const cases: { name: string; mimeType: string; content: string }[] = [
      { name: 'text/plain', mimeType: 'text/plain', content: 'plain body' },
      {
        name: 'text/markdown',
        mimeType: 'text/markdown',
        content: '# Heading\n\nSome markdown.',
      },
      {
        name: 'application/json',
        mimeType: 'application/json',
        content: '{"key":"value"}',
      },
    ];

    it.each(cases)('$name passes through as utf8', async ({ mimeType, content }) => {
      const result = await extractText({
        buffer: Buffer.from(content, 'utf8'),
        mimeType,
        filename: 'notes.txt',
      });
      expect(result.text).toBe(content);
      expect(result.title).toBe('notes');
    });
  });

  describe('unknown mime types', () => {
    it('accepts unknown mime type when content looks textual', async () => {
      const result = await extractText({
        buffer: Buffer.from('just some readable text content', 'utf8'),
        mimeType: 'application/x-unknown',
      });
      expect(result.text).toBe('just some readable text content');
    });

    it('throws UNSUPPORTED_MEDIA_TYPE for binary content', async () => {
      const binary = Buffer.alloc(1024);
      for (let i = 0; i < binary.length; i += 1) {
        binary[i] = i % 7 === 0 ? 0x00 : i % 251;
      }
      await expect(
        extractText({ buffer: binary, mimeType: 'application/octet-stream' }),
      ).rejects.toMatchObject({ code: 'UNSUPPORTED_MEDIA_TYPE' });
    });
  });
});
