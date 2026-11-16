import type { VercelRequest, VercelResponse } from '@vercel/node';

import {
  acceptMethod,
  getApiKeys,
  getGeminiModel,
  sendJson,
  withQuota,
} from '../src/server/http.js';
import { createExpandHookResponse } from '../src/server/scriptExpansion.js';

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<void> {
  if (!acceptMethod(request, response, ['POST'])) return;

  await withQuota('expand', request, response, async () => {
    const result = await createExpandHookResponse({
      apiKeys: getApiKeys(),
      body: request.body as unknown,
      model: getGeminiModel(),
    });

    sendJson(response, result.status, result.payload);
    return result.status;
  });
}
