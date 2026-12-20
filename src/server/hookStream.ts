import type { ServerResponse } from 'node:http';

import {
  createGenerateHooksResponse,
  type GenerateHooksHandlerOptions,
  type HandlerResult,
} from './hookGeneration.js';

export const hookStreamContentType = 'application/x-ndjson';

export const wantsHookStream = (
  accept: string | string[] | undefined,
): boolean =>
  (Array.isArray(accept) ? accept.join(',') : (accept ?? '')).includes(
    hookStreamContentType,
  );

/** Send previews immediately, leaving the final result to withQuota so
 * a failed generation is refunded before the stream ends. */
export const streamGenerateHooks = async (
  response: ServerResponse,
  options: Omit<GenerateHooksHandlerOptions, 'onEvent'>,
): Promise<HandlerResult<unknown> & { streamed: true }> => {
  response.statusCode = 200;
  response.setHeader('Content-Type', `${hookStreamContentType}; charset=utf-8`);
  response.setHeader('Cache-Control', 'no-cache, no-transform');
  response.setHeader('X-Accel-Buffering', 'no');

  const writeLine = (line: unknown): void => {
    response.write(`${JSON.stringify(line)}\n`);
  };

  const result = await createGenerateHooksResponse({
    ...options,
    onEvent: writeLine,
  });

  return { ...result, streamed: true };
};
