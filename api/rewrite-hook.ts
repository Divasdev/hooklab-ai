import type { VercelRequest, VercelResponse } from '@vercel/node';

import {
  acceptMethod,
  getApiKeys,
  getGeminiModel,
  sendJson,
  withQuota,
} from '../src/server/http.js';
import { createRewriteHookResponse } from '../src/server/hookGeneration.js';

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<void> {
  if (!acceptMethod(request, response, ['POST'])) return;

  await withQuota('rewrite', request, response, async () => {
    const result = await createRewriteHookResponse({
      apiKeys: getApiKeys(),
      body: request.body as unknown,
      model: getGeminiModel(),
    });

    sendJson(response, result.status, result.payload);
    return result.status;
  });
}
