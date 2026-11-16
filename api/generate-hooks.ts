import type { VercelRequest, VercelResponse } from '@vercel/node';

import { createGenerateHooksResponse } from '../src/server/hookGeneration.js';
import {
  streamGenerateHooks,
  wantsHookStream,
} from '../src/server/hookStream.js';
import {
  acceptMethod,
  getApiKeys,
  getGeminiModel,
  sendJson,
  withQuota,
} from '../src/server/http.js';

export const maxDuration = 60;

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<void> {
  if (!acceptMethod(request, response, ['POST'])) return;

  await withQuota('generate', request, response, async () => {
    const options = {
      apiKeys: getApiKeys(),
      body: request.body as unknown,
      model: getGeminiModel(),
    };

    if (wantsHookStream(request.headers.accept)) {
      return streamGenerateHooks(response, options);
    }

    const result = await createGenerateHooksResponse(options);
    sendJson(response, result.status, result.payload);
    return result.status;
  });
}
