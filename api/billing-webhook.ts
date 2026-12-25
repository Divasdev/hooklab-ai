import { receiveWebhook } from '../src/server/billing/routes.js';

/**
 * Called by the payment provider, not by the site. Written with the web standard
 * request because a signature covers the exact bytes, and Vercel's `body` helper
 * only gives the parsed version.
 * https://vercel.com/docs/functions/runtimes/node-js (read on 2026-12-25)
 */
export async function POST(request: Request): Promise<Response> {
  const { status, reply } = await receiveWebhook(
    new Uint8Array(await request.arrayBuffer()),
    (name) => request.headers.get(name),
  );
  return Response.json(reply, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}
