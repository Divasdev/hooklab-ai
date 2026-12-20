import type { VercelRequest, VercelResponse } from '@vercel/node';

import {
  acceptMethod,
  getApiKeys,
  getGeminiModel,
  withQuota,
} from '../src/server/http.js';
import { createExpandHookResponse } from '../src/server/scriptExpansion.js';

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<void> {
  if (!acceptMethod(request, response, ['POST'])) return;

  await withQuota('expand', request, response, async (reserveAttempt) => {
    return createExpandHookResponse({
      apiKeys: getApiKeys(),
      reserveAttempt,
      body: request.body as unknown,
      model: getGeminiModel(),
    });
  });
}
