import type { VercelRequest, VercelResponse } from '../src/types/vercel.js';

import { handleMeteredRequest } from '../src/server/routes.js';

export const maxDuration = 60;

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<void> {
  await handleMeteredRequest('generate', request, response, () => request.body);
}
