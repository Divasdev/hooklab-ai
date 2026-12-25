/**
 * Web pages that exist only on this computer, for tests of reading a page. The
 * site still looks a name up, checks every address behind it and sends its real
 * request; this answers in place of the internet. Any other name is unknown, so
 * a test can't reach a real site.
 */
import dns from 'node:dns/promises';
import { EventEmitter } from 'node:events';
import https from 'node:https';
import { Readable } from 'node:stream';

/** `pages` maps an address to `{ status, headers, body, at }`; `at` is an IP. */
export const startSamplePages = (pages) => {
  const { lookup } = dns;
  const { request } = https;
  const asked = [];
  const pageAt = (url) => pages[url.href];
  dns.lookup = async (host) => {
    const page = Object.entries(pages).find(
      ([address]) => new URL(address).hostname === host,
    )?.[1];
    if (!page) throw new Error('ENOTFOUND');
    return [{ address: page.at ?? '93.184.216.34', family: 4 }];
  };
  https.request = (url, _options, onResponse) => {
    const sent = Object.assign(new EventEmitter(), {
      destroy: () => {},
      end: () => {
        asked.push(url.href);
        const page = pageAt(url);
        if (!page) {
          sent.emit('error', new Error('ECONNREFUSED'));
          return;
        }
        setTimeout(
          () =>
            onResponse(
              Object.assign(Readable.from([Buffer.from(page.body ?? '')]), {
                statusCode: page.status ?? 200,
                headers: {
                  'content-type': 'text/html; charset=utf-8',
                  ...page.headers,
                },
              }),
            ),
          page.delay ?? 0,
        );
      },
    });
    return sent;
  };
  return {
    /** Addresses that were really requested. */
    asked,
    stop: () => {
      dns.lookup = lookup;
      https.request = request;
    },
  };
};
