import type { VercelRequest, VercelResponse } from '../src/types/vercel.js';

import { handleHealthRequest } from '../src/server/health.js';

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<void> {
  await handleHealthRequest(request, response);
}
