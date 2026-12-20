import type { IncomingMessage, ServerResponse } from 'node:http';

import type { MeteredAction } from '../types/plans.js';
import {
  defaultGeminiModel,
  quotaUnavailableMessage,
} from './hookGeneration.js';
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

export const quotaUnavailable = (response: ServerResponse): void => {
  console.warn('[HookLab] Shared usage counters unavailable.');
  response.setHeader('Retry-After', '30');
  sendJson(response, 503, {
    error: quotaUnavailableMessage,
  });
};

/** Settle the reservation before ending the HTTP response. A serverless
 * instance may be frozen as soon as the last byte is sent. */
export const withQuota = async (
  action: MeteredAction,
  request: IncomingMessage,
  response: ServerResponse,
  run: (
    reserveAttempt: () => Promise<boolean>,
  ) => Promise<{ status: number; payload: unknown; streamed?: boolean }>,
): Promise<void> => {
  const reservation = await reserve(action, getVisitor(request)).catch(
    () => null,
  );
  if (!reservation) return quotaUnavailable(response);

  if (!reservation.ok) {
    sendJson(response, 429, {
      error: reservation.message,
      code: reservation.code,
      ...(reservation.usage ? { usage: reservation.usage } : {}),
    });
    return;
  }

  response.setHeader(usageHeader, JSON.stringify(reservation.usage));

  let result: Awaited<ReturnType<typeof run>> | undefined;
  try {
    result = await run(reservation.reserveAttempt);
  } finally {
    await reservation.release(result?.status ?? 500).catch(() => {
      // A lost reply could mean the refund succeeded. Never retry a decrement.
      console.warn('[HookLab] Could not confirm quota refund.');
    });
  }

  if (!response.headersSent) {
    if (result.status >= 400) response.removeHeader(usageHeader);
    if (result.status === 503) response.setHeader('Retry-After', '30');
  }
  if (result.streamed) {
    response.end(
      JSON.stringify({
        type: 'result',
        status: result.status,
        payload: result.payload,
      }) + '\n',
    );
  } else {
    sendJson(response, result.status, result.payload);
  }
};
