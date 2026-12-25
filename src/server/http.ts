import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import type { MeteredAction } from '../types/plans.js';
import { defaultClaudeModel, isClaudeModel } from './claude.js';
import {
  defaultGeminiModel,
  quotaUnavailableMessage,
} from './hookGeneration.js';
import { identify } from './identity.js';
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

export interface ModelConfig {
  apiKeys: string[];
  model: string;
}

/**
 * Gemini unless AI_PROVIDER=claude and a Claude key are both set, so a half
 * finished switch keeps the site running on the provider that works.
 */
export const getModelConfig = (env: Env = process.env): ModelConfig => {
  const claudeKey = env.ANTHROPIC_API_KEY?.trim();
  if (env.AI_PROVIDER?.trim().toLowerCase() === 'claude' && claudeKey) {
    const model = env.CLAUDE_MODEL?.trim() ?? '';
    return {
      apiKeys: [claudeKey],
      model: isClaudeModel(model) ? model : defaultClaudeModel,
    };
  }
  return { apiKeys: getApiKeys(env), model: getGeminiModel(env) };
};

const firstHeader = (value: string | string[] | undefined): string =>
  (Array.isArray(value) ? value[0] : value)?.split(',')[0]?.trim() ?? '';

export const getRequestIp = (request: IncomingMessage): string =>
  firstHeader(request.headers['x-forwarded-for']) ||
  request.socket?.remoteAddress ||
  'unknown';

export const licenseHeader = 'x-hooklab-license';
export const usageHeader = 'X-HookLab-Usage';

export const browserCookie = 'hl_id';
const oneYearSeconds = 31_536_000;

const readBrowserId = (request: IncomingMessage): string | undefined =>
  new RegExp(`(?:^|;\\s*)${browserCookie}=([a-f0-9]{32})(?:;|$)`).exec(
    request.headers.cookie ?? '',
  )?.[1];

/**
 * Gives a new browser its random id. This request still counts against the
 * connection: a client that ignores cookies must not get a fresh allowance
 * each time.
 */
export const rememberBrowser = (
  request: IncomingMessage,
  response: ServerResponse,
): void => {
  if (readBrowserId(request)) return;
  const secure =
    firstHeader(request.headers['x-forwarded-proto']) === 'https'
      ? '; Secure'
      : '';
  response.setHeader(
    'Set-Cookie',
    `${browserCookie}=${randomBytes(16).toString('hex')}; Path=/; Max-Age=${oneYearSeconds}; HttpOnly; SameSite=Lax${secure}`,
  );
};

export const getVisitor = (
  request: IncomingMessage,
  env: Env = process.env,
): Visitor =>
  resolveVisitor(
    {
      ip: getRequestIp(request),
      licenseKey: firstHeader(request.headers[licenseHeader]) || undefined,
      browserId: readBrowserId(request),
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

export const sessionEnded = (response: ServerResponse): void =>
  sendJson(response, 401, {
    error: 'Your session ended. Sign in again to continue.',
    code: 'session',
  });

/** Settle the reservation before ending the HTTP response. A serverless
 * instance may be frozen as soon as the last byte is sent. */
export const withQuota = async (
  action: MeteredAction,
  request: IncomingMessage,
  response: ServerResponse,
  run: (
    reserveAttempt: () => Promise<boolean>,
    visitor: Visitor,
  ) => Promise<{ status: number; payload: unknown; streamed?: boolean }>,
): Promise<void> => {
  const identity = await identify(getVisitor(request), request);
  rememberBrowser(request, response);
  if (!identity) return sessionEnded(response);
  const { visitor } = identity;
  const reservation = await reserve(action, visitor).catch(() => null);
  if (!reservation) return quotaUnavailable(response);

  if (!reservation.ok) {
    // Someone may have paid for more than we can see right now.
    const isAboutPlan = ['pro_only', 'daily_limit'].includes(reservation.code);
    if (identity.unsure && isAboutPlan) return quotaUnavailable(response);
    sendJson(response, reservation.code === 'pro_only' ? 403 : 429, {
      error: reservation.message,
      code: reservation.code,
      ...(reservation.usage ? { usage: reservation.usage } : {}),
    });
    return;
  }

  response.setHeader(usageHeader, JSON.stringify(reservation.usage));

  let result: Awaited<ReturnType<typeof run>> | undefined;
  try {
    result = await run(reservation.reserveAttempt, visitor);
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
