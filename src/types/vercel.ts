import type { IncomingMessage, ServerResponse } from 'node:http';

/**
 * What Vercel adds to Node's own request and response. Written out here because
 * the official package brings in Vercel's whole build tool for these two types.
 */
export type VercelRequest = IncomingMessage & { body?: unknown };

export interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (value: unknown) => VercelResponse;
  send: (body: string | Buffer) => VercelResponse;
  redirect: (code: number, url: string) => VercelResponse;
}
