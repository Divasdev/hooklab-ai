import dns from 'node:dns/promises';
import type { IncomingHttpHeaders, IncomingMessage } from 'node:http';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';
import type { Readable } from 'node:stream';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';

import { researchLimits } from '../types/research.js';
import { cutText, readHtml, readPlainText, type PageText } from './pageText.js';

/**
 * Fetches one public web page that a creator named. The address comes from
 * outside, so this must never reach anything inside: only https on its usual
 * port, only names (no bare numbers), and only when every address behind the
 * name is public. The connection then goes to exactly the address that was
 * checked, so a name can't change its mind in between. Every redirect goes
 * through all of this again. No cookies, no sign-in, nothing about the creator.
 */

export type ReadProblem =
  /** Not an address this may open. Says nothing about why, on purpose. */
  | 'address'
  | 'unreachable'
  /** The site answered, and the answer was no. */
  | 'refused'
  | 'type'
  | 'empty';

export class PageError extends Error {
  constructor(
    readonly problem: ReadProblem,
    /** True once anything was asked of the other site. */
    readonly wasSent: boolean,
  ) {
    super(problem);
    this.name = 'PageError';
  }
}

export const readerLimits = {
  /** For everything together: looking up the name, redirects and the page. */
  timeMs: 10_000,
  /** Counted after unpacking, so a small file can't become a huge one. */
  bytes: 1_500_000,
  redirects: 4,
  /** Less than this is a cookie wall or a page that needs JavaScript. */
  minText: 80,
} as const;

// --- Which addresses are public ---------------------------------------------------

const closed = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  // Also where cloud providers answer questions about the machine itself.
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
  // Azure's internal service, on an address that looks public.
  ['168.63.129.16', 32],
] as const) {
  closed.addSubnet(network, prefix, 'ipv4');
}
/** The only part of IPv6 that is handed out for public use… */
const open6 = new BlockList();
open6.addSubnet('2000::', 3, 'ipv6');
/** …except for these, some of which carry an IPv4 address inside. */
const closed6 = new BlockList();
for (const [network, prefix] of [
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['3fff::', 20],
] as const) {
  closed6.addSubnet(network, prefix, 'ipv6');
}

export const isPublicAddress = (address: string): boolean => {
  const family = isIP(address);
  if (family === 4) return !closed.check(address, 'ipv4');
  return (
    family === 6 &&
    // A zone ("%eth0") only exists for local addresses.
    !address.includes('%') &&
    open6.check(address, 'ipv6') &&
    !closed6.check(address, 'ipv6')
  );
};

const localNames =
  /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|private|arpa|onion|test|invalid|example)$/;

/** The address when it may be tried at all, or null. */
export const readableUrl = (value: unknown): URL | null => {
  if (typeof value !== 'string' || value.length > researchLimits.url) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (
    url.protocol !== 'https:' ||
    url.port !== '' ||
    url.username !== '' ||
    url.password !== '' ||
    // "https://2130706433/" has become "127.0.0.1" by now.
    isIP(host.replace(/^\[|\]$/g, '')) !== 0 ||
    !host.includes('.') ||
    localNames.test(host)
  ) {
    return null;
  }
  url.hash = '';
  return url;
};

// --- Asking for a page ------------------------------------------------------------

export interface PageAnswer {
  status: number;
  headers: IncomingHttpHeaders;
  body: AsyncIterable<Uint8Array>;
  /** Stops the transfer. Called in every case. */
  close: () => void;
}

/** The two things that touch the network. Tests bring their own. */
export interface Net {
  /** Every address behind a name. */
  resolve: (host: string) => Promise<string[]>;
  /** One GET request, sent to exactly this address. */
  get: (url: URL, address: string, signal: AbortSignal) => Promise<PageAnswer>;
}

const headers = (env: NodeJS.ProcessEnv): Record<string, string> => ({
  Accept: 'text/html,application/xhtml+xml,text/plain;q=0.8',
  'Accept-Encoding': 'gzip, br, deflate',
  'Accept-Language': 'en,hi;q=0.8,*;q=0.5',
  'User-Agent':
    env.RESEARCH_USER_AGENT?.trim() ||
    'PageReader/1.0 (reads one page when a person asks for it)',
});

const unpack = (response: IncomingMessage): Readable => {
  const encoding = response.headers['content-encoding']?.trim().toLowerCase();
  if (!encoding || encoding === 'identity') return response;
  const stream =
    encoding === 'gzip' || encoding === 'x-gzip'
      ? createGunzip()
      : encoding === 'br'
        ? createBrotliDecompress()
        : encoding === 'deflate'
          ? createInflate()
          : null;
  if (!stream) throw new PageError('type', true);
  response.on('error', (error) => stream.destroy(error));
  return response.pipe(stream);
};

/** `connection` is for tests: another port and a certificate of their own. */
export const requestPage = (
  url: URL,
  address: string,
  signal: AbortSignal,
  connection: { port?: number; ca?: string } = {},
): Promise<PageAnswer> =>
  new Promise((resolve, reject) => {
    const family = isIP(address);
    const request = https.request(
      url,
      {
        ...connection,
        method: 'GET',
        headers: headers(process.env),
        signal,
        agent: false,
        // The name is not looked up again: this is the address that was checked.
        // The certificate still has to belong to the name.
        lookup: (_host, options, done) => {
          if (options.all) done(null, [{ address, family }]);
          else done(null, address, family);
        },
      },
      (response) => {
        try {
          resolve({
            status: response.statusCode ?? 0,
            headers: response.headers,
            body: unpack(response),
            close: () => request.destroy(),
          });
        } catch (error) {
          request.destroy();
          reject(error instanceof Error ? error : new Error('unpack'));
        }
      },
    );
    request.on('error', reject);
    request.end();
  });

export const internet: Net = {
  resolve: async (host) =>
    (await dns.lookup(host, { all: true })).map(({ address }) => address),
  get: (url, address, signal) => requestPage(url, address, signal),
};

const readBody = async ({
  body,
}: PageAnswer): Promise<{ bytes: Uint8Array; isCut: boolean }> => {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of body) {
    const room = readerLimits.bytes - size;
    if (chunk.length > room) {
      chunks.push(chunk.subarray(0, room));
      return { bytes: Buffer.concat(chunks), isCut: true };
    }
    chunks.push(chunk);
    size += chunk.length;
  }
  return { bytes: Buffer.concat(chunks), isCut: false };
};

const decodeBytes = (bytes: Uint8Array, type: string): string => {
  const named =
    /charset\s*=\s*["']?([\w-]+)/i.exec(type)?.[1] ??
    /<meta[^>]{0,200}?charset\s*=\s*["']?([\w-]+)/i.exec(
      Buffer.from(bytes.subarray(0, 4096)).toString('latin1'),
    )?.[1];
  try {
    return new TextDecoder(named ?? 'utf-8').decode(bytes);
  } catch {
    // A character set nobody knows. Most pages that claim one are UTF-8.
    return new TextDecoder('utf-8').decode(bytes);
  }
};

export interface FoundPage extends PageText {
  /** Where the text was in the end. */
  url: string;
  isCut: boolean;
}

export const readPage = async (
  address: unknown,
  { net = internet, timeMs = readerLimits.timeMs } = {},
): Promise<FoundPage> => {
  const first = readableUrl(address);
  if (!first) throw new PageError('address', false);
  let url = first;
  let wasSent = false;
  const signal = AbortSignal.timeout(timeMs);
  // Nothing may take longer, also not a name server that never answers.
  const timeUp = new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => reject(new Error('too slow')));
  });
  timeUp.catch(() => undefined);
  const inTime = <T>(work: Promise<T>): Promise<T> =>
    Promise.race([work, timeUp]);

  try {
    for (let hop = 0; hop <= readerLimits.redirects; hop += 1) {
      const addresses = await inTime(net.resolve(url.hostname)).catch(() => []);
      // One private address among public ones is a trick, not a mistake.
      if (addresses.length === 0 || !addresses.every(isPublicAddress)) {
        throw new PageError('address', wasSent);
      }
      const target =
        addresses.find((found) => isIP(found) === 4) ?? addresses[0];
      wasSent = true;
      const answer = await inTime(net.get(url, target, signal));
      try {
        if ([301, 302, 303, 307, 308].includes(answer.status)) {
          const next = readableUrl(
            URL.canParse(answer.headers.location ?? '', url.href)
              ? new URL(answer.headers.location ?? '', url.href).href
              : null,
          );
          if (!next) throw new PageError('address', true);
          url = next;
          continue;
        }
        if (answer.status !== 200) throw new PageError('refused', true);
        const type = answer.headers['content-type'] ?? '';
        const kind = type.split(';')[0].trim().toLowerCase();
        const isHtml = kind === 'text/html' || kind === 'application/xhtml+xml';
        if (!isHtml && kind !== 'text/plain') {
          throw new PageError('type', true);
        }
        const body = await inTime(readBody(answer));
        const content = decodeBytes(body.bytes, type);
        const page = isHtml ? readHtml(content) : readPlainText(content);
        if (page.text.length < readerLimits.minText) {
          throw new PageError('empty', true);
        }
        const { text, isCut } = cutText(page.text, researchLimits.text);
        return { ...page, text, url: url.href, isCut: isCut || body.isCut };
      } finally {
        answer.close();
      }
    }
    // It keeps sending us on.
    throw new PageError('refused', true);
  } catch (error) {
    if (error instanceof PageError) throw error;
    throw new PageError('unreachable', wasSent);
  }
};
