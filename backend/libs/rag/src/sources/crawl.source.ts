import { createHash } from 'node:crypto';

import * as cheerio from 'cheerio';
import robotsParser from 'robots-parser';

import type {
  IngestionSource,
  RawDocument,
} from './ingestion-source.interface';

/**
 * Minimal HTTP response shape returned by the injected fetcher.
 * The worker supplies a fetcher that wraps the SSRF-guarded HTTP client.
 */
export interface CrawlFetchResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export type CrawlFetcher = (url: string) => Promise<CrawlFetchResponse>;

export interface CrawlSourceConfig {
  rootUrl: string;
  /** Maximum link depth from the root page. Default 2. */
  maxDepth?: number;
  /** Maximum number of pages to ingest. Default 50. */
  maxPages?: number;
  /** `*`-wildcard patterns matched against URL pathnames; keep matches. */
  includePatterns?: string[];
  /** `*`-wildcard patterns matched against URL pathnames; drop matches. */
  excludePatterns?: string[];
}

export interface CrawlSourceDeps {
  fetcher: CrawlFetcher;
}

export interface CrawlPageError {
  url: string;
  error: string;
}

const DEFAULT_MAX_DEPTH = 2;
const DEFAULT_MAX_PAGES = 50;
const FETCH_DELAY_MS = 300;
const CRAWLER_USER_AGENT = 'ForgeCrawler';

type RobotsChecker = { isAllowed(url: string, ua?: string): boolean | undefined };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Strips the hash fragment and any trailing slash for dedupe-stable URLs. */
function normalizeUrl(url: URL): string {
  const clone = new URL(url.href);
  clone.hash = '';
  let href = clone.href;
  if (href.endsWith('/')) {
    href = href.slice(0, -1);
  }
  return href;
}

/** Compiles a simple `*`-wildcard pattern into an anchored regular expression. */
function wildcardToRegExp(pattern: string): RegExp {
  const escaped = pattern
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${escaped}$`);
}

function headerLookup(
  headers: Record<string, string>,
  name: string,
): string | undefined {
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return value;
    }
  }
  return undefined;
}

function isHtmlResponse(response: CrawlFetchResponse): boolean {
  const contentType = headerLookup(response.headers, 'content-type');
  if (contentType === undefined) {
    return true;
  }
  const normalized = contentType.toLowerCase();
  return normalized.includes('text/html') || normalized.includes('xhtml');
}

/** Breadth-first same-origin web crawler honoring robots.txt. */
export class CrawlSource implements IngestionSource {
  private readonly errors: CrawlPageError[] = [];

  private readonly includeMatchers: RegExp[];

  private readonly excludeMatchers: RegExp[];

  constructor(
    private readonly config: CrawlSourceConfig,
    private readonly deps: CrawlSourceDeps,
  ) {
    this.includeMatchers = (config.includePatterns ?? []).map(wildcardToRegExp);
    this.excludeMatchers = (config.excludePatterns ?? []).map(wildcardToRegExp);
  }

  getErrors(): CrawlPageError[] {
    return [...this.errors];
  }

  async fetch(): Promise<RawDocument[]> {
    this.errors.length = 0;

    const root = new URL(this.config.rootUrl);
    const maxDepth = this.config.maxDepth ?? DEFAULT_MAX_DEPTH;
    const maxPages = this.config.maxPages ?? DEFAULT_MAX_PAGES;
    const robots = await this.loadRobots(root);

    const documents: RawDocument[] = [];
    const visited = new Set<string>();
    const queue: { url: string; depth: number }[] = [];
    let fetchedAny = false;

    const rootNormalized = normalizeUrl(root);
    visited.add(rootNormalized);
    queue.push({ url: rootNormalized, depth: 0 });

    while (queue.length > 0 && documents.length < maxPages) {
      const { url, depth } = queue.shift() as { url: string; depth: number };

      if (robots && robots.isAllowed(url, CRAWLER_USER_AGENT) === false) {
        continue;
      }

      if (fetchedAny) {
        await sleep(FETCH_DELAY_MS);
      }
      fetchedAny = true;

      let response: CrawlFetchResponse;
      try {
        response = await this.deps.fetcher(url);
      } catch (error) {
        this.errors.push({
          url,
          error: error instanceof Error ? error.message : String(error),
        });
        continue;
      }

      if (response.status < 200 || response.status >= 300) {
        this.errors.push({ url, error: `HTTP ${response.status}` });
        continue;
      }
      if (!isHtmlResponse(response)) {
        continue;
      }

      documents.push(this.toRawDocument(url, response.body));

      if (depth >= maxDepth) {
        continue;
      }
      for (const link of this.extractLinks(url, root, response.body)) {
        if (!visited.has(link)) {
          visited.add(link);
          queue.push({ url: link, depth: depth + 1 });
        }
      }
    }

    return documents;
  }

  private async loadRobots(root: URL): Promise<RobotsChecker | null> {
    const robotsUrl = `${root.origin}/robots.txt`;
    try {
      const response = await this.deps.fetcher(robotsUrl);
      if (response.status < 200 || response.status >= 300) {
        return null;
      }
      return robotsParser(robotsUrl, response.body);
    } catch {
      return null;
    }
  }

  private matchesPatterns(pathname: string): boolean {
    if (this.excludeMatchers.some((matcher) => matcher.test(pathname))) {
      return false;
    }
    if (this.includeMatchers.length === 0) {
      return true;
    }
    return this.includeMatchers.some((matcher) => matcher.test(pathname));
  }

  private extractLinks(pageUrl: string, root: URL, html: string): string[] {
    const $ = cheerio.load(html);
    const links: string[] = [];
    const seen = new Set<string>();
    $('a[href]').each((_, element) => {
      const href = $(element).attr('href');
      if (!href) {
        return;
      }
      let resolved: URL;
      try {
        resolved = new URL(href, pageUrl);
      } catch {
        return;
      }
      if (resolved.origin !== root.origin) {
        return;
      }
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
        return;
      }
      if (!this.matchesPatterns(resolved.pathname)) {
        return;
      }
      const normalized = normalizeUrl(resolved);
      if (!seen.has(normalized)) {
        seen.add(normalized);
        links.push(normalized);
      }
    });
    return links;
  }

  private toRawDocument(url: string, body: string): RawDocument {
    const $ = cheerio.load(body);
    const titleTag = $('title').first().text().trim();
    const firstH1 = $('h1').first().text().trim();
    const title =
      titleTag.length > 0 ? titleTag : firstH1.length > 0 ? firstH1 : url;
    const content = Buffer.from(body, 'utf8');
    return {
      title,
      sourceUri: url,
      mimeType: 'text/html',
      content,
      contentHash: createHash('sha256').update(content).digest('hex'),
      sizeBytes: content.length,
    };
  }
}
