import type { IncomingMessage, ServerResponse } from 'node:http';

import {
  studioActions,
  studioAllowance,
  type StudioAction,
} from '../types/studio.js';
import { isRecord } from './creatorContext.js';
import {
  createGenerateHooksResponse,
  createRewriteHookResponse,
} from './hookGeneration.js';
import { streamGenerateHooks, wantsHookStream } from './hookStream.js';
import {
  acceptMethod,
  getModelConfig,
  sendJson,
  withQuota,
  type ModelConfig,
} from './http.js';
import { createExpandHookResponse } from './scriptExpansion.js';
import { createStudioResponse } from './studio.js';

export type MeteredRoute = 'generate' | 'rewrite' | 'expand' | 'studio';

const isStudioAction = (value: unknown): value is StudioAction =>
  studioActions.includes(value as StudioAction);

/**
 * Every AI request goes through here, on Vercel and in `npm run dev`, so both
 * apply the same limits. Vercel throws on malformed JSON when the body is
 * read, which is why the body arrives as a function.
 */
export const handleMeteredRequest = async (
  route: MeteredRoute,
  request: IncomingMessage,
  response: ServerResponse,
  readBody: () => unknown,
  config: ModelConfig = getModelConfig(),
): Promise<void> => {
  if (!acceptMethod(request, response, ['POST'])) return;

  let body: unknown;
  try {
    body = await readBody();
  } catch {
    sendJson(response, 400, { error: 'Invalid JSON body.' });
    return;
  }

  if (route === 'studio') {
    const action = isRecord(body) ? body.action : undefined;
    if (!isStudioAction(action)) {
      sendJson(response, 400, { error: 'Unknown studio action.' });
      return;
    }
    await withQuota(
      studioAllowance[action],
      request,
      response,
      (reserveAttempt, { plan }) =>
        createStudioResponse(action, { ...config, reserveAttempt, body, plan }),
    );
    return;
  }

  await withQuota(route, request, response, (reserveAttempt, { plan }) => {
    const options = { ...config, reserveAttempt, body, plan };
    if (route === 'rewrite') return createRewriteHookResponse(options);
    if (route === 'expand') return createExpandHookResponse(options);
    return wantsHookStream(request.headers.accept)
      ? streamGenerateHooks(response, options)
      : createGenerateHooksResponse(options);
  });
};
