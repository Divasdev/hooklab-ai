import type { IncomingMessage, ServerResponse } from 'node:http';

import { getModelConfig } from './http.js';
import { getUpstashConfig, upstashPipeline } from './limits.js';

/**
 * For an uptime monitor: 200 when visitors can generate, 503 when a missing AI
 * key or an unreachable Redis would turn them away. It never calls the AI.
 */
export const handleHealthRequest = async (
  _request: IncomingMessage,
  response: ServerResponse,
  env: Record<string, string | undefined> = process.env,
): Promise<void> => {
  const redis = getUpstashConfig(env);
  const ai = getModelConfig(env).apiKeys.length > 0;
  const limits = redis
    ? await upstashPipeline(redis, [['PING']]).then(
        () => true,
        () => false,
      )
    : env.VERCEL_ENV !== 'production';
  const ok = ai && limits;

  response.statusCode = ok ? 200 : 503;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  // Shared for 30 seconds so checking often doesn't use up the Redis quota.
  response.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30');
  response.end(JSON.stringify({ ok, ai, limits }));
};
