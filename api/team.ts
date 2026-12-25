import type { VercelRequest, VercelResponse } from '../src/types/vercel.js';

import { handleTeamRequest } from '../src/server/team.js';
import { acceptMethod } from '../src/server/http.js';

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<void> {
  if (!acceptMethod(request, response, ['GET', 'POST'])) return;

  await handleTeamRequest(request, response, request.body);
}
