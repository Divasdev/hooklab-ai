import type { IncomingMessage, ServerResponse } from 'node:http';

import type { MeteredAction } from '../types/plans.js';
import { defaultGeminiModel } from './hookGeneration.js';
import { reserve, resolveVisitor, type Visitor } from './limits.js';

type Env = Record<string, string | undefined>;

/** Shared by the Vercel functions and the local Vite API. */
export const getApiKeys = (env: Env = process.env): string[] =>
  Array.from(
    new Set(
      [
        env.GEMINI_API_KEY,
        env.GEMINI_API_KEY_1,
        env.GEMINI_API_KEY_2,
        env.GEMINI_API_KEY_3,
        env.GEMINI_API_KEY_4,
        env.GEMINI_API_KEY_5,
      ]
        .map((key) => key?.trim())
        .filter(
          (key): key is string => typeof key === 'string' && key.length > 0,
        ),
    ),
  );

export const getGeminiModel = (env: Env = process.env): string =>
  env.GEMINI_MODEL?.trim() || defaultGeminiModel;

const firstHeader = (value: string | string[] | undefined): string =>
  (Array.isArray(value) ? value[0] : value)?.split(',')[0]?.trim() ?? '';

export const getRequestIp = (request: IncomingMessage): string =>
  firstHeader(request.headers['x-forwarded-for']) ||
  request.socket?.remoteAddress ||
  'unknown';

export const licenseHeader = 'x-hooklab-license';
export const usageHeader = 'X-HookLab-Usage';

export const getVisitor = (
  request: IncomingMessage,
  env: Env = process.env,
): Visitor =>
  resolveVisitor(
    {
      ip: getRequestIp(request),
      licenseKey: firstHeader(request.headers[licenseHeader]) || undefined,
    },
    env,
  );

/**
 * The API is for this site's own pages. A browser on another website sends its
 * own Origin, which is refused; requests without an Origin (same-origin GETs,
 * server-side tools) fall through to the per-visitor limits.
 */
export const isAllowedOrigin = (request: IncomingMessage): boolean => {
  const origin = firstHeader(request.headers.origin);
  if (!origin) return true;

  try {
    const host =
      firstHeader(request.headers['x-forwarded-host']) ||
      firstHeader(request.headers.host);
    return new URL(origin).host === host;
  } catch {
    return false;
  }
};

export const sendJson = (
  response: ServerResponse,
  status: number,
  payload: unknown,
): void => {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.end(JSON.stringify(payload));
};

/** Answers preflight and wrong-method requests; true means "carry on". */
export const acceptMethod = (
  request: IncomingMessage,
  response: ServerResponse,
  methods: readonly string[],
): boolean => {
  if (request.method === 'OPTIONS') {
    response.statusCode = 204;
    response.setHeader('Allow', methods.join(', '));
    response.end();
    return false;
  }

  if (!request.method || !methods.includes(request.method)) {
    response.setHeader('Allow', methods.join(', '));
    sendJson(response, 405, { error: 'Method not allowed.' });
    return false;
  }

  if (!isAllowedOrigin(request)) {
    sendJson(response, 403, {
      error: 'This API only serves the HookLab.AI website.',
    });
    return false;
  }

  return true;
};

/**
 * Reserves one unit of the visitor's allowance, runs the request, and refunds
 * the unit when the request fails. `respond` writes the response itself and
 * returns the status it sent.
 */
export const withQuota = async (
  action: MeteredAction,
  request: IncomingMessage,
  response: ServerResponse,
  respond: () => Promise<number>,
): Promise<void> => {
  const reservation = await reserve(action, getVisitor(request));

  if (!reservation.ok) {
    sendJson(response, 429, {
      error: reservation.message,
      code: reservation.code,
      ...(reservation.usage ? { usage: reservation.usage } : {}),
    });
    return;
  }

  response.setHeader(usageHeader, JSON.stringify(reservation.usage));

  let status = 500;
  try {
    status = await respond();
  } finally {
    await reservation.release(status);
  }
};
