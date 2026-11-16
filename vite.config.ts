import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, loadEnv, type Plugin } from 'vite';

import { handleAccountRequest } from './src/server/account.js';
import {
  createGenerateHooksResponse,
  createRewriteHookResponse,
  defaultGeminiModel,
} from './src/server/hookGeneration.js';
import {
  streamGenerateHooks,
  wantsHookStream,
} from './src/server/hookStream.js';
import {
  acceptMethod,
  getApiKeys,
  sendJson,
  withQuota,
} from './src/server/http.js';
import { createExpandHookResponse } from './src/server/scriptExpansion.js';
import type { MeteredAction } from './src/types/plans.js';

const readRequestBody = async (request: IncomingMessage): Promise<unknown> => {
  const chunks: Uint8Array[] = [];

  for await (const chunk of request) {
    if (typeof chunk === 'string') {
      chunks.push(Buffer.from(chunk));
    } else if (chunk instanceof Uint8Array) {
      chunks.push(chunk);
    }
  }

  const rawBody = Buffer.concat(chunks).toString('utf8');

  if (!rawBody) {
    return {};
  }

  return JSON.parse(rawBody) as unknown;
};

const meteredRoutes: Record<string, MeteredAction> = {
  '/api/generate-hooks': 'generate',
  '/api/rewrite-hook': 'rewrite',
  '/api/expand-hook': 'expand',
};

// Mirrors the Vercel functions so `npm run dev` behaves like production,
// including the per-visitor limits.
const localApiPlugin = (envApiKeys: string[], geminiModel: string): Plugin => ({
  name: 'hooklab-local-api',
  configureServer(server) {
    const handle = async (
      path: string,
      request: IncomingMessage,
      response: ServerResponse,
    ): Promise<void> => {
      const isAccount = path === '/api/account';
      if (
        !acceptMethod(request, response, isAccount ? ['GET', 'POST'] : ['POST'])
      ) {
        return;
      }

      let body: unknown;
      try {
        body = request.method === 'POST' ? await readRequestBody(request) : {};
      } catch {
        sendJson(response, 400, { error: 'Invalid JSON body.' });
        return;
      }

      if (isAccount) {
        await handleAccountRequest(request, response, body);
        return;
      }

      const action = meteredRoutes[path];
      const options = {
        apiKeys: envApiKeys.length > 0 ? envApiKeys : getApiKeys(),
        body,
        model: geminiModel,
      };

      await withQuota(action, request, response, async () => {
        if (action === 'generate' && wantsHookStream(request.headers.accept)) {
          return streamGenerateHooks(response, options);
        }

        const result = await (action === 'generate'
          ? createGenerateHooksResponse(options)
          : action === 'rewrite'
            ? createRewriteHookResponse(options)
            : createExpandHookResponse(options));
        sendJson(response, result.status, result.payload);
        return result.status;
      });
    };

    server.middlewares.use((request, response, next) => {
      const path = request.url?.split('?')[0] ?? '';

      if (path !== '/api/account' && !(path in meteredRoutes)) {
        next();
        return;
      }

      handle(path, request, response).catch(() => {
        if (!response.headersSent) {
          sendJson(response, 500, {
            error: 'Something went wrong on our end.',
          });
        } else {
          response.end();
        }
      });
    });
  },
});

// Server-only settings the local API reads from process.env, as on Vercel.
const serverEnvKeys = [
  'LICENSE_SECRET',
  'REVOKED_LICENSE_IDS',
  'DAILY_REQUEST_BUDGET',
  'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN',
  'KV_REST_API_URL',
  'KV_REST_API_TOKEN',
];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  for (const key of serverEnvKeys) {
    if (process.env[key] === undefined && env[key] !== undefined) {
      process.env[key] = env[key];
    }
  }

  return {
    plugins: [
      react(),
      localApiPlugin(
        getApiKeys(env),
        env.GEMINI_MODEL?.trim() || defaultGeminiModel,
      ),
    ],
  };
});
