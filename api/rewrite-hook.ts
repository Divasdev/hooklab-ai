import type { VercelRequest, VercelResponse } from '@vercel/node';

import {
  acceptMethod,
  getApiKeys,
  getGeminiModel,
  withQuota,
} from '../src/server/http.js';
import { createRewriteHookResponse } from '../src/server/hookGeneration.js';

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<void> {
  if (!acceptMethod(request, response, ['POST'])) return;

  await withQuota('rewrite', request, response, async (reserveAttempt) => {
    return createRewriteHookResponse({
      apiKeys: getApiKeys(),
      reserveAttempt,
      body: request.body as unknown,
      model: getGeminiModel(),
    });
  });
}
