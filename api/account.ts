import type { VercelRequest, VercelResponse } from '@vercel/node';

import { handleAccountRequest } from '../src/server/account.js';
import { acceptMethod } from '../src/server/http.js';

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<void> {
  if (!acceptMethod(request, response, ['GET', 'POST'])) return;

  await handleAccountRequest(request, response, request.body as unknown);
}
