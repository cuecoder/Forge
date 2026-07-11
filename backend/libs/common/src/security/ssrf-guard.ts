import { promises as dns } from 'node:dns';
import { isIP, type LookupFunction } from 'node:net';
import { Agent, request, type Dispatcher } from 'undici';

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

function isPrivateIpv4(ip: string): boolean {
  const octets = ip.split('.').map(Number);
  if (
    octets.length !== 4 ||
    octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)
  ) {
    return true;
  }
  const [a, b, c] = octets;
  if (a === 0) return true; // 0.0.0.0/8 "this network"
  if (a === 10) return true; // 10.0.0.0/8 private
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 IETF protocol
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  return false;
}

/** Expands an IPv6 address into its eight 16-bit groups. */
function ipv6ToGroups(address: string): number[] | null {
  let addr = address;
  const dottedQuad = addr.match(/(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (dottedQuad) {
    const octets = dottedQuad[1].split('.').map(Number);
    if (octets.some((octet) => !Number.isInteger(octet) || octet > 255)) {
      return null;
    }
    const high = ((octets[0] << 8) | octets[1]).toString(16);
    const low = ((octets[2] << 8) | octets[3]).toString(16);
    addr = `${addr.slice(0, addr.length - dottedQuad[1].length)}${high}:${low}`;
  }
  const halves = addr.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail =
    halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  let groups: string[];
  if (halves.length === 2) {
    const fill = 8 - head.length - tail.length;
    if (fill < 1) return null;
    groups = [...head, ...(Array(fill).fill('0') as string[]), ...tail];
  } else {
    groups = head;
  }
  if (groups.length !== 8) return null;
  const values = groups.map((group) => {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return NaN;
    return parseInt(group, 16);
  });
  if (values.some((value) => Number.isNaN(value))) return null;
  return values;
}

function isPrivateIpv6(address: string): boolean {
  const groups = ipv6ToGroups(address);
  if (!groups) return true; // unparseable → fail closed
  const [g0, g1, g2, g3, g4, g5, g6, g7] = groups;
  const leadingZero =
    g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0;
  // :: (unspecified) and ::1 (loopback)
  if (leadingZero && g5 === 0 && g6 === 0 && (g7 === 0 || g7 === 1)) {
    return true;
  }
  // ::ffff:x.x.x.x IPv4-mapped — re-check as IPv4
  if (leadingZero && g5 === 0xffff) {
    const mapped = `${g6 >> 8}.${g6 & 0xff}.${g7 >> 8}.${g7 & 0xff}`;
    return isPrivateIpv4(mapped);
  }
  if ((g0 & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((g0 & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  return false;
}

/**
 * Returns true when the IP belongs to a loopback, private, link-local,
 * CGNAT, benchmarking, or otherwise non-publicly-routable range. Unparseable
 * input is treated as private (fail closed).
 */
export function isPrivateAddress(ip: string): boolean {
  const withoutZone = ip.split('%')[0].toLowerCase();
  const version = isIP(withoutZone);
  if (version === 4) return isPrivateIpv4(withoutZone);
  if (version === 6) return isPrivateIpv6(withoutZone);
  return true;
}

function isAllowlisted(hostname: string, allowlist: string[]): boolean {
  const host = hostname.toLowerCase();
  return allowlist.some((entry) => {
    const allowed = entry.trim().toLowerCase();
    if (!allowed) return false;
    return host === allowed || host.endsWith(`.${allowed}`);
  });
}

/**
 * Validates that a URL is http(s) and that its host resolves exclusively to
 * publicly routable addresses. Allowlisted hostnames (exact or subdomain
 * match) skip IP validation and return an empty address list.
 */
export async function assertPublicHttpUrl(
  rawUrl: string,
  allowlist?: string[],
): Promise<{ url: URL; addresses: string[] }> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid URL: ${rawUrl}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(
      `Unsupported protocol "${url.protocol}" — only http and https are allowed`,
    );
  }

  const hostname = url.hostname.replace(/^\[/, '').replace(/\]$/, '');

  if (allowlist && allowlist.length > 0 && isAllowlisted(hostname, allowlist)) {
    return { url, addresses: [] };
  }

  if (isIP(hostname) !== 0) {
    if (isPrivateAddress(hostname)) {
      throw new Error(`Address ${hostname} is not publicly routable`);
    }
    return { url, addresses: [hostname] };
  }

  let results: Array<{ address: string; family: number }>;
  try {
    results = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error(`DNS lookup failed for host ${hostname}`);
  }
  if (results.length === 0) {
    throw new Error(`DNS lookup returned no addresses for host ${hostname}`);
  }
  for (const result of results) {
    if (isPrivateAddress(result.address)) {
      throw new Error(
        `Host ${hostname} resolves to a non-public address — refusing to connect`,
      );
    }
  }
  return { url, addresses: results.map((result) => result.address) };
}

/**
 * Builds a lookup function that only ever resolves to the pre-validated
 * addresses, preventing DNS rebinding between validation and connection.
 */
function pinnedLookup(addresses: string[]): LookupFunction {
  return (_hostname, options, callback) => {
    const resolved = addresses.map((address) => ({
      address,
      family: isIP(address) === 6 ? 6 : 4,
    }));
    if (options.all) {
      callback(null, resolved);
    } else {
      callback(null, resolved[0].address, resolved[0].family);
    }
  };
}

export interface GuardedFetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}

export interface GuardedFetchOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  allowlist?: string[];
}

export interface GuardedFetchResult {
  status: number;
  headers: Record<string, string>;
  body: string;
  truncated: boolean;
}

function normalizeHeaders(
  headers: Record<string, string | string[] | undefined>,
): Record<string, string> {
  const normalized: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (value === undefined) continue;
    normalized[name] = Array.isArray(value) ? value.join(', ') : value;
  }
  return normalized;
}

async function readBodyLimited(
  body: Dispatcher.ResponseData['body'],
  maxBytes: number,
): Promise<{ text: string; truncated: boolean }> {
  const chunks: Buffer[] = [];
  let received = 0;
  let truncated = false;
  for await (const chunk of body) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    if (received + buf.length > maxBytes) {
      chunks.push(buf.subarray(0, maxBytes - received));
      received = maxBytes;
      truncated = true;
      body.destroy();
      break;
    }
    chunks.push(buf);
    received += buf.length;
  }
  return { text: Buffer.concat(chunks).toString('utf8'), truncated };
}

/**
 * SSRF-guarded HTTP fetch. Every hop (including redirects) is re-validated
 * against private address ranges, and connections are pinned to the
 * addresses observed during validation.
 */
export async function guardedFetch(
  rawUrl: string,
  init: GuardedFetchInit = {},
  opts: GuardedFetchOptions = {},
): Promise<GuardedFetchResult> {
  const timeoutMs = opts.timeoutMs ?? 10000;
  const maxBytes = opts.maxBytes ?? 262144;
  const maxRedirects = opts.maxRedirects ?? 3;

  let currentUrl = rawUrl;
  let method = (init.method ?? 'GET').toUpperCase();
  let body: string | undefined = init.body;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const { url, addresses } = await assertPublicHttpUrl(
      currentUrl,
      opts.allowlist,
    );
    const agent = new Agent({
      connect:
        addresses.length > 0 ? { lookup: pinnedLookup(addresses) } : {},
    });
    try {
      const response = await request(url, {
        method: method as Dispatcher.HttpMethod,
        headers: init.headers,
        body,
        dispatcher: agent,
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (REDIRECT_STATUSES.has(response.statusCode)) {
        const location = response.headers.location;
        const locationValue = Array.isArray(location)
          ? location[0]
          : location;
        await response.body.dump().catch(() => undefined);
        if (!locationValue) {
          throw new Error(
            `Redirect response (${response.statusCode}) missing Location header`,
          );
        }
        if (hop === maxRedirects) {
          throw new Error(`Too many redirects (max ${maxRedirects})`);
        }
        currentUrl = new URL(locationValue, url).toString();
        if (response.statusCode === 303) {
          method = 'GET';
          body = undefined;
        }
        continue;
      }

      const { text, truncated } = await readBodyLimited(
        response.body,
        maxBytes,
      );
      return {
        status: response.statusCode,
        headers: normalizeHeaders(response.headers),
        body: text,
        truncated,
      };
    } finally {
      await agent.destroy().catch(() => undefined);
    }
  }

  throw new Error(`Too many redirects (max ${maxRedirects})`);
}
