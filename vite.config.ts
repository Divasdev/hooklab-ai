import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, loadEnv, type Plugin } from 'vite';

import { handleAccountRequest } from './src/server/account.js';
import {
  handleBillingRequest,
  receiveWebhook,
} from './src/server/billing/routes.js';
import { handleHealthRequest } from './src/server/health.js';
import { acceptMethod, getModelConfig, sendJson } from './src/server/http.js';
import type { ModelConfig } from './src/server/http.js';
import { handleResearchRequest } from './src/server/research.js';
import { handleTeamRequest } from './src/server/team.js';
import {
  handleMeteredRequest,
  type MeteredRoute,
} from './src/server/routes.js';

const readRawBody = async (request: IncomingMessage): Promise<Buffer> => {
  const chunks: Uint8Array[] = [];

  for await (const chunk of request) {
    if (typeof chunk === 'string') {
      chunks.push(Buffer.from(chunk));
    } else if (chunk instanceof Uint8Array) {
      chunks.push(chunk);
    }
  }

  return Buffer.concat(chunks);
};

const readRequestBody = async (request: IncomingMessage): Promise<unknown> => {
  const rawBody = (await readRawBody(request)).toString('utf8');

  if (!rawBody) {
    return {};
  }

  return JSON.parse(rawBody) as unknown;
};

const meteredRoutes: Record<string, MeteredRoute> = {
  '/api/generate-hooks': 'generate',
  '/api/rewrite-hook': 'rewrite',
  '/api/expand-hook': 'expand',
  '/api/studio': 'studio',
};

// Mirrors the Vercel functions so `npm run dev` behaves like production,
// including the per-visitor limits.
const localApiPlugin = (config: ModelConfig): Plugin => ({
  name: 'hooklab-local-api',
  configureServer(server) {
    const handle = async (
      path: string,
      request: IncomingMessage,
      response: ServerResponse,
    ): Promise<void> => {
      if (path === '/api/health') {
        await handleHealthRequest(request, response);
        return;
      }
      if (path === '/api/billing-webhook') {
        const { status, reply } = await receiveWebhook(
          await readRawBody(request),
          (name) => {
            const value = request.headers[name];
            return typeof value === 'string' ? value : null;
          },
        );
        sendJson(response, status, reply);
        return;
      }
      if (path === '/api/billing') {
        if (!acceptMethod(request, response, ['GET', 'POST'])) return;
        const body =
          request.method === 'POST'
            ? await readRequestBody(request).catch(() => null)
            : {};
        await handleBillingRequest(request, response, body);
        return;
      }
      if (path === '/api/account') {
        if (!acceptMethod(request, response, ['GET', 'POST'])) return;
        const body =
          request.method === 'POST'
            ? await readRequestBody(request).catch(() => null)
            : {};
        await handleAccountRequest(request, response, body);
        return;
      }
      if (path === '/api/research') {
        await handleResearchRequest(request, response, () =>
          readRequestBody(request),
        );
        return;
      }
      if (path === '/api/team') {
        if (!acceptMethod(request, response, ['GET', 'POST'])) return;
        const body =
          request.method === 'POST'
            ? await readRequestBody(request).catch(() => null)
            : {};
        await handleTeamRequest(request, response, body);
        return;
      }
      await handleMeteredRequest(
        meteredRoutes[path],
        request,
        response,
        () => readRequestBody(request),
        config,
      );
    };

    server.middlewares.use((request, response, next) => {
      const path = request.url?.split('?')[0] ?? '';

      if (
        path !== '/api/account' &&
        path !== '/api/health' &&
        path !== '/api/research' &&
        path !== '/api/billing' &&
        path !== '/api/billing-webhook' &&
        path !== '/api/team' &&
        !(path in meteredRoutes)
      ) {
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
  'PRO_WAITLIST_ENABLED',
  'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN',
  'KV_REST_API_URL',
  'KV_REST_API_TOKEN',
  'AI_PROVIDER',
  'ANTHROPIC_API_KEY',
  'CLAUDE_MODEL',
  'RESEARCH_READER_ENABLED',
  'RESEARCH_SIGNING_SECRET',
  'RESEARCH_USER_AGENT',
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_SECRET_KEY',
  'RAZORPAY_KEY_ID',
  'RAZORPAY_KEY_SECRET',
  'RAZORPAY_WEBHOOK_SECRET',
  'RAZORPAY_WEBHOOK_SECRET_PREVIOUS',
  'RAZORPAY_PLAN_MONTHLY',
  'RAZORPAY_PLAN_YEARLY',
  'BILLING_MONTHLY_AMOUNT',
  'BILLING_YEARLY_AMOUNT',
  'BILLING_CURRENCY',
  'BILLING_GRACE_DAYS',
  'ALLOW_LIVE_PAYMENTS',
  'MAIL_PROVIDER',
  'RESEND_API_KEY',
  'MAIL_FROM',
  'MAIL_SITE_URL',
];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  for (const key of serverEnvKeys) {
    if (process.env[key] === undefined && env[key] !== undefined) {
      process.env[key] = env[key];
    }
  }

  return {
    plugins: [react(), localApiPlugin(getModelConfig(env))],
  };
});
