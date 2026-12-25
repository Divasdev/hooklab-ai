import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import {
  researchLimits,
  type ReadPage,
  type ReadProof,
} from '../types/research.js';
import { isRecord } from './creatorContext.js';
import type { HandlerResult } from './hookGeneration.js';
import { acceptMethod, sendJson, withQuota } from './http.js';
import {
  internet,
  PageError,
  readPage,
  type Net,
  type ReadProblem,
} from './pageReader.js';

/**
 * Reading a page for a creator, and proof that it happened. Anyone can write
 * "HookLab read this" into their own notes, so the words count for nothing: the
 * server signs what it read, and looks at that signature before it says so.
 */

type Env = Record<string, string | undefined>;

const minSecret = 32;

/** The key for signing. What was read stays read after reading is switched off. */
const getSigningSecret = (env: Env = process.env): string | null => {
  const secret = env.RESEARCH_SIGNING_SECRET?.trim() ?? '';
  return secret.length >= minSecret ? secret : null;
};

/** The same key, or null when this site may not open pages. */
export const getReaderSecret = (env: Env = process.env): string | null =>
  env.RESEARCH_READER_ENABLED?.trim() === 'true' ? getSigningSecret(env) : null;

const sign = (
  secret: string,
  { url, text, readAt }: { url: string; text: string; readAt: string },
): string =>
  createHmac('sha256', secret)
    .update(
      JSON.stringify([
        'hooklab-page-1',
        url,
        readAt,
        createHash('sha256').update(text.normalize('NFC')).digest('hex'),
      ]),
    )
    .digest('base64url');

/** The database writes the same moment in another way ("+00:00"). */
const sameForm = (time: unknown): string | null =>
  typeof time === 'string' && Number.isFinite(Date.parse(time))
    ? new Date(time).toISOString()
    : null;

/** Whether this server read exactly this text at this address and time. */
export const isProven = (
  value: { url: string; text: string; read: ReadProof | null },
  secret: string | null = getSigningSecret(),
): boolean => {
  const readAt = sameForm(value.read?.readAt);
  if (!secret || !value.read || !readAt) return false;
  const wanted = Buffer.from(
    sign(secret, { url: value.url, text: value.text, readAt }),
  );
  const given = Buffer.from(value.read.proof);
  return wanted.length === given.length && timingSafeEqual(wanted, given);
};

const problems: Record<ReadProblem, string> = {
  address:
    "HookLab can't open that address. It has to be a public page that starts with https://.",
  unreachable:
    "That page didn't answer. Open it yourself and paste the part you need.",
  refused:
    "That page didn't let HookLab read it. Open it yourself and paste the part you need.",
  type: "That isn't a web page with text. Open it yourself and paste the part you need.",
  empty:
    'There was no text to read on that page. Open it yourself and paste the part you need.',
};

type ReadReply = { page: ReadPage } | { page: null; problem: string };

export const createReadResponse = async (
  address: unknown,
  {
    secret,
    net = internet,
    now = Date.now(),
  }: { secret: string; net?: Net; now?: number },
): Promise<HandlerResult<ReadReply>> => {
  try {
    const found = await readPage(address, { net });
    const readAt = new Date(now).toISOString();
    return {
      status: 200,
      payload: {
        page: { ...found, readAt, proof: sign(secret, { ...found, readAt }) },
      },
    };
  } catch (error) {
    const problem = error instanceof PageError ? error.problem : 'unreachable';
    const wasSent = !(error instanceof PageError) || error.wasSent;
    // Kind only: the address says what a creator is working on.
    console.warn(`[HookLab] A page could not be read: ${problem}.`);
    // Once another site was asked, it counts. Otherwise failing on purpose would
    // let anyone send requests from this server all day.
    return wasSent
      ? { status: 200, payload: { page: null, problem: problems[problem] } }
      : { status: 400, payload: { error: problems[problem] } };
  }
};

/** Which of these texts this server really read, in the same order. */
export const confirmReads = (value: unknown, secret: string | null) =>
  (Array.isArray(value) ? value : []).slice(0, researchLimits.confirm).map(
    (item) =>
      isRecord(item) &&
      typeof item.url === 'string' &&
      typeof item.text === 'string' &&
      item.text.length <= researchLimits.text &&
      typeof item.readAt === 'string' &&
      typeof item.proof === 'string' &&
      isProven(
        {
          url: item.url,
          text: item.text,
          read: { readAt: item.readAt, proof: item.proof },
        },
        secret,
      ),
  );

/**
 * GET says whether this site can read pages. POST `{ action: "read", url }` reads
 * one and counts as a question. POST `{ action: "confirm", sources }` says which
 * texts came from here; it asks nobody anything and is free.
 */
export const handleResearchRequest = async (
  request: IncomingMessage,
  response: ServerResponse,
  readBody: () => unknown,
): Promise<void> => {
  if (!acceptMethod(request, response, ['GET', 'POST'])) return;
  const secret = getReaderSecret();
  if (request.method === 'GET') {
    sendJson(response, 200, { canRead: secret !== null });
    return;
  }

  let body: unknown;
  try {
    body = await readBody();
  } catch {
    sendJson(response, 400, { error: 'Invalid JSON body.' });
    return;
  }
  const action = isRecord(body) ? body.action : undefined;
  if (isRecord(body) && action === 'confirm') {
    sendJson(response, 200, {
      read: confirmReads(body.sources, getSigningSecret()),
    });
    return;
  }
  if (!isRecord(body) || action !== 'read') {
    sendJson(response, 400, { error: 'Unknown research action.' });
    return;
  }
  if (!secret) {
    sendJson(response, 400, {
      error:
        "This site can't read pages by itself. Open the page and paste the part you need.",
    });
    return;
  }
  const { url } = body;
  await withQuota('ask', request, response, () =>
    createReadResponse(url, { secret }),
  );
};
