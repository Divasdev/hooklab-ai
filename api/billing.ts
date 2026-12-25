import type { VercelRequest, VercelResponse } from '../src/types/vercel.js';

import { handleBillingRequest } from '../src/server/billing/routes.js';
import { acceptMethod } from '../src/server/http.js';

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<void> {
  if (!acceptMethod(request, response, ['GET', 'POST'])) return;

  await handleBillingRequest(request, response, request.body);
}
