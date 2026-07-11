import { CrawlSource, type CrawlFetchResponse } from './crawl.source';

const ORIGIN = 'https://docs.example.test';

function htmlResponse(body: string): CrawlFetchResponse {
  return {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8' },
    body,
  };
}

function page(title: string, links: string[]): string {
  const anchors = links.map((href) => `<a href="${href}">${href}</a>`).join('');
  return `<html><head><title>${title}</title></head><body><h1>${title}</h1>${anchors}</body></html>`;
}

interface FakeSite {
  robots?: string;
  pages: Record<string, CrawlFetchResponse | (() => CrawlFetchResponse)>;
}

function makeFetcher(site: FakeSite): {
  fetcher: (url: string) => Promise<CrawlFetchResponse>;
  calls: string[];
} {
  const calls: string[] = [];
  const fetcher = async (url: string): Promise<CrawlFetchResponse> => {
    calls.push(url);
    if (url === `${ORIGIN}/robots.txt`) {
      if (site.robots === undefined) {
        throw new Error('robots fetch failed');
      }
      return {
        status: 200,
        headers: { 'content-type': 'text/plain' },
        body: site.robots,
      };
    }
    const entry = site.pages[url];
    if (!entry) {
      return { status: 404, headers: {}, body: 'not found' };
    }
    return typeof entry === 'function' ? entry() : entry;
  };
  return { fetcher, calls };
}

/**
 * Four-page graph:
 *   root -> /a, /b, /blocked (robots-disallowed), /err (throws),
 *           https://other.test/x (off-origin)
 *   /a   -> /b (already visited)
 */
function makeSite(): FakeSite {
  return {
    robots: 'User-agent: *\nDisallow: /blocked\n',
    pages: {
      [ORIGIN]: htmlResponse(
        page('Root', [
          '/a',
          '/b',
          '/blocked',
          '/err',
          'https://other.test/x',
        ]),
      ),
      [`${ORIGIN}/a`]: htmlResponse(page('Page A', ['/b'])),
      [`${ORIGIN}/b`]: htmlResponse(page('Page B', [])),
      [`${ORIGIN}/blocked`]: htmlResponse(page('Blocked', [])),
      [`${ORIGIN}/err`]: () => {
        throw new Error('connection reset');
      },
    },
  };
}

describe('CrawlSource', () => {
  jest.setTimeout(20000);

  it('crawls same-origin pages, skips robots-disallowed paths, and collects errors', async () => {
    const site = makeSite();
    const { fetcher, calls } = makeFetcher(site);
    const source = new CrawlSource({ rootUrl: `${ORIGIN}/` }, { fetcher });

    const docs = await source.fetch();
    const uris = docs.map((doc) => doc.sourceUri).sort();

    expect(uris).toEqual([ORIGIN, `${ORIGIN}/a`, `${ORIGIN}/b`]);
    expect(calls).not.toContain(`${ORIGIN}/blocked`);
    expect(calls.filter((url) => url === `${ORIGIN}/b`)).toHaveLength(1);
    expect(calls.some((url) => url.startsWith('https://other.test'))).toBe(false);

    const errors = source.getErrors();
    expect(errors).toEqual([
      { url: `${ORIGIN}/err`, error: 'connection reset' },
    ]);

    const rootDoc = docs.find((doc) => doc.sourceUri === ORIGIN);
    expect(rootDoc).toMatchObject({
      title: 'Root',
      mimeType: 'text/html',
    });
    expect(rootDoc?.contentHash).toMatch(/^[0-9a-f]{64}$/);
    expect(rootDoc?.sizeBytes).toBe(rootDoc?.content.length);
  });

  it('stops at maxPages', async () => {
    const site = makeSite();
    const { fetcher } = makeFetcher(site);
    const source = new CrawlSource(
      { rootUrl: `${ORIGIN}/`, maxPages: 2 },
      { fetcher },
    );

    const docs = await source.fetch();
    expect(docs).toHaveLength(2);
  });

  it('treats robots.txt fetch failure as allow-all', async () => {
    const site = makeSite();
    delete site.robots;
    const { fetcher } = makeFetcher(site);
    const source = new CrawlSource({ rootUrl: `${ORIGIN}/` }, { fetcher });

    const docs = await source.fetch();
    const uris = docs.map((doc) => doc.sourceUri);
    expect(uris).toContain(`${ORIGIN}/blocked`);
  });

  it('applies include and exclude wildcard patterns to discovered links', async () => {
    const site = makeSite();
    const { fetcher, calls } = makeFetcher(site);
    const source = new CrawlSource(
      { rootUrl: `${ORIGIN}/`, excludePatterns: ['/b*'] },
      { fetcher },
    );

    const docs = await source.fetch();
    const uris = docs.map((doc) => doc.sourceUri).sort();
    expect(uris).toEqual([ORIGIN, `${ORIGIN}/a`]);
    expect(calls).not.toContain(`${ORIGIN}/b`);
  });

  it('respects maxDepth', async () => {
    const site = makeSite();
    const { fetcher } = makeFetcher(site);
    const source = new CrawlSource(
      { rootUrl: `${ORIGIN}/`, maxDepth: 0 },
      { fetcher },
    );

    const docs = await source.fetch();
    expect(docs.map((doc) => doc.sourceUri)).toEqual([ORIGIN]);
  });
});
