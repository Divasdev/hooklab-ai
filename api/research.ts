import type { VercelRequest, VercelResponse } from '../src/types/vercel.js';

import { handleResearchRequest } from '../src/server/research.js';

export const maxDuration = 20;

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<void> {
  await handleResearchRequest(request, response, () => request.body);
}
